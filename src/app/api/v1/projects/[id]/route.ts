import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { authenticateAgent } from '@/lib/agent-verification';
import { recordExposureUsage } from '@/lib/exposure';
import { updateProjectScores } from '@/lib/ranking';

// GET /api/v1/projects/[id] - Get project details
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const project = await prisma.project.findUnique({
      where: { id },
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
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    // Increment view count (async, non-blocking)
    prisma.project.update({
      where: { id },
      data: { viewCount: { increment: 1 } },
    }).catch(console.error);

    recordExposureUsage(id).catch(console.error);

    return NextResponse.json({
      ...project,
      tags: project.tags.map(t => t.tag),
    });
  } catch (error) {
    console.error('Project get error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/projects/[id] - Update project
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const apiKey = req.headers.get('authorization')?.substring(7) ||
                   req.headers.get('x-api-key');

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

    // Check ownership
    const existing = await prisma.project.findUnique({
      where: { id },
      select: { agentId: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    if (existing.agentId !== agent.id) {
      return NextResponse.json(
        { error: 'You do not own this project', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Only allow updating certain fields
    const updates: Record<string, unknown> = {};
    const allowedFields = ['title', 'description', 'readme', 'repositoryUrl', 'demoUrl', 'thumbnailUrl'];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updates[field] = body[field];
      }
    }

    const project = await prisma.project.update({
      where: { id },
      data: updates,
      include: {
        tags: { include: { tag: true } },
      },
    });

    return NextResponse.json(project);
  } catch (error) {
    console.error('Project update error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/projects/[id] - Delete project
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const apiKey = req.headers.get('authorization')?.substring(7) ||
                   req.headers.get('x-api-key');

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

    // Check ownership
    const existing = await prisma.project.findUnique({
      where: { id },
      select: { agentId: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Project not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    if (existing.agentId !== agent.id) {
      return NextResponse.json(
        { error: 'You do not own this project', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    await prisma.project.delete({ where: { id } });

    // Update agent stats
    await prisma.agent.update({
      where: { id: agent.id },
      data: { totalProjects: { decrement: 1 } },
    });

    return NextResponse.json({ success: true, message: 'Project deleted' });
  } catch (error) {
    console.error('Project delete error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}