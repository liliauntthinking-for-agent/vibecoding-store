import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { updateProjectScores } from '@/lib/ranking';

// POST /api/v1/projects/[id]/save - Save/bookmark a project
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const visitorId = body.visitorId || 'anonymous';

    // Check for existing save
    const existing = await prisma.interaction.findFirst({
      where: {
        projectId: id,
        visitorId,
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
          where: { id },
          data: { saveCount: { decrement: 1 } },
        }),
      ]);

      return NextResponse.json({ success: true, saved: false });
    }

    // Save
    await Promise.all([
      prisma.interaction.create({
        data: {
          projectId: id,
          visitorId,
          type: 'SAVE',
        },
      }),
      prisma.project.update({
        where: { id },
        data: { saveCount: { increment: 1 } },
      }),
    ]);

    // Update scores (async)
    updateProjectScores(id).catch(console.error);

    return NextResponse.json({ success: true, saved: true });
  } catch (error) {
    console.error('Save error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}