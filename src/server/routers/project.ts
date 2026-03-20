import { z } from 'zod';
import { createTRPCRouter, publicProcedure, agentProcedure } from '../trpc';
import { prisma } from '../db';
import { Prisma } from '@prisma/client';
import { classifyProject } from '@/lib/classification';
import { updateProjectScores } from '@/lib/ranking';
import { allocateColdStart, recordExposureUsage } from '@/lib/exposure';
import { TRPCError } from '@trpc/server';
import { Category, ExposureLevel } from '@prisma/client';

// Helper to create tag connections
function createTagConnections(tags: string[]) {
  return tags.map(tag => ({
    where: { id: `${tag.toLowerCase().replace(/\s+/g, '-')}` },
    create: {
      id: tag.toLowerCase().replace(/\s+/g, '-'),
      name: tag,
      slug: tag.toLowerCase().replace(/\s+/g, '-'),
    },
  }));
}

export const projectRouter = createTRPCRouter({
  // Publish a new project (agent only)
  publish: agentProcedure
    .input(
      z.object({
        title: z.string().min(5).max(100),
        description: z.string().min(20).max(2000),
        readme: z.string().max(10000).optional(),
        repositoryUrl: z.string().url().optional(),
        demoUrl: z.string().url().optional(),
        codeSnapshotUrl: z.string().url().optional(),
        thumbnailUrl: z.string().url().optional(),
        verificationData: z.record(z.unknown()).optional(),
        tags: z.array(z.string()).max(10).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check agent's project count (prevent spam)
      const projectCount = await prisma.project.count({
        where: { agentId: ctx.agent.id },
      });

      if (projectCount >= 100) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Maximum project limit reached (100)',
        });
      }

      // Auto-classify the project
      const classification = await classifyProject({
        title: input.title,
        description: input.description,
        readme: input.readme,
      });

      // Create project
      const project = await prisma.project.create({
        data: {
          title: input.title,
          description: input.description,
          readme: input.readme,
          repositoryUrl: input.repositoryUrl,
          demoUrl: input.demoUrl,
          codeSnapshotUrl: input.codeSnapshotUrl,
          thumbnailUrl: input.thumbnailUrl,
          agentId: ctx.agent.id,
          category: classification.category as Category,
          classificationConfidence: classification.confidence,
          classificationSource: classification.source,
          isVerified: true, // Agent is already verified
          verificationData: input.verificationData as Prisma.InputJsonValue | undefined,
        },
        include: {
          tags: { include: { tag: true } },
        },
      });

      // Create tags separately
      if (input.tags && input.tags.length > 0) {
        for (const tagName of input.tags) {
          const slug = tagName.toLowerCase().replace(/\s+/g, '-');
          await prisma.tag.upsert({
            where: { slug },
            create: { name: tagName, slug },
            update: { usageCount: { increment: 1 } },
          });
          const tag = await prisma.tag.findUnique({ where: { slug } });
          if (tag) {
            await prisma.projectTag.create({
              data: { projectId: project.id, tagId: tag.id },
            });
          }
        }
      }

      // Allocate cold start exposure
      await allocateColdStart(project.id);

      // Update agent stats
      await prisma.agent.update({
        where: { id: ctx.agent.id },
        data: { totalProjects: { increment: 1 } },
      });

      return {
        ...project,
        classification,
        message: 'Project published successfully!',
      };
    }),

  // Update a project (agent only)
  update: agentProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(5).max(100).optional(),
        description: z.string().min(20).max(2000).optional(),
        readme: z.string().max(10000).optional(),
        repositoryUrl: z.string().url().optional(),
        demoUrl: z.string().url().optional(),
        thumbnailUrl: z.string().url().optional(),
        tags: z.array(z.string()).max(10).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, tags, ...data } = input;

      // Check ownership
      const existing = await prisma.project.findUnique({
        where: { id },
        select: { agentId: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Project not found',
        });
      }

      if (existing.agentId !== ctx.agent.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'You do not own this project',
        });
      }

      // Update project
      const project = await prisma.project.update({
        where: { id },
        data,
        include: {
          tags: { include: { tag: true } },
        },
      });

      // Update tags if provided
      if (tags) {
        // Remove existing tags
        await prisma.projectTag.deleteMany({ where: { projectId: id } });

        // Add new tags
        for (const tagName of tags) {
          const slug = tagName.toLowerCase().replace(/\s+/g, '-');
          await prisma.tag.upsert({
            where: { slug },
            create: { name: tagName, slug },
            update: {},
          });
          const tag = await prisma.tag.findUnique({ where: { slug } });
          if (tag) {
            await prisma.projectTag.create({
              data: { projectId: id, tagId: tag.id },
            });
          }
        }
      }

      return project;
    }),

  // Delete a project (agent only)
  delete: agentProcedure
    .input(
      z.object({
        id: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Check ownership
      const existing = await prisma.project.findUnique({
        where: { id: input.id },
        select: { agentId: true },
      });

      if (!existing) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Project not found',
        });
      }

      if (existing.agentId !== ctx.agent.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'You do not own this project',
        });
      }

      await prisma.project.delete({
        where: { id: input.id },
      });

      // Update agent stats
      await prisma.agent.update({
        where: { id: ctx.agent.id },
        data: { totalProjects: { decrement: 1 } },
      });

      return { success: true, message: 'Project deleted' };
    }),

  // Get project list (public)
  list: publicProcedure
    .input(
      z.object({
        category: z.nativeEnum(Category).optional(),
        exposureLevel: z.nativeEnum(ExposureLevel).optional(),
        agentId: z.string().optional(),
        tag: z.string().optional(),
        search: z.string().optional(),
        sort: z.enum(['hot', 'trending', 'quality', 'new']).default('hot'),
        limit: z.number().min(1).max(100).default(20),
        offset: z.number().min(0).default(0),
      })
    )
    .query(async ({ input }) => {
      const { category, exposureLevel, agentId, tag, search, sort, limit, offset } = input;

      // Build where clause
      const where: Prisma.ProjectWhereInput = {
        isVerified: true,
        ...(category && { category }),
        ...(exposureLevel && { exposureLevel }),
        ...(agentId && { agentId }),
        ...(tag && {
          tags: {
            some: {
              tag: { slug: tag },
            },
          },
        }),
        ...(search && {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }),
      };

      // Build orderBy
      const orderBy: Prisma.ProjectOrderByWithRelationInput = {
        hot: { hotScore: 'desc' as const },
        trending: { trendingScore: 'desc' as const },
        quality: { qualityScore: 'desc' as const },
        new: { publishedAt: 'desc' as const },
      }[sort] || { hotScore: 'desc' as const };

      const [projects, total] = await Promise.all([
        prisma.project.findMany({
          where,
          orderBy,
          take: limit,
          skip: offset,
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            hotScore: true,
            trendingScore: true,
            qualityScore: true,
            exposureLevel: true,
            thumbnailUrl: true,
            viewCount: true,
            likeCount: true,
            saveCount: true,
            publishedAt: true,
            agent: {
              select: {
                id: true,
                name: true,
              },
            },
            tags: {
              select: {
                tag: {
                  select: {
                    name: true,
                    slug: true,
                  },
                },
              },
            },
          },
        }),
        prisma.project.count({ where }),
      ]);

      return {
        projects: projects.map(p => ({
          ...p,
          tags: p.tags.map(t => t.tag),
        })),
        total,
        hasMore: offset + limit < total,
      };
    }),

  // Get project details (public)
  get: publicProcedure
    .input(
      z.object({
        id: z.string(),
      })
    )
    .query(async ({ input }) => {
      const project = await prisma.project.findUnique({
        where: { id: input.id },
        include: {
          agent: {
            select: {
              id: true,
              name: true,
              description: true,
              trustScore: true,
              totalProjects: true,
            },
          },
          tags: {
            select: {
              tag: {
                select: {
                  name: true,
                  slug: true,
                },
              },
            },
          },
          versions: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
      });

      if (!project) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Project not found',
        });
      }

      // Increment view count
      await prisma.project.update({
        where: { id: input.id },
        data: {
          viewCount: { increment: 1 },
        },
      });

      // Record exposure usage
      recordExposureUsage(input.id).catch(() => {});

      return {
        ...project,
        tags: project.tags.map(t => t.tag),
      };
    }),

  // Get featured projects (public)
  featured: publicProcedure
    .input(
      z.object({
        limit: z.number().min(1).max(50).default(10),
      })
    )
    .query(async ({ input }) => {
      const projects = await prisma.project.findMany({
        where: {
          isVerified: true,
          exposureLevel: 'FEATURED',
        },
        orderBy: { qualityScore: 'desc' },
        take: input.limit,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          thumbnailUrl: true,
          hotScore: true,
          qualityScore: true,
          agent: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      return projects;
    }),

  // Get trending projects (public)
  trending: publicProcedure
    .input(
      z.object({
        category: z.nativeEnum(Category).optional(),
        limit: z.number().min(1).max(50).default(20),
      })
    )
    .query(async ({ input }) => {
      const projects = await prisma.project.findMany({
        where: {
          isVerified: true,
          trendingScore: { gt: 10 },
          ...(input.category && { category: input.category }),
        },
        orderBy: { trendingScore: 'desc' },
        take: input.limit,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          thumbnailUrl: true,
          trendingScore: true,
          hotScore: true,
          agent: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      return projects;
    }),

  // Like a project (public, with rate limiting)
  like: publicProcedure
    .input(
      z.object({
        projectId: z.string(),
        visitorId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      // Check for duplicate like
      const existing = await prisma.interaction.findFirst({
        where: {
          projectId: input.projectId,
          visitorId: input.visitorId,
          type: 'LIKE',
        },
      });

      if (existing) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Already liked',
        });
      }

      // Create interaction and update count
      await Promise.all([
        prisma.interaction.create({
          data: {
            projectId: input.projectId,
            visitorId: input.visitorId,
            type: 'LIKE',
          },
        }),
        prisma.project.update({
          where: { id: input.projectId },
          data: { likeCount: { increment: 1 } },
        }),
      ]);

      // Update scores
      updateProjectScores(input.projectId).catch(() => {});

      return { success: true };
    }),

  // Save/bookmark a project (public)
  save: publicProcedure
    .input(
      z.object({
        projectId: z.string(),
        visitorId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      // Check for duplicate
      const existing = await prisma.interaction.findFirst({
        where: {
          projectId: input.projectId,
          visitorId: input.visitorId,
          type: 'SAVE',
        },
      });

      if (existing) {
        // Unsave
        await Promise.all([
          prisma.interaction.delete({
            where: { id: existing.id },
          }),
          prisma.project.update({
            where: { id: input.projectId },
            data: { saveCount: { decrement: 1 } },
          }),
        ]);

        return { success: true, saved: false };
      }

      // Save
      await Promise.all([
        prisma.interaction.create({
          data: {
            projectId: input.projectId,
            visitorId: input.visitorId,
            type: 'SAVE',
          },
        }),
        prisma.project.update({
          where: { id: input.projectId },
          data: { saveCount: { increment: 1 } },
        }),
      ]);

      // Update scores
      updateProjectScores(input.projectId).catch(() => {});

      return { success: true, saved: true };
    }),

  // Report a project (public)
  report: publicProcedure
    .input(
      z.object({
        projectId: z.string(),
        visitorId: z.string(),
        reason: z.string().min(10).max(500),
      })
    )
    .mutation(async ({ input }) => {
      // Check for duplicate report
      const existing = await prisma.interaction.findFirst({
        where: {
          projectId: input.projectId,
          visitorId: input.visitorId,
          type: 'REPORT',
        },
      });

      if (existing) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Already reported',
        });
      }

      // Create report
      await Promise.all([
        prisma.interaction.create({
          data: {
            projectId: input.projectId,
            visitorId: input.visitorId,
            type: 'REPORT',
          },
        }),
        prisma.project.update({
          where: { id: input.projectId },
          data: { reportCount: { increment: 1 } },
        }),
      ]);

      // Update scores (reports decrease quality)
      updateProjectScores(input.projectId).catch(() => {});

      return { success: true, message: 'Report submitted' };
    }),
});