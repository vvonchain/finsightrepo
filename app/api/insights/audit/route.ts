import { NextRequest, NextResponse } from 'next/server'
import { EvidenceAuditService } from '@/lib/services/evidence-audit-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * GET /api/insights/audit
 * Run comprehensive evidence quality audit on all insights
 */
export async function GET(request: NextRequest) {
  try {
    console.log('[API] Starting evidence audit...')
    
    const auditService = new EvidenceAuditService()
    const report = await auditService.auditAllInsights()
    
    console.log('[API] Audit complete:', {
      totalInsights: report.totalInsights,
      highQuality: report.summary.highQualityInsights,
      needsAttention: report.summary.needsAttention,
      consolidationOps: report.summary.totalConsolidationOpportunities
    })
    
    return NextResponse.json({
      success: true,
      report
    })
  } catch (error: any) {
    console.error('[API] Evidence audit failed:', error)
    return NextResponse.json(
      {
        success: false,
        error: error.message
      },
      { status: 500 }
    )
  }
}
