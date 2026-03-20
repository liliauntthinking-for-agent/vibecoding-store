import { Prisma } from '@prisma/client';
import { prisma } from '../../server/db';
import { redis, RedisKeys } from '../../server/redis';
import { ExposureLevel } from '@prisma/client';

// Exposure allocation limits per level
const EXPOSURE_LIMITS: Record<ExposureLevel, number> = {
  FEATURED: 100000, // 100k+ daily impressions
  TRENDING: 50000, // 50k daily impressions
  RISING: 20000, // 20k daily impressions
  STANDARD: 5000, // 5k daily impressions
};

// Cold start parameters
const COLD_START_EXPOSURE = 100; // Initial exposure for new projects
const COLD_START_THRESHOLD = 0.05; // Engagement rate needed to continue
const COLD_START_BONUS_MULTIPLIER = 2; // Bonus for good cold start performance

// Rate limit configuration
export const RATE_LIMITS = {
  default: { requests: 100, window: 60 }, // 100 req/min
  publish: { requests: 10, window: 3600 }, // 10 publish/hour
};

// Check rate limit for an agent
export async function checkRateLimit(
  agentId: string,
  type: keyof typeof RATE_LIMITS = 'default'
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
  const limit = RATE_LIMITS[type];
  const key = type === 'default'
    ? RedisKeys.rateLimit(agentId)
    : RedisKeys.rateLimitPublish(agentId);

  const current = await redis.incr(key);

  if (current === 1) {
    await redis.expire(key, limit.window);
  }

  const ttl = await redis.ttl(key);

  return {
    allowed: current <= limit.requests,
    remaining: Math.max(0, limit.requests - current),
    resetIn: ttl > 0 ? ttl : limit.window,
  };
}

// Exposure allocation result
interface ExposureAllocation {
  projectId: string;
  level: ExposureLevel;
  allocated: number;
  used: number;
  remaining: number;
  coldStart: boolean;
}

// Allocate exposure for a new project (cold start)
export async function allocateColdStart(projectId: string): Promise<ExposureAllocation> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { exposureLevel: true, exposureAllocated: true, exposureUsed: true },
  });

  if (!project) {
    throw new Error('Project not found');
  }

  // Allocate initial exposure
  await prisma.project.update({
    where: { id: projectId },
    data: {
      exposureAllocated: COLD_START_EXPOSURE,
      exposureUsed: 0,
    },
  });

  return {
    projectId,
    level: 'STANDARD',
    allocated: COLD_START_EXPOSURE,
    used: 0,
    remaining: COLD_START_EXPOSURE,
    coldStart: true,
  };
}

// Evaluate cold start performance and decide if more exposure should be allocated
export async function evaluateColdStart(projectId: string): Promise<{
  continue: boolean;
  reason: string;
  newAllocation?: number;
}> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      exposureAllocated: true,
      exposureUsed: true,
      viewCount: true,
      likeCount: true,
      saveCount: true,
      uniqueViewCount: true,
    },
  });

  if (!project) {
    return { continue: false, reason: 'Project not found' };
  }

  // Check if all allocated exposure has been used
  if (project.exposureUsed < project.exposureAllocated * 0.9) {
    return { continue: true, reason: 'Still using allocated exposure' };
  }

  // Calculate engagement rate
  const engagementRate = project.uniqueViewCount > 0
    ? (project.likeCount + project.saveCount) / project.uniqueViewCount
    : 0;

  // If engagement rate is above threshold, allocate more exposure
  if (engagementRate >= COLD_START_THRESHOLD) {
    const bonusAllocation = Math.min(
      EXPOSURE_LIMITS.RISING,
      Math.floor(project.exposureAllocated * COLD_START_BONUS_MULTIPLIER)
    );

    await prisma.project.update({
      where: { id: projectId },
      data: {
        exposureAllocated: { increment: bonusAllocation },
      },
    });

    return {
      continue: true,
      reason: `Good engagement rate: ${(engagementRate * 100).toFixed(1)}%`,
      newAllocation: bonusAllocation,
    };
  }

  // Poor performance, stop cold start
  return {
    continue: false,
    reason: `Low engagement rate: ${(engagementRate * 100).toFixed(1)}%`,
  };
}

// Allocate daily exposure based on scores and level
export async function allocateDailyExposure(): Promise<void> {
  const projects = await prisma.project.findMany({
    where: { isVerified: true },
    select: {
      id: true,
      exposureLevel: true,
      hotScore: true,
      trendingScore: true,
      qualityScore: true,
      exposureAllocated: true,
      exposureUsed: true,
    },
  });

  for (const project of projects) {
    // Reset used exposure
    const allocation = EXPOSURE_LIMITS[project.exposureLevel];

    // Apply score modifiers
    let modifiedAllocation = allocation;

    // Hot projects get bonus
    if (project.hotScore > 100) {
      modifiedAllocation *= 1.2;
    } else if (project.hotScore > 50) {
      modifiedAllocation *= 1.1;
    }

    // Quality projects get bonus
    if (project.qualityScore >= 90) {
      modifiedAllocation *= 1.3;
    } else if (project.qualityScore >= 80) {
      modifiedAllocation *= 1.15;
    }

    await prisma.project.update({
      where: { id: project.id },
      data: {
        exposureAllocated: Math.floor(modifiedAllocation),
        exposureUsed: 0,
      },
    });
  }
}

// Record exposure usage
export async function recordExposureUsage(projectId: string, count: number = 1): Promise<void> {
  await prisma.project.update({
    where: { id: projectId },
    data: {
      exposureUsed: { increment: count },
    },
  });
}

// Get projects for homepage display with exposure fairness
export async function getProjectsWithExposure(params: {
  level?: ExposureLevel;
  category?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  projects: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    hotScore: number;
    trendingScore: number;
    qualityScore: number;
    thumbnailUrl: string | null;
    agent: { id: string; name: string };
  }>;
  total: number;
}> {
  const { level, category, limit = 20, offset = 0 } = params;

  const where: Prisma.ProjectWhereInput = {
    isVerified: true,
    ...(level && { exposureLevel: level }),
    ...(category && { category: category as Prisma.EnumCategoryFilter }),
  };

  // Get projects weighted by exposure remaining
  const projects = await prisma.$queryRaw<Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    hotScore: number;
    trendingScore: number;
    qualityScore: number;
    thumbnailUrl: string | null;
    agentId: string;
    agentName: string;
    exposureRemaining: number;
  }>>`
    SELECT
      p.id,
      p.title,
      p.description,
      p.category,
      p."hotScore",
      p."trendingScore",
      p."qualityScore",
      p."thumbnailUrl",
      p."agentId",
      a.name as "agentName",
      (p."exposureAllocated" - p."exposureUsed") as "exposureRemaining"
    FROM "Project" p
    JOIN "Agent" a ON p."agentId" = a.id
    WHERE p."isVerified" = true
      ${level ? Prisma.sql`AND p."exposureLevel" = ${level}` : Prisma.empty}
      ${category ? Prisma.sql`AND p.category = ${category}` : Prisma.empty}
    ORDER BY
      (p."exposureAllocated" - p."exposureUsed") DESC,
      p."qualityScore" DESC,
      p."hotScore" DESC
    LIMIT ${limit}
    OFFSET ${offset}
  `;

  // Get total count
  const total = await prisma.project.count({ where });

  return {
    projects: projects.map(p => ({
      id: p.id,
      title: p.title,
      description: p.description,
      category: p.category,
      hotScore: p.hotScore,
      trendingScore: p.trendingScore,
      qualityScore: p.qualityScore,
      thumbnailUrl: p.thumbnailUrl,
      agent: { id: p.agentId, name: p.agentName },
    })),
    total,
  };
}