import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAdmin } from '@/lib/dal'
import { copyEvidenceToApproved } from '@/lib/utils/evidence-file-manager'
import fs from 'fs/promises'
import path from 'path'

/**
 * POST /api/evidence/auto-approve
 * Auto-approve all insights with variance < 5%
 * REQUIRES: Admin role
 */
export async function POST(request: NextRequest) {
  try {
    // SECURITY: Require admin role
    const session = await requireAdmin()
    
    const summaryPath = path.join(process.cwd(), 'evidence-staging', 'VALIDATION_SUMMARY.md')
    
    let summaryContent: string
    try {
      summaryContent = await fs.readFile(summaryPath, 'utf-8')
    } catch (error) {
      return NextResponse.json({
        error: 'VALIDATION_SUMMARY.md not found. Please run evidence generation first.',
        path: summaryPath
      }, { status: 404 })
    }

    const insights = parseValidationSummary(summaryContent)
    const approvalThreshold = 5.0
    const eligibleInsights = insights.filter(i => 
      Math.abs(i.variancePct) < approvalThreshold && i.records > 0
    )

    console.log('[AutoApprove] Total insights:', insights.length)
    console.log('[AutoApprove] Eligible for approval (<5% variance):', eligibleInsights.length)

    const approved = []
    const skipped = []

    for (const insight of eligibleInsights) {
      try {
        // Extract directory name from full path
        const directoryName = insight.directory.split('/').pop() || ''
        
        // Copy evidence to immutable approved storage
        const copyResult = await copyEvidenceToApproved(insight.id, directoryName)
        
        if (!copyResult.success) {
          throw new Error(`Failed to copy evidence: ${copyResult.error}`)
        }

        const result = await Database.query(
          `INSERT INTO evidence_approvals (
            insight_id, 
            status, 
            evidence_directory,
            approved_by,
            approved_by_user_id,
            approved_at,
            notes,
            validation_baseline,
            validation_evidence_total,
            validation_variance_pct,
            approved_file_path,
            file_checksum
          ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7, $8, $9, $10, $11)
          ON CONFLICT (insight_id) DO UPDATE
          SET status = 'approved',
              approved_by = EXCLUDED.approved_by,
              approved_by_user_id = EXCLUDED.approved_by_user_id,
              approved_at = NOW(),
              notes = EXCLUDED.notes,
              validation_baseline = EXCLUDED.validation_baseline,
              validation_evidence_total = EXCLUDED.validation_evidence_total,
              validation_variance_pct = EXCLUDED.validation_variance_pct,
              approved_file_path = EXCLUDED.approved_file_path,
              file_checksum = EXCLUDED.file_checksum,
              updated_at = NOW()
          RETURNING *`,
          [
            insight.id,
            'approved',
            insight.directory,
            session.user.email,
            session.user.id,
            `Auto-approved: ${Math.abs(insight.variancePct).toFixed(2)}% variance (threshold: <${approvalThreshold}%)`,
            insight.baseline,
            insight.evidenceTotal,
            insight.variancePct,
            copyResult.approvedPath,
            copyResult.checksum
          ]
        )

        approved.push({
          insightId: insight.id,
          title: insight.title,
          variancePct: insight.variancePct,
          baseline: insight.baseline,
          evidenceTotal: insight.evidenceTotal,
          records: insight.records,
          immutablePath: copyResult.approvedPath,
          checksum: copyResult.checksum
        })

        console.log(`[AutoApprove] ✅ Approved insight #${insight.id}: ${insight.title} (${insight.variancePct.toFixed(2)}%)`)
      } catch (error) {
        console.error(`[AutoApprove] Failed to approve insight #${insight.id}:`, error)
        skipped.push({
          insightId: insight.id,
          title: insight.title,
          reason: error instanceof Error ? error.message : 'Unknown error'
        })
      }
    }

    const ineligibleInsights = insights.filter(i => 
      Math.abs(i.variancePct) >= approvalThreshold || i.records === 0
    )

    return NextResponse.json({
      success: true,
      summary: {
        totalInsights: insights.length,
        eligible: eligibleInsights.length,
        approved: approved.length,
        skipped: skipped.length,
        ineligible: ineligibleInsights.length
      },
      approved,
      skipped,
      ineligible: ineligibleInsights.map(i => ({
        insightId: i.id,
        title: i.title,
        variancePct: i.variancePct,
        records: i.records,
        reason: i.records === 0 
          ? 'No evidence records found' 
          : `Variance ${Math.abs(i.variancePct).toFixed(2)}% exceeds ${approvalThreshold}% threshold`
      }))
    })

  } catch (error) {
    // Handle authorization errors
    if (error instanceof Error && error.message.includes('Forbidden')) {
      return NextResponse.json(
        { error: 'Forbidden - Admin access required to auto-approve evidence' },
        { status: 403 }
      )
    }
    
    if (error instanceof Error && error.message.includes('Unauthorized')) {
      return NextResponse.json(
        { error: 'Unauthorized - Please sign in' },
        { status: 401 }
      )
    }

    console.error('[AutoApprove] Error:', error)
    return NextResponse.json(
      { 
        error: 'Auto-approval failed',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

interface ParsedInsight {
  id: number
  title: string
  baseline: number
  evidenceTotal: number
  variancePct: number
  records: number
  directory: string
  dataSource: string
}

function parseValidationSummary(content: string): ParsedInsight[] {
  const insights: ParsedInsight[] = []
  
  const insightBlocks = content.split(/###\s+[✅❌]\s+#(\d+):\s+(.+)/).slice(1)
  
  for (let i = 0; i < insightBlocks.length; i += 3) {
    const id = parseInt(insightBlocks[i], 10)
    const title = insightBlocks[i + 1].trim()
    const body = insightBlocks[i + 2]

    const baselineMatch = body.match(/\*\*Baseline:\*\*\s+\$?([\d,.-]+)/)
    const evidenceMatch = body.match(/\*\*Evidence Total:\*\*\s+\$?([\d,.-]+)/)
    const varianceMatch = body.match(/\*\*Variance:\*\*\s+\$?[\d,.-]+\s+\((-?[\d.]+)%\)/)
    const recordsMatch = body.match(/\*\*Records:\*\*\s+(\d+)/)
    const directoryMatch = body.match(/\*\*Directory:\*\*\s+`([^`]+)`/)
    const dataSourceMatch = body.match(/\*\*Data Source:\*\*\s+(\S+)/)

    if (baselineMatch && evidenceMatch && varianceMatch && recordsMatch && directoryMatch) {
      insights.push({
        id,
        title,
        baseline: parseFloat(baselineMatch[1].replace(/,/g, '')),
        evidenceTotal: parseFloat(evidenceMatch[1].replace(/,/g, '')),
        variancePct: parseFloat(varianceMatch[1]),
        records: parseInt(recordsMatch[1], 10),
        directory: directoryMatch[1],
        dataSource: dataSourceMatch ? dataSourceMatch[1] : 'unknown'
      })
    }
  }

  return insights
}
