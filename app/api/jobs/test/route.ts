import { NextResponse } from 'next/server';
import { JobQueueService } from '@/lib/services/job-queue';

export const runtime = 'nodejs';
export const maxDuration = 30;

/**
 * GET /api/jobs/test
 * 
 * Test endpoint to verify the complete job queue flow:
 * 1. Submit a test job
 * 2. Wait for worker to process it
 * 3. Return the result
 */
export async function GET() {
  try {
    console.log('[Test] Starting job queue test...');
    
    // Step 1: Submit a test insight generation job
    const jobId = await JobQueueService.enqueue(
      'single_insight',
      {
        category: 'supplier_risk',
        query: 'Analyze ILENSYS total spend in 2024 - identify cost patterns',
        quality_threshold: 0.5, // Lower threshold for testing
        timeframe: '2024'
      },
      10 // High priority for faster processing
    );
    
    console.log('[Test] Job submitted:', jobId);
    
    // Step 2: Poll for completion (max 20 seconds)
    const maxAttempts = 20;
    let attempts = 0;
    let jobStatus = null;
    
    while (attempts < maxAttempts) {
      jobStatus = await JobQueueService.getStatus(jobId);
      
      if (!jobStatus) {
        return NextResponse.json(
          { error: 'Job not found', jobId },
          { status: 404 }
        );
      }
      
      console.log(`[Test] Status check ${attempts + 1}: ${jobStatus.status}`);
      
      if (jobStatus.status === 'completed' || jobStatus.status === 'failed') {
        break;
      }
      
      // Wait 1 second before next check
      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;
    }
    
    // Step 3: Return result
    if (!jobStatus) {
      return NextResponse.json(
        { error: 'Job status check timeout', jobId },
        { status: 408 }
      );
    }
    
    const testResult = {
      success: jobStatus.status === 'completed',
      jobId,
      status: jobStatus.status,
      duration_ms: jobStatus.duration_ms,
      attempts: attempts + 1,
      result: jobStatus.result_data,
      error: jobStatus.error_message,
      message: jobStatus.status === 'completed' 
        ? '✅ Job queue system working correctly!' 
        : '❌ Job failed - check error message'
    };
    
    console.log('[Test] Test completed:', testResult);
    
    return NextResponse.json(testResult);
    
  } catch (error: any) {
    console.error('[Test] Test failed:', error);
    return NextResponse.json(
      { 
        error: 'Test failed', 
        details: error.message,
        stack: error.stack 
      },
      { status: 500 }
    );
  }
}
