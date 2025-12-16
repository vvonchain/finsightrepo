import { NextRequest, NextResponse } from 'next/server';
import { InsightDeletionService } from '@/lib/services/insight-deletion-service';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { insight_ids, reason } = body;

    if (!insight_ids || !Array.isArray(insight_ids)) {
      return NextResponse.json(
        { error: 'insight_ids array is required' },
        { status: 400 }
      );
    }

    const result = await InsightDeletionService.batchDelete(insight_ids);

    return NextResponse.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Batch deletion error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const candidates = await InsightDeletionService.getDeletionCandidates();
    
    return NextResponse.json({
      success: true,
      candidates
    });
  } catch (error) {
    console.error('Error fetching deletion candidates:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
