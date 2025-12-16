import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'

/**
 * GET /api/evidence/approval-status/:insightId
 * Get approval status for an insight's staged evidence
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { insightId: string } }
) {
  try {
    const insightId = parseInt(params.insightId, 10)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    const result = await Database.query(
      'SELECT * FROM evidence_approvals WHERE insight_id = $1',
      [insightId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json({
        insightId,
        status: 'pending',
        exists: false
      })
    }

    return NextResponse.json({
      insightId,
      status: result.rows[0].status,
      exists: true,
      approval: result.rows[0]
    })

  } catch (error) {
    console.error('[Evidence Approval Status] Error:', error)
    return NextResponse.json(
      { error: 'Failed to get approval status' },
      { status: 500 }
    )
  }
}
