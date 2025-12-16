import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
// TODO: Consolidation - DeepDiveGenerator service removed

export async function POST(request: NextRequest) {
  try {
    const { insightId } = await request.json().catch(() => ({}))

    if (insightId) {
      const result = await Database.query(
        'SELECT id, title, description, category, impact, savings_amount, evidence_summary FROM ai_insights WHERE id = $1',
        [insightId]
      )

      if (result.rows.length === 0) {
        return NextResponse.json({ error: 'Insight not found' }, { status: 404 })
      }

      const insight = result.rows[0]
      console.log(`[DeepDive] Generating content for insight ${insightId}...`)

      // TODO: Consolidation - service removed
      // const deepDiveContent = await DeepDiveGenerator.generateDeepDiveContent(insight)
      
      return NextResponse.json({
        success: false,
        error: 'DeepDiveGenerator service removed during consolidation'
      }, { status: 501 })
    }

    console.log('[DeepDive] Starting batch generation for all insights...')

    const result = await Database.query(
      'SELECT id, title, description, category, impact, savings_amount, evidence_summary FROM ai_insights WHERE status = $1 ORDER BY id',
      ['approved']
    )

    const insights = result.rows
    console.log(`[DeepDive] Found ${insights.length} approved insights to process`)

    const results: Array<{ id: number; success: boolean; error?: string }> = []

    for (const insight of insights) {
      try {
        console.log(`[DeepDive] Processing insight ${insight.id}: ${insight.title}`)
        
        // TODO: Consolidation - service removed
        // const deepDiveContent = await DeepDiveGenerator.generateDeepDiveContent(insight)
        
        results.push({ id: insight.id, success: false, error: 'DeepDiveGenerator service removed' })
        console.log(`[DeepDive] ✗ Skipped insight ${insight.id} (service removed)`)
      } catch (error: any) {
        console.error(`[DeepDive] ✗ Failed insight ${insight.id}:`, error.message)
        results.push({ id: insight.id, success: false, error: error.message })
      }
    }

    const successCount = results.filter(r => r.success).length
    const failureCount = results.filter(r => !r.success).length

    console.log(`[DeepDive] Batch complete: ${successCount} succeeded, ${failureCount} failed`)

    return NextResponse.json({
      success: true,
      total: insights.length,
      successCount,
      failureCount,
      results
    })
  } catch (error: any) {
    console.error('[DeepDive] API error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate deep dive content' },
      { status: 500 }
    )
  }
}
