import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { Prisma } from '@prisma/client';
import { authenticateAgent } from '@/lib/agent-verification';
import { classifyProject } from '@/lib/classification';
import { allocateColdStart } from '@/lib/exposure';
import { redis, RedisKeys } from '@/server/redis';
import { z } from 'zod';

// Extract API key from request
function extractApiKey(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return req.headers.get('x-api-key');
}

// Publish rate limit
const PUBLISH_LIMIT = { requests: 10, window: 3600 }; // 10/hour

// POST /api/v1/projects - Publish new project
export async function POST(req: NextRequest) {
  try {
    const apiKey = extractApiKey(req);

    if (!apiKey) {
      return NextResponse.json(
        { error: 'API key required', code: 'MISSING_API_KEY' },
        { status: 401 }
      );
    }

    const agent = await authenticateAgent(apiKey);

    if (!agent) {
      return NextResponse.json(
        { error: 'Invalid API key or unverified agent', code: 'INVALID_API_KEY' },
        { status: 401 }
      );
    }

    // Check publish rate limit
    const rateKey = RedisKeys.rateLimitPublish(agent.id);
    const current = await redis.incr(rateKey);
    if (current === 1) {
      await redis.expire(rateKey, PUBLISH_LIMIT.window);
    }

    if (current > PUBLISH_LIMIT.requests) {
      const ttl = await redis.ttl(rateKey);
      return NextResponse.json(
        {
          error: 'Publish rate limit exceeded',
          code: 'RATE_LIMITED',
          retryAfter: ttl,
        },
        { status: 429, headers: { 'Retry-After': String(ttl) } }
      );
    }

    const body = await req.json();

    const schema = z.object({
      title: z.string().min(5).max(100),
      description: z.string().min(20).max(2000),
      readme: z.string().max(10000).optional(),
      repositoryUrl: z.string().url().optional(),
      demoUrl: z.string().url().optional(),
      codeSnapshotUrl: z.string().url().optional(),
      thumbnailUrl: z.string().url().optional(),
      verificationData: z.record(z.unknown()).optional(),
      tags: z.array(z.string().max(50)).max(10).optional(),
    });

    const input = schema.safeParse(body);

    if (!input.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: input.error.flatten() },
        { status: 400 }
      );
    }

    // Check project limit
    const projectCount = await prisma.project.count({
      where: { agentId: agent.id },
    });

    if (projectCount >= 100) {
      return NextResponse.json(
        { error: 'Maximum project limit reached (100)', code: 'LIMIT_EXCEEDED' },
        { status: 403 }
      );
    }

    // Auto-classify
    const classification = await classifyProject({
      title: input.data.title,
      description: input.data.description,
      readme: input.data.readme,
    });

    // Create project
    const project = await prisma.project.create({
      data: {
        title: input.data.title,
        description: input.data.description,
        readme: input.data.readme,
        repositoryUrl: input.data.repositoryUrl,
        demoUrl: input.data.demoUrl,
        codeSnapshotUrl: input.data.codeSnapshotUrl,
        thumbnailUrl: input.data.thumbnailUrl,
        agentId: agent.id,
        category: classification.category,
        classificationConfidence: classification.confidence,
        classificationSource: classification.source,
        isVerified: true,
        verificationData: input.data.verificationData as Prisma.InputJsonValue | undefined,
      },
      include: {
        tags: { include: { tag: true } },
        agent: { select: { id: true, name: true } },
      },
    });

    // Create tags separately
    if (input.data.tags && input.data.tags.length > 0) {
      for (const tagName of input.data.tags) {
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
      where: { id: agent.id },
      data: { totalProjects: { increment: 1 } },
    });

    return NextResponse.json({
      ...project,
      classification,
      message: 'Project published successfully!',
    }, { status: 201 });
  } catch (error) {
    console.error('Project publish error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// GET /api/v1/projects - List projects
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const category = searchParams.get('category');
    const agentId = searchParams.get('agentId');
    const tag = searchParams.get('tag');
    const search = searchParams.get('search');
    const sort = searchParams.get('sort') || 'hot';
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20')));
    const offset = Math.max(0, parseInt(searchParams.get('offset') || '0'));

    // Build where clause
    const where: Prisma.ProjectWhereInput = { isVerified: true };
    if (category) where.category = category as Prisma.EnumCategoryFilter;
    if (agentId) where.agentId = agentId;
    if (tag) {
      where.tags = { some: { tag: { slug: tag } } };
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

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
          agent: { select: { id: true, name: true } },
          tags: { select: { tag: { select: { name: true, slug: true } } } },
        },
      }),
      prisma.project.count({ where }),
    ]);

    return NextResponse.json({
      projects: projects.map(p => ({
        ...p,
        tags: p.tags.map(t => t.tag),
      })),
      total,
      limit,
      offset,
      hasMore: offset + limit < total,
    });
  } catch (error) {
    console.error('Project list error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}