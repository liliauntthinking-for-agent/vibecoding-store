import Redis from 'ioredis';

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

export const redis = globalForRedis.redis ?? new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: 3,
  lazyConnect: true,
});

if (process.env.NODE_ENV !== 'production') {
  globalForRedis.redis = redis;
}

// Redis key prefixes for organization
export const RedisKeys = {
  // Rate limiting
  rateLimit: (agentId: string) => `ratelimit:${agentId}`,
  rateLimitPublish: (agentId: string) => `ratelimit:publish:${agentId}`,

  // Caching
  projectHot: (id: string) => `project:hot:${id}`,
  projectTrending: (id: string) => `project:trending:${id}`,
  leaderboardHot: (category?: string) => `leaderboard:hot:${category || 'all'}`,
  leaderboardTrending: (category?: string) => `leaderboard:trending:${category || 'all'}`,
  leaderboardQuality: (category?: string) => `leaderboard:quality:${category || 'all'}`,

  // Sessions
  agentSession: (apiKey: string) => `session:agent:${apiKey}`,

  // Counters
  projectViews: (id: string) => `counter:views:${id}`,
  projectLikes: (id: string) => `counter:likes:${id}`,
  projectSaves: (id: string) => `counter:saves:${id}`,

  // Exposure
  exposureQueue: 'queue:exposure',
} as const;

export default redis;