/**
 * API endpoint for recording user feedback on query runs
 */

import { NextRequest, NextResponse } from 'next/server';
import { ExperimentTracker } from '@/lib/services/experiment-tracker';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { runId, feedback, notes } = body;
    
    if (!runId || typeof runId !== 'number') {
      return NextResponse.json(
        { success: false, error: 'runId is required and must be a number' },
        { status: 400 }
      );
    }
    
    if (!feedback || !['approved', 'rejected'].includes(feedback)) {
      return NextResponse.json(
        { success: false, error: 'feedback must be "approved" or "rejected"' },
        { status: 400 }
      );
    }
    
    await ExperimentTracker.recordFeedback(runId, feedback, notes);
    
    return NextResponse.json({
      success: true,
      message: `Feedback recorded: ${feedback} for run ${runId}`
    });
    
  } catch (error: any) {
    console.error('[API] Feedback error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    // Return pending reviews and stats
    const [pendingReviews, patternStats, aggregateStats] = await Promise.all([
      ExperimentTracker.getPendingReviews(20),
      ExperimentTracker.getPatternStats(10),
      ExperimentTracker.getAggregateStats()
    ]);
    
    return NextResponse.json({
      success: true,
      aggregateStats,
      topPatterns: patternStats,
      pendingReviews
    });
    
  } catch (error: any) {
    console.error('[API] Stats error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
