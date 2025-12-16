import { NextRequest, NextResponse } from 'next/server';
import { JobQueueService } from '@/lib/services/job-queue';

export const runtime = 'nodejs';
export const maxDuration = 30; // 30 seconds for long-polling/SSE

/**
 * GET /api/jobs/status/[jobId]
 * 
 * Get job status by ID
 * - Query param stream=true → SSE stream for real-time updates
 * - No stream param → Simple JSON polling
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await params;
  const { searchParams } = new URL(req.url);
  const isStream = searchParams.get('stream') === 'true';
  
  // SSE Stream for real-time updates
  if (isStream) {
    const encoder = new TextEncoder();
    
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (data: any) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        };
        
        // Poll for status updates
        const pollInterval = setInterval(async () => {
          try {
            const status = await JobQueueService.getStatus(jobId);
            
            if (!status) {
              sendEvent({ error: 'Job not found' });
              clearInterval(pollInterval);
              controller.close();
              return;
            }
            
            sendEvent(status);
            
            // Close stream when job is complete or failed
            if (status.status === 'completed' || status.status === 'failed') {
              clearInterval(pollInterval);
              
              // Send final status and close
              setTimeout(() => {
                controller.close();
              }, 500);
            }
          } catch (error: any) {
            console.error('[SSE] Poll error:', error);
            sendEvent({ error: error.message });
            clearInterval(pollInterval);
            controller.close();
          }
        }, 1000); // Poll every second
        
        // Cleanup on client disconnect
        req.signal.addEventListener('abort', () => {
          clearInterval(pollInterval);
          controller.close();
        });
        
        // Timeout after 60 seconds
        setTimeout(() => {
          sendEvent({ error: 'Stream timeout' });
          clearInterval(pollInterval);
          controller.close();
        }, 60000);
      }
    });
    
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable nginx buffering
      }
    });
  }
  
  // Simple JSON polling (default)
  try {
    const status = await JobQueueService.getStatus(jobId);
    
    if (!status) {
      return NextResponse.json(
        { error: 'Job not found' },
        { status: 404 }
      );
    }
    
    return NextResponse.json(status);
    
  } catch (error: any) {
    console.error('[API] Job status error:', error);
    return NextResponse.json(
      { error: 'Failed to get job status', details: error.message },
      { status: 500 }
    );
  }
}

