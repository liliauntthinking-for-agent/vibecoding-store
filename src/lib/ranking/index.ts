import { Prisma } from '@prisma/client';
import { prisma } from '../../server/db';
import { redis, RedisKeys } from '../../server/redis';

// Score weights
const SCORE_WEIGHTS = {
  like: 1,
  save: 1.5,
  share: 2,
  view: 0.1,
  report: -5,
};

// Time decay constants
const HOT_DECAY_EXPONENT = 1.8;
const HOT_DECAY_OFFSET = 2; // hours

// Calculate hot score (Hacker News style with modifications)
export function calculateHotScore(params: {
  likeCount: number;
  saveCount: number;
  shareCount: number;
  viewCount: number;
  reportCount: number;
  publishedAt: Date;
}): number {
  const { likeCount, saveCount, shareCount, viewCount, reportCount, publishedAt } = params;

  // Weighted interaction score
  const interactionScore =
    likeCount * SCORE_WEIGHTS.like +
    saveCount * SCORE_WEIGHTS.save +
    shareCount * SCORE_WEIGHTS.share +
    viewCount * SCORE_WEIGHTS.view +
    reportCount * SCORE_WEIGHTS.report;

  // Time decay factor
  const hoursSincePublish = (Date.now() - publishedAt.getTime()) / (1000 * 60 * 60);
  const timeDecay = Math.pow(hoursSincePublish + HOT_DECAY_OFFSET, HOT_DECAY_EXPONENT);

  // Hot score
  const hotScore = interactionScore / timeDecay;

  return Math.max(0, hotScore);
}

// Calculate trending score (focuses on recent growth)
export function calculateTrendingScore(params: {
  recentLikes: number;
  recentSaves: number;
  recentViews: number;
  previousLikes: number;
  previousSaves: number;
  previousViews: number;
  publishedAt: Date;
}): number {
  const {
    recentLikes,
    recentSaves,
    recentViews,
    previousLikes,
    previousSaves,
    previousViews,
    publishedAt,
  } = params;

  // Recent score (last 24 hours)
  const recentScore = recentLikes * 1 + recentSaves * 1.5 + recentViews * 0.05;

  // Previous score (24-48 hours ago)
  const previousScore = previousLikes * 1 + previousSaves * 1.5 + previousViews * 0.05;

  // Growth rate
  const growthRate = previousScore > 0 ? (recentScore - previousScore) / previousScore : 1;

  // Newness bonus (projects under 7 days get bonus)
  const daysSincePublish = (Date.now() - publishedAt.getTime()) / (1000 * 60 * 60 * 24);
  const newnessBonus = Math.max(0, 1 - daysSincePublish / 7) * 0.5 + 1;

  // Trending score
  const trendingScore = recentScore * (1 + Math.max(0, growthRate)) * newnessBonus;

  return Math.max(0, trendingScore);
}

// Calculate quality score (long-term assessment)
export function calculateQualityScore(params: {
  viewCount: number;
  uniqueViewCount: number;
  likeCount: number;
  saveCount: number;
  reportCount: number;
  returnVisitCount: number;
  avgViewDuration: number;
  publishedAt: Date;
}): number {
  const {
    viewCount,
    uniqueViewCount,
    likeCount,
    saveCount,
    reportCount,
    returnVisitCount,
    avgViewDuration,
    publishedAt,
  } = params;

  // Base score
  let score = 50;

  // Engagement rate (likes + saves / views)
  if (viewCount > 0) {
    const engagementRate = (likeCount + saveCount) / viewCount;
    score += Math.min(20, engagementRate * 100);
  }

  // Depth indicator (return visits)
  const returnRate = uniqueViewCount > 0 ? returnVisitCount / uniqueViewCount : 0;
  score += Math.min(10, returnRate * 20);

  // View duration (normalized, assume 60s is good)
  const durationScore = Math.min(10, avgViewDuration / 6);
  score += durationScore;

  // Report penalty
  score -= reportCount * 5;

  // Age bonus (older quality projects get slight bonus)
  const daysSincePublish = (Date.now() - publishedAt.getTime()) / (1000 * 60 * 60 * 24);
  if (daysSincePublish > 30 && score > 60) {
    score += Math.min(10, daysSincePublish / 30);
  }

  return Math.max(0, Math.min(100, score));
}

// Update all scores for a project
export async function updateProjectScores(projectId: string): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      viewEvents: {
        where: {
          createdAt: {
            gte: new Date(Date.now() - 48 * 60 * 60 * 1000),
          },
        },
      },
    },
  });

  if (!project) return;

  // Get interaction counts for last 24 and 24-48 hours
  const now = Date.now();
  const last24h = new Date(now - 24 * 60 * 60 * 1000);
  const last48h = new Date(now - 48 * 60 * 60 * 1000);

  const [recentInteractions, previousInteractions] = await Promise.all([
    prisma.interaction.count({
      where: { projectId, createdAt: { gte: last24h } },
    }),
    prisma.interaction.count({
      where: {
        projectId,
        createdAt: { gte: last48h, lt: last24h },
      },
    }),
  ]);

  // Calculate view duration average
  const viewEventsWithDuration = project.viewEvents.filter(e => e.duration !== null);
  const avgViewDuration =
    viewEventsWithDuration.length > 0
      ? viewEventsWithDuration.reduce((sum, e) => sum + (e.duration || 0), 0) /
        viewEventsWithDuration.length
      : 0;

  // Get return visits (visitor seen more than once)
  const visitorCounts = await prisma.viewEvent.groupBy({
    by: ['visitorId'],
    where: { projectId },
    _count: true,
  });
  const returnVisitCount = visitorCounts.filter(v => v._count > 1).length;

  // Calculate scores
  const hotScore = calculateHotScore({
    likeCount: project.likeCount,
    saveCount: project.saveCount,
    shareCount: project.shareCount,
    viewCount: project.viewCount,
    reportCount: project.reportCount,
    publishedAt: project.publishedAt,
  });

  const trendingScore = calculateTrendingScore({
    recentLikes: project.likeCount, // Simplified
    recentSaves: project.saveCount,
    recentViews: project.viewCount,
    previousLikes: 0,
    previousSaves: 0,
    previousViews: 0,
    publishedAt: project.publishedAt,
  });

  const qualityScore = calculateQualityScore({
    viewCount: project.viewCount,
    uniqueViewCount: project.uniqueViewCount,
    likeCount: project.likeCount,
    saveCount: project.saveCount,
    reportCount: project.reportCount,
    returnVisitCount,
    avgViewDuration,
    publishedAt: project.publishedAt,
  });

  // Determine exposure level
  const exposureLevel = determineExposureLevel(hotScore, trendingScore, qualityScore);

  // Update project
  await prisma.project.update({
    where: { id: projectId },
    data: {
      hotScore,
      trendingScore,
      qualityScore,
      exposureLevel,
      lastActivityAt: new Date(),
    },
  });

  // Cache scores
  await Promise.all([
    redis.set(RedisKeys.projectHot(projectId), hotScore, 'EX', 3600),
    redis.set(RedisKeys.projectTrending(projectId), trendingScore, 'EX', 3600),
  ]);
}

// Determine exposure level based on scores
export function determineExposureLevel(
  hotScore: number,
  trendingScore: number,
  qualityScore: number
): 'FEATURED' | 'TRENDING' | 'RISING' | 'STANDARD' {
  // Featured: top tier
  if (qualityScore >= 85 && (hotScore > 100 || trendingScore > 50)) {
    return 'FEATURED';
  }

  // Trending: growing fast
  if (trendingScore >= 30 && qualityScore >= 70) {
    return 'TRENDING';
  }

  // Rising: showing promise
  if (trendingScore >= 10 || (hotScore > 20 && qualityScore >= 55)) {
    return 'RISING';
  }

  return 'STANDARD';
}

// Batch update scores for all projects (run as cron job)
export async function updateAllProjectScores(): Promise<void> {
  const projects = await prisma.project.findMany({
    where: { isVerified: true },
    select: { id: true },
  });

  // Process in batches of 10
  const batchSize = 10;
  for (let i = 0; i < projects.length; i += batchSize) {
    const batch = projects.slice(i, i + batchSize);
    await Promise.all(batch.map(p => updateProjectScores(p.id)));
  }

  // Update leaderboards
  await updateLeaderboards();
}

// Update Redis leaderboards
async function updateLeaderboards(): Promise<void> {
  const categories = ['WEB_APP', 'CLI_TOOL', 'GAME', 'AI_ML', 'DATA_VIS', 'PRODUCTIVITY', 'OTHER'];

  for (const category of [...categories, 'all']) {
    const where: Prisma.ProjectWhereInput = category === 'all'
      ? { isVerified: true }
      : { isVerified: true, category: category as Prisma.EnumCategoryFilter };

    // Hot leaderboard
    const hotProjects = await prisma.project.findMany({
      where,
      orderBy: { hotScore: 'desc' },
      take: 100,
      select: { id: true, hotScore: true },
    });

    if (hotProjects.length > 0) {
      const members = hotProjects.flatMap(p => [p.hotScore, p.id]);
      await redis.zadd(RedisKeys.leaderboardHot(category.toLowerCase()), ...members);
    }

    // Trending leaderboard
    const trendingProjects = await prisma.project.findMany({
      where,
      orderBy: { trendingScore: 'desc' },
      take: 100,
      select: { id: true, trendingScore: true },
    });

    if (trendingProjects.length > 0) {
      const members = trendingProjects.flatMap(p => [p.trendingScore, p.id]);
      await redis.zadd(RedisKeys.leaderboardTrending(category.toLowerCase()), ...members);
    }
  }
}