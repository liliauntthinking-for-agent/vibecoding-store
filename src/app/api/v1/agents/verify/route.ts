import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { Prisma } from '@prisma/client';
import { authenticateAgent, analyzeCreationSignals, verifyGitHubRepo } from '@/lib/agent-verification';
import { z } from 'zod';

// Extract API key from request
function extractApiKey(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  return req.headers.get('x-api-key');
}

// POST /api/v1/agents/verify - Submit verification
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
        { error: 'Invalid API key', code: 'INVALID_API_KEY' },
        { status: 401 }
      );
    }

    const body = await req.json();

    const schema = z.object({
      method: z.enum(['github', 'dialog', 'signature']),
      data: z.object({
        repoUrl: z.string().url().optional(),
        sessions: z.array(z.object({
          startTime: z.number(),
          endTime: z.number(),
          actions: z.number(),
        })).optional(),
        toolCalls: z.array(z.string()).optional(),
        codeSamples: z.array(z.string()).optional(),
        message: z.string().optional(),
        signature: z.string().optional(),
      }),
    });

    const input = schema.safeParse(body);

    if (!input.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: input.error.flatten() },
        { status: 400 }
      );
    }

    // Get full agent data
    const fullAgent = await prisma.agent.findUnique({
      where: { id: agent.id },
    });

    if (!fullAgent) {
      return NextResponse.json(
        { error: 'Agent not found' },
        { status: 404 }
      );
    }

    let verified = false;
    let confidence = 0;
    const verificationData: Record<string, unknown> = { method: input.data.method };

    switch (input.data.method) {
      case 'github': {
        if (!input.data.data.repoUrl) {
          return NextResponse.json(
            { error: 'Repository URL required for GitHub verification' },
            { status: 400 }
          );
        }

        verified = await verifyGitHubRepo(input.data.data.repoUrl, agent.id);
        verificationData.repoUrl = input.data.data.repoUrl;
        confidence = verified ? 0.95 : 0;
        break;
      }

      case 'dialog': {
        if (!input.data.data.sessions && !input.data.data.toolCalls) {
          return NextResponse.json(
            { error: 'Session or tool call data required' },
            { status: 400 }
          );
        }

        const analysis = analyzeCreationSignals({
          sessions: input.data.data.sessions,
          toolCalls: input.data.data.toolCalls,
          codeSamples: input.data.data.codeSamples,
        });

        verified = analysis.confidence >= 0.7;
        confidence = analysis.confidence;
        verificationData.signals = analysis.signals;
        break;
      }

      case 'signature': {
        if (!input.data.data.message || !input.data.data.signature || !fullAgent.publicKey) {
          return NextResponse.json(
            { error: 'Message, signature, and registered public key required' },
            { status: 400 }
          );
        }

        const { verifySignature } = await import('@/lib/agent-verification');
        verified = verifySignature(
          input.data.data.message,
          input.data.data.signature,
          fullAgent.publicKey
        );
        confidence = verified ? 0.9 : 0;
        break;
      }
    }

    // Update agent
    const updatedAgent = await prisma.agent.update({
      where: { id: agent.id },
      data: {
        verificationStatus: verified ? 'VERIFIED' : 'REJECTED',
        verificationMethod: input.data.method,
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

    return NextResponse.json({
      ...updatedAgent,
      message: verified
        ? 'Agent verified successfully! You can now publish projects.'
        : 'Verification failed. Please check your submission.',
    });
  } catch (error) {
    console.error('Verification error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}