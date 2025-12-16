import { NextRequest, NextResponse } from 'next/server';
import { JobQueueService } from '@/lib/services/job-queue';

export const runtime = 'nodejs';
export const maxDuration = 10; // 10 seconds should be enough for job submission

/**
 * POST /api/jobs/submit
 * 
 * Submits a new background job to the queue
 * 
 * Body:
 * - jobType: string (e.g., 'single_insight', 'batch_insights', 'executive_query')
 * - payload: object (job-specific data)
 * - priority?: number (optional, default 0, higher = more urgent)
 * - scheduledFor?: string (optional ISO date string for delayed execution)
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jobType, payload, priority = 0, scheduledFor } = body;
    
    // Validate required fields
    if (!jobType) {
      return NextResponse.json(
        { error: 'jobType is required' },
        { status: 400 }
      );
    }
    
    if (!payload) {
      return NextResponse.json(
        { error: 'payload is required' },
        { status: 400 }
      );
    }
    
    // Validate job type
    const validJobTypes = ['single_insight', 'batch_insights', 'executive_query'];
    if (!validJobTypes.includes(jobType)) {
      return NextResponse.json(
        { error: `Invalid jobType. Must be one of: ${validJobTypes.join(', ')}` },
        { status: 400 }
      );
    }
    
    // Parse scheduledFor if provided
    const scheduledDate = scheduledFor ? new Date(scheduledFor) : undefined;
    
    // Enqueue the job
    const jobId = await JobQueueService.enqueue(
      jobType,
      payload,
      priority,
      scheduledDate
    );
    
    return NextResponse.json({
      success: true,
      jobId,
      jobType,
      priority,
      scheduledFor: scheduledDate?.toISOString() || null,
      statusUrl: `/api/jobs/status/${jobId}`
    });
    
  } catch (error: any) {
    console.error('[API] Job submission error:', error);
    return NextResponse.json(
      { error: 'Failed to submit job', details: error.message },
      { status: 500 }
    );
  }
}

/**
 * GET /api/jobs/submit
 * 
 * Returns API documentation and queue statistics
 */
export async function GET() {
  try {
    const stats = await JobQueueService.getStats();
    
    return NextResponse.json({
      endpoint: '/api/jobs/submit',
      method: 'POST',
      description: 'Submit a background job to the queue',
      validJobTypes: ['single_insight', 'batch_insights', 'executive_query'],
      queueStats: stats,
      example: {
        jobType: 'single_insight',
        payload: {
          category: 'supplier_risk',
          query: 'Analyze ILENSYS total spend in 2024',
          quality_threshold: 0.7
        },
        priority: 0
      }
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: 'Failed to get queue stats', details: error.message },
      { status: 500 }
    );
  }
}
