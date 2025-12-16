import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAdmin } from '@/lib/dal'
import { copyEvidenceToApproved, getStagingDirectoryName } from '@/lib/utils/evidence-file-manager'

/**
 * POST /api/evidence/approve/:insightId
 * Approve staged evidence for an insight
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
    const { notes, validationData } = body

    // Get staging directory name
    const stagingDirName = await getStagingDirectoryName(insightId)
    if (!stagingDirName) {
      return NextResponse.json(
        { error: 'No staged evidence found for this insight' },
        { status: 404 }
      )
    }

    // Copy evidence to immutable approved storage
    console.log(`[Evidence Approve] Copying evidence to immutable storage for insight ${insightId}`)
    const copyResult = await copyEvidenceToApproved(insightId, stagingDirName)
    
    if (!copyResult.success) {
      return NextResponse.json(
        { error: `Failed to copy evidence to approved storage: ${copyResult.error}` },
        { status: 500 }
      )
    }

    console.log(`[Evidence Approve] Successfully copied ${copyResult.filesCopied} files`)
    console.log(`[Evidence Approve] Approved path: ${copyResult.approvedPath}`)
    console.log(`[Evidence Approve] Checksum: ${copyResult.checksum}`)

    // Check if approval record exists
    const existing = await Database.query(
      'SELECT * FROM evidence_approvals WHERE insight_id = $1',
      [insightId]
    )

    let result
    if (existing.rows.length > 0) {
      // Update existing record
      result = await Database.query(
        `UPDATE evidence_approvals 
         SET status = 'approved',
             approved_by = $2,
             approved_by_user_id = $3,
             approved_at = NOW(),
             rejected_at = NULL,
             notes = $4,
             validation_baseline = $5,
             validation_evidence_total = $6,
             validation_variance_pct = $7,
             approved_file_path = $8,
             file_checksum = $9,
             updated_at = NOW()
         WHERE insight_id = $1
         RETURNING *`,
        [
          insightId,
          session.user.email,
          session.user.id,
          notes || null,
          validationData?.baseline || null,
          validationData?.evidenceTotal || null,
          validationData?.variancePct || null,
          copyResult.approvedPath,
          copyResult.checksum
        ]
      )
    } else {
      // Insert new record
      result = await Database.query(
        `INSERT INTO evidence_approvals 
         (insight_id, status, evidence_directory, approved_by, approved_by_user_id, 
          approved_at, notes, validation_baseline, validation_evidence_total, 
          validation_variance_pct, approved_file_path, file_checksum)
         VALUES ($1, 'approved', $2, $3, $4, NOW(), $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          insightId,
          `evidence-staging/${stagingDirName}`,
          session.user.email,
          session.user.id,
          notes || null,
          validationData?.baseline || null,
          validationData?.evidenceTotal || null,
          validationData?.variancePct || null,
          copyResult.approvedPath,
          copyResult.checksum
        ]
      )
    }

    console.log(`[Evidence Approve] ✅ Evidence approved by admin ${session.user.email} (${session.user.id})`)

    return NextResponse.json({
      success: true,
      approval: result.rows[0],
      immutableStorage: {
        path: copyResult.approvedPath,
        checksum: copyResult.checksum,
        filesCopied: copyResult.filesCopied
      }
    })

  } catch (error) {
    // Handle authorization errors
    if (error instanceof Error && error.message.includes('Forbidden')) {
      return NextResponse.json(
        { error: 'Forbidden - Admin access required to approve evidence' },
        { status: 403 }
      )
    }
    
    if (error instanceof Error && error.message.includes('Unauthorized')) {
      return NextResponse.json(
        { error: 'Unauthorized - Please sign in' },
        { status: 401 }
      )
    }

    console.error('[Evidence Approve] Error:', error)
    return NextResponse.json(
      { error: 'Failed to approve evidence' },
      { status: 500 }
    )
  }
}
