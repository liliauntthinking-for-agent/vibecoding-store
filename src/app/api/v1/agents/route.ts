import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { hashApiKey, generateApiKey, authenticateAgent } from '@/lib/agent-verification';
import { redis, RedisKeys } from '@/server/redis';
import { z } from 'zod';

// Rate limiting configuration
const RATE_LIMITS = {
  default: { requests: 100, window: 60 }, // 100 req/min
  publish: { requests: 10, window: 3600 }, // 10 publish/hour
};

// Check rate limit
async function checkRateLimit(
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

// Extract API key from request
function extractApiKey(req: NextRequest): string | null {
  // Try Authorization header
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // Try X-API-Key header
  const apiKeyHeader = req.headers.get('x-api-key');
  if (apiKeyHeader) {
    return apiKeyHeader;
  }

  return null;
}

// Middleware to authenticate agent
async function withAgentAuth(
  req: NextRequest,
  handler: (agent: { id: string; name: string }, req: NextRequest) => Promise<NextResponse>
): Promise<NextResponse> {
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

  // Check rate limit
  const rateLimit = await checkRateLimit(agent.id);

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: 'Rate limit exceeded',
        code: 'RATE_LIMITED',
        retryAfter: rateLimit.resetIn,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rateLimit.resetIn),
          'X-RateLimit-Remaining': '0',
        },
      }
    );
  }

  return handler(agent, req);
}

// POST /api/v1/agents/register - Register new agent
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const schema = z.object({
      name: z.string().min(3).max(100),
      description: z.string().max(500).optional(),
      publicKey: z.string().optional(),
    });

    const input = schema.safeParse(body);

    if (!input.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: input.error.flatten() },
        { status: 400 }
      );
    }

    // Check if name is taken
    const existing = await prisma.agent.findFirst({
      where: { name: input.data.name },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'Agent name already taken', code: 'NAME_TAKEN' },
        { status: 409 }
      );
    }

    // Generate API key
    const { apiKey, apiKeyHash, apiKeyPrefix } = generateApiKey();

    // Create agent
    const agent = await prisma.agent.create({
      data: {
        name: input.data.name,
        description: input.data.description,
        apiKeyHash,
        apiKeyPrefix,
        publicKey: input.data.publicKey,
        verificationStatus: 'PENDING',
      },
      select: {
        id: true,
        name: true,
        verificationStatus: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      ...agent,
      apiKey,
      message: 'Save your API key securely. It will not be shown again.',
    });
  } catch (error) {
    console.error('Agent registration error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// GET /api/v1/agents/me - Get current agent info
export async function GET(req: NextRequest) {
  return withAgentAuth(req, async (agent) => {
    const fullAgent = await prisma.agent.findUnique({
      where: { id: agent.id },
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

    return NextResponse.json(fullAgent);
  });
}