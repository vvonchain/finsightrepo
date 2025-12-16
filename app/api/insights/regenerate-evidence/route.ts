import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { EvidenceGenerator } from '@/lib/services/evidence-generator'
import { InsightsContextService } from '@/lib/services/insights-context-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * POST /api/insights/regenerate-evidence
 * Regenerate evidence for specific insights with updated pivot tables (includes grand totals)
 * Body: { insightIds: number[], threshold?: number }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { insightIds } = body
    
    if (!insightIds || !Array.isArray(insightIds)) {
      return NextResponse.json(
        { success: false, error: 'insightIds array required' },
        { status: 400 }
      )
    }
    
    console.log(`[API] Regenerating evidence for ${insightIds.length} insights (with grand totals in pivot tables)`)
    
    const results = []
    const generator = new EvidenceGenerator()
    
    for (const insightId of insightIds) {
      try {
        console.log(`\n${'='.repeat(80)}`)
        console.log(`Processing Insight #${insightId}`)
        console.log(`${'='.repeat(80)}`)
        
        const evidenceResult = await generator.generateEvidenceForInsight(insightId)
        
        results.push({
          insightId,
          success: true,
          stats: {
            filesGenerated: evidenceResult.files.length,
            filteredRecordCount: evidenceResult.totalRecords,
            totalRecords: evidenceResult.totalRecords
          }
        })
        
        console.log(`✅ SUCCESS: Generated ${evidenceResult.files.length} evidence files with ${evidenceResult.totalRecords} total records`)
      } catch (error: any) {
        console.error(`[API] Failed to regenerate insight #${insightId}:`, error)
        results.push({
          insightId,
          success: false,
          error: error.message
        })
      }
    }
    
    const successCount = results.filter(r => r.success).length
    console.log(`\n[API] Regeneration complete: ${successCount}/${insightIds.length} successful`)
    
    // Clear insights cache to ensure chat gets fresh data
    if (successCount > 0) {
      InsightsContextService.clearInsightsCache()
    }
    
    return NextResponse.json({
      success: true,
      results,
      summary: {
        total: insightIds.length,
        successful: successCount,
        failed: insightIds.length - successCount
      }
    })
  } catch (error: any) {
    console.error('[API] Evidence regeneration failed:', error)
    return NextResponse.json(
      {
        success: false,
        error: error.message
      },
      { status: 500 }
    )
  }
}
