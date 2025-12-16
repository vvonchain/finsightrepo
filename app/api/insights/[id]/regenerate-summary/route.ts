import { NextRequest, NextResponse } from 'next/server'
import { InsightsContextService } from '@/lib/services/insights-context-service'
import { generateStructuredSummary, saveStructuredSummary } from '@/lib/services/structured-summary-generator'
import { Database } from '@/lib/database'
import { ContentQualityService } from '@/lib/services/content-quality-service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * POST /api/insights/[id]/regenerate-summary
 * Regenerate executive summary and structured summary using current insight data
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const insightId = parseInt(id)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid insight ID' },
        { status: 400 }
      )
    }
    
    console.log(`[API] Regenerating summaries for insight #${insightId}`)
    
    // Fetch current insight data
    const result = await Database.query(
      'SELECT * FROM ai_insights WHERE id = $1',
      [insightId]
    )
    
    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Insight not found' },
        { status: 404 }
      )
    }
    
    const insight = result.rows[0]
    
    // Parse source_data if it's a string
    const sourceData = typeof insight.source_data === 'string' 
      ? JSON.parse(insight.source_data) 
      : insight.source_data
    
    // Regenerate executive summary using ContentQualityService
    const input = {
      title: insight.title,
      description: insight.description,
      category: insight.category,
      priority: insight.priority || 'medium',
      impact: insight.impact,
      savings_amount: insight.savings_amount,
      source_data: sourceData
    }
    
    const executiveSummary = ContentQualityService.generateExecutiveSummary(input)
    
    // Update insight with regenerated executive summary
    await Database.query(`
      UPDATE ai_insights 
      SET 
        executive_summary = $1,
        updated_at = NOW()
      WHERE id = $2
    `, [executiveSummary, insightId])
    
    // Regenerate structured summary for chat
    const structuredSummary = await generateStructuredSummary(insightId)
    if (structuredSummary) {
      await saveStructuredSummary(insightId, structuredSummary)
      console.log(`[API] Regenerated structured summary for insight #${insightId}`)
    }
    
    // Clear insights cache
    InsightsContextService.clearInsightsCache()
    
    return NextResponse.json({
      success: true,
      message: 'Summaries regenerated successfully',
      executiveSummary,
      structuredSummary
    })
  } catch (error: any) {
    console.error('[API] Failed to regenerate summary:', error)
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to regenerate summary' },
      { status: 500 }
    )
  }
}
