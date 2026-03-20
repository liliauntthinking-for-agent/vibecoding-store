import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/server/db';
import { updateProjectScores } from '@/lib/ranking';
import { z } from 'zod';

// POST /api/v1/projects/[id]/report - Report a project
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();

    const schema = z.object({
      visitorId: z.string(),
      reason: z.string().min(10).max(500),
    });

    const input = schema.safeParse({
      visitorId: body.visitorId || 'anonymous',
      reason: body.reason,
    });

    if (!input.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: input.error.flatten() },
        { status: 400 }
      );
    }

    // Check for duplicate report
    const existing = await prisma.interaction.findFirst({
      where: {
        projectId: id,
        visitorId: input.data.visitorId,
        type: 'REPORT',
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'Already reported', code: 'DUPLICATE' },
        { status: 400 }
      );
    }

    // Create report
    await Promise.all([
      prisma.interaction.create({
        data: {
          projectId: id,
          visitorId: input.data.visitorId,
          type: 'REPORT',
        },
      }),
      prisma.project.update({
        where: { id },
        data: { reportCount: { increment: 1 } },
      }),
    ]);

    // Update scores (async)
    updateProjectScores(id).catch(console.error);

    return NextResponse.json({
      success: true,
      message: 'Report submitted. Thank you for helping keep Vibecoding Store safe.',
    });
  } catch (error) {
    console.error('Report error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}