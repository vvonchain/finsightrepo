import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAdmin } from '@/lib/dal'
import { getStagingDirectoryName } from '@/lib/utils/evidence-file-manager'

/**
 * POST /api/evidence/reject/:insightId
 * Reject staged evidence for an insight
 * REQUIRES: Admin role
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { insightId: string } }
) {
  try {
    // SECURITY: Require admin role
    const session = await requireAdmin()
    
    const insightId = parseInt(params.insightId, 10)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { notes } = body

    // Get staging directory name
    const stagingDirName = await getStagingDirectoryName(insightId)
    if (!stagingDirName) {
      return NextResponse.json(
        { error: 'No staged evidence found for this insight' },
        { status: 404 }
      )
    }

    // Check if approval record exists
    const existing = await Database.query(
      'SELECT * FROM evidence_approvals WHERE insight_id = $1',
      [insightId]
    )

    let result
    if (existing.rows.length > 0) {
      // Update existing record - clear approved files and checksum when rejecting
      result = await Database.query(
        `UPDATE evidence_approvals 
         SET status = 'rejected',
             rejected_at = NOW(),
             approved_at = NULL,
             approved_by = $2,
             approved_by_user_id = $3,
             approved_file_path = NULL,
             file_checksum = NULL,
             notes = $4,
             updated_at = NOW()
         WHERE insight_id = $1
         RETURNING *`,
        [insightId, session.user.email, session.user.id, notes || null]
      )
    } else {
      // Insert new record
      result = await Database.query(
        `INSERT INTO evidence_approvals 
         (insight_id, status, evidence_directory, rejected_at, approved_by, approved_by_user_id, notes)
         VALUES ($1, 'rejected', $2, NOW(), $3, $4, $5)
         RETURNING *`,
        [insightId, `evidence-staging/${stagingDirName}`, session.user.email, session.user.id, notes || null]
      )
    }

    console.log(`[Evidence Reject] ❌ Evidence rejected by admin ${session.user.email} (${session.user.id})`)

    return NextResponse.json({
      success: true,
      approval: result.rows[0]
    })

  } catch (error) {
    // Handle authorization errors
    if (error instanceof Error && error.message.includes('Forbidden')) {
      return NextResponse.json(
        { error: 'Forbidden - Admin access required to reject evidence' },
        { status: 403 }
      )
    }
    
    if (error instanceof Error && error.message.includes('Unauthorized')) {
      return NextResponse.json(
        { error: 'Unauthorized - Please sign in' },
        { status: 401 }
      )
    }

    console.error('[Evidence Reject] Error:', error)
    return NextResponse.json(
      { error: 'Failed to reject evidence' },
      { status: 500 }
    )
  }
}
