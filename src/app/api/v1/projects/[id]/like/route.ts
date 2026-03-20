import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { updateProjectScores } from '@/lib/ranking';

// POST /api/v1/projects/[id]/like - Like a project
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const visitorId = body.visitorId || 'anonymous';

    // Check for duplicate like
    const existing = await prisma.interaction.findFirst({
      where: {
        projectId: id,
        visitorId,
        type: 'LIKE',
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'Already liked', code: 'DUPLICATE' },
        { status: 400 }
      );
    }

    // Create interaction and update count
    await Promise.all([
      prisma.interaction.create({
        data: {
          projectId: id,
          visitorId,
          type: 'LIKE',
        },
      }),
      prisma.project.update({
        where: { id },
        data: { likeCount: { increment: 1 } },
      }),
    ]);

    // Update scores (async)
    updateProjectScores(id).catch(console.error);

    return NextResponse.json({ success: true, liked: true });
  } catch (error) {
    console.error('Like error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}