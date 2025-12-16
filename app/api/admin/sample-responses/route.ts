import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import { SampleQueryResponseGenerator } from '@/lib/services/sample-query-response-generator';
import Database from '@/lib/database';

export async function GET(req: Request) {
  try {
    await requireAuth();
    
    const url = new URL(req.url);
    const status = url.searchParams.get('status') || 'pending';
    
    let query = `
      SELECT 
        id,
        query_text,
        category,
        persona,
        response_content,
        artifacts,
        follow_up_questions,
        approval_status,
        rejection_reason,
        generated_at,
        approved_at
      FROM sample_query_responses
      WHERE 1=1
    `;
    
    const params: any[] = [];
    
    if (status && status !== 'all') {
      query += ` AND approval_status = $${params.length + 1}`;
      params.push(status);
    }
    
    query += ` ORDER BY generated_at DESC`;
    
    const client = await Database.getClient();
    const result = await client.query(query, params);
    client.release();
    
    return NextResponse.json({
      success: true,
      total: result.rows.length,
      responses: result.rows
    });
    
  } catch (error) {
    console.error('[Admin] Error fetching responses:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const body = await req.json();
    const action = body.action as 'generate' | 'approve' | 'reject' | 'move-to-cache';
    
    if (action === 'generate') {
      console.log('[Admin] Starting response generation...');
      await SampleQueryResponseGenerator.generateAllResponses();
      
      return NextResponse.json({
        success: true,
        message: 'Response generation started in background'
      });
    }
    
    if (action === 'approve') {
      const { responseId } = body;
      if (!responseId) {
        return NextResponse.json(
          { success: false, error: 'responseId required' },
          { status: 400 }
        );
      }
      
      await SampleQueryResponseGenerator.approveResponse(responseId, session.user.id);
      
      return NextResponse.json({
        success: true,
        message: `Response ${responseId} approved`
      });
    }
    
    if (action === 'reject') {
      const { responseId, reason } = body;
      if (!responseId || !reason) {
        return NextResponse.json(
          { success: false, error: 'responseId and reason required' },
          { status: 400 }
        );
      }
      
      await SampleQueryResponseGenerator.rejectResponse(responseId, reason);
      
      return NextResponse.json({
        success: true,
        message: `Response ${responseId} rejected`
      });
    }
    
    if (action === 'move-to-cache') {
      const count = await SampleQueryResponseGenerator.moveApprovedToCache();
      
      return NextResponse.json({
        success: true,
        message: `Moved ${count} responses to cache`
      });
    }
    
    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    );
    
  } catch (error) {
    console.error('[Admin] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
