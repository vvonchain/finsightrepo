import { NextResponse } from 'next/server';
import Database from '@/lib/database';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const queryId = searchParams.get('queryId');

  if (!queryId) {
    return NextResponse.json({
      error: 'Missing queryId parameter'
    }, { status: 400 });
  }

  try {
    const result = await Database.query(`
      SELECT * FROM query_workflows WHERE id = $1
    `, [queryId]);

    if (result.rows.length === 0) {
      return NextResponse.json({
        error: 'Query workflow not found'
      }, { status: 404 });
    }

    const workflow = result.rows[0];

    return NextResponse.json({
      queryId: workflow.id,
      conversationId: workflow.conversation_id,
      status: workflow.status,
      workflowRunId: workflow.workflow_run_id,
      startedAt: workflow.started_at,
      completedAt: workflow.completed_at,
      durationMs: workflow.duration_ms,
      resultData: workflow.result_data,
      errorMessage: workflow.error_message
    });
  } catch (error: any) {
    console.error('Workflow status error:', error);
    return NextResponse.json({
      error: error.message || 'Failed to fetch workflow status'
    }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const queryId = searchParams.get('queryId');

  if (!queryId) {
    return NextResponse.json({
      error: 'Missing queryId parameter'
    }, { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        let attempts = 0;
        const maxAttempts = 300; // 5 minutes max

        const pollInterval = setInterval(async () => {
          attempts++;

          try {
            const result = await Database.query(`
              SELECT * FROM query_workflows WHERE id = $1
            `, [queryId]);

            if (result.rows.length === 0) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: 'error',
                    error: 'Query workflow not found'
                  })}\n\n`
                )
              );
              clearInterval(pollInterval);
              controller.close();
              return;
            }

            const workflow = result.rows[0];

            // Send progress update
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: 'progress',
                  queryId: workflow.id,
                  status: workflow.status,
                  durationMs: workflow.duration_ms,
                  startedAt: workflow.started_at
                })}\n\n`
              )
            );

            // Check if completed
            if (workflow.status === 'completed' || workflow.status === 'failed') {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: 'complete',
                    queryId: workflow.id,
                    status: workflow.status,
                    resultData: workflow.result_data,
                    errorMessage: workflow.error_message,
                    durationMs: workflow.duration_ms
                  })}\n\n`
                )
              );
              clearInterval(pollInterval);
              controller.close();
              return;
            }

            // Timeout check
            if (attempts >= maxAttempts) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: 'error',
                    error: 'Query processing timeout'
                  })}\n\n`
                )
              );
              clearInterval(pollInterval);
              controller.close();
            }
          } catch (error: any) {
            console.error('Poll error:', error);
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  type: 'error',
                  error: error.message
                })}\n\n`
              )
            );
            clearInterval(pollInterval);
            controller.close();
          }
        }, 1000); // Poll every second
      } catch (error: any) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: 'error',
              error: error.message
            })}\n\n`
          )
        );
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}
