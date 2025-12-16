import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import Database from '@/lib/database'
import { INSIGHT_EVIDENCE_QUERIES } from '@/lib/evidence/sql-queries'

export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser()
    
    const { id } = await params
    const insightId = parseInt(id)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    const db = Database.getInstance()
    
    const insight = await db.query(`
      SELECT 
        id,
        title,
        category,
        executive_summary,
        deep_dive_summary,
        chat_summary,
        baseline_summary,
        savings_amount,
        savings_lower_bound,
        savings_upper_bound,
        confidence_score,
        methodology_range,
        hfm_entity,
        hfm_cost_groups,
        fim_accounts,
        commodities,
        suppliers,
        cost_centers,
        annualized_baseline,
        transaction_count,
        time_period_years,
        baseline_time_period,
        recommendations,
        deep_dive_questions,
        assumptions,
        calculation_methodology,
        review_status,
        created_at,
        updated_at
      FROM ai_insights
      WHERE id = $1
    `, [insightId])

    if (!insight.rows || insight.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insightData = insight.rows[0]
    
    const evidenceQuery = INSIGHT_EVIDENCE_QUERIES[insightId]
    
    const evidenceFiles = await db.query(`
      SELECT 
        id,
        insight_id,
        evidence_type,
        file_path,
        file_name,
        record_count,
        total_spend,
        generated_at
      FROM insight_evidence_files
      WHERE insight_id = $1
      ORDER BY evidence_type, generated_at DESC
    `, [insightId])

    const fullContext = {
      insight: insightData,
      evidenceQuery: evidenceQuery || null,
      evidenceFiles: evidenceFiles.rows || [],
      metadata: {
        has_evidence_sql: !!evidenceQuery,
        evidence_file_count: evidenceFiles.rows?.length || 0,
        source_table: evidenceQuery?.sourceTable || 'unknown',
        baseline_method: evidenceQuery?.baselineMethod || 'unknown'
      }
    }

    return NextResponse.json({
      success: true,
      data: fullContext
    })

  } catch (error: any) {
    console.error('[Full Context API] Error:', error)
    return NextResponse.json(
      { error: 'Failed to load full insight context' },
      { status: 500 }
    )
  }
}
