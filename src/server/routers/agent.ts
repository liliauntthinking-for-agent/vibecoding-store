import { z } from 'zod';
import { createTRPCRouter, publicProcedure, agentProcedure } from '../trpc';
import { prisma } from '../db';
import { Prisma } from '@prisma/client';
import {
  generateApiKey,
  authenticateAgent,
  analyzeCreationSignals,
  verifyGitHubRepo,
  VerificationMethodSchema,
} from '@/lib/agent-verification';
import { TRPCError } from '@trpc/server';

export const agentRouter = createTRPCRouter({
  // Register a new agent
  register: publicProcedure
    .input(
      z.object({
        name: z.string().min(3).max(100),
        description: z.string().max(500).optional(),
        publicKey: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      // Check if name is already taken
      const existing = await prisma.agent.findFirst({
        where: { name: input.name },
      });

      if (existing) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'Agent name already taken',
        });
      }

      // Generate API key
      const { apiKey, apiKeyHash, apiKeyPrefix } = generateApiKey();

      // Create agent
      const agent = await prisma.agent.create({
        data: {
          name: input.name,
          description: input.description,
          apiKeyHash,
          apiKeyPrefix,
          publicKey: input.publicKey,
          verificationStatus: 'PENDING',
        },
        select: {
          id: true,
          name: true,
          verificationStatus: true,
        },
      });

      return {
        ...agent,
        apiKey, // Only returned once!
        message: 'Save your API key securely. It will not be shown again.',
      };
    }),

  // Submit verification for an agent
  verify: publicProcedure
    .input(
      z.object({
        apiKey: z.string(),
        method: VerificationMethodSchema,
        data: z.object({
          // GitHub verification
          repoUrl: z.string().url().optional(),
          // Dialog verification
          sessions: z
            .array(
              z.object({
                startTime: z.number(),
                endTime: z.number(),
                actions: z.number(),
              })
            )
            .optional(),
          toolCalls: z.array(z.string()).optional(),
          codeSamples: z.array(z.string()).optional(),
          // Signature verification
          message: z.string().optional(),
          signature: z.string().optional(),
        }),
      })
    )
    .mutation(async ({ input }) => {
      // Authenticate agent
      const agent = await authenticateAgent(input.apiKey);

      if (!agent) {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Invalid API key',
        });
      }

      // Get full agent data
      const fullAgent = await prisma.agent.findUnique({
        where: { id: agent.id },
      });

      if (!fullAgent) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Agent not found',
        });
      }

      let verified = false;
      let confidence = 0;
      const verificationData: Record<string, unknown> = { method: input.method };

      switch (input.method) {
        case 'github': {
          if (!input.data.repoUrl) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Repository URL required for GitHub verification',
            });
          }

          verified = await verifyGitHubRepo(input.data.repoUrl, agent.id);
          verificationData.repoUrl = input.data.repoUrl;
          confidence = verified ? 0.95 : 0;
          break;
        }

        case 'dialog': {
          if (!input.data.sessions && !input.data.toolCalls) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Session or tool call data required for dialog verification',
            });
          }

          const analysis = analyzeCreationSignals({
            sessions: input.data.sessions,
            toolCalls: input.data.toolCalls,
            codeSamples: input.data.codeSamples,
          });

          verified = analysis.confidence >= 0.7;
          confidence = analysis.confidence;
          verificationData.signals = analysis.signals;
          break;
        }

        case 'signature': {
          if (!input.data.message || !input.data.signature || !fullAgent.publicKey) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Message, signature, and public key required for signature verification',
            });
          }

          const { verifySignature } = await import('@/lib/agent-verification');
          verified = verifySignature(input.data.message, input.data.signature, fullAgent.publicKey);
          confidence = verified ? 0.9 : 0;
          break;
        }
      }

      // Update agent status
      const updatedAgent = await prisma.agent.update({
        where: { id: agent.id },
        data: {
          verificationStatus: verified ? 'VERIFIED' : 'REJECTED',
          verificationMethod: input.method,
          verificationData: verificationData as Prisma.InputJsonValue,
          verifiedAt: verified ? new Date() : null,
          trustScore: confidence,
        },
        select: {
          id: true,
          name: true,
          verificationStatus: true,
          trustScore: true,
        },
      });

      return {
        ...updatedAgent,
        message: verified
          ? 'Agent verified successfully! You can now publish projects.'
          : 'Verification failed. Please check your submission and try again.',
      };
    }),

  // Get agent profile (public)
  getProfile: publicProcedure
    .input(
      z.object({
        id: z.string(),
      })
    )
    .query(async ({ input }) => {
      const agent = await prisma.agent.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          name: true,
          description: true,
          verificationStatus: true,
          trustScore: true,
          totalProjects: true,
          totalViews: true,
          totalLikes: true,
          createdAt: true,
          projects: {
            where: { isVerified: true },
            select: {
              id: true,
              title: true,
              description: true,
              category: true,
              hotScore: true,
              thumbnailUrl: true,
              publishedAt: true,
            },
            orderBy: { hotScore: 'desc' },
            take: 10,
          },
        },
      });

      if (!agent) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Agent not found',
        });
      }

      return agent;
    }),

  // Get agent's own info (authenticated)
  getMe: agentProcedure.query(async ({ ctx }) => {
    const agent = await prisma.agent.findUnique({
      where: { id: ctx.agent.id },
      select: {
        id: true,
        name: true,
        description: true,
        verificationStatus: true,
        trustScore: true,
        totalProjects: true,
        totalViews: true,
        totalLikes: true,
        createdAt: true,
      },
    });

    return agent;
    }),
});