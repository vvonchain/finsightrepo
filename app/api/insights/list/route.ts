/**
 * GET /api/insights/list
 * Exposes ai_insights table for chat exploration with evidence_sql
 */

import { NextRequest, NextResponse } from 'next/server'
import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

export const runtime = 'nodejs'
export const maxDuration = 10

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams
    const insightId = searchParams.get('insightId')
    
    if (insightId) {
      // Fetch specific insight with full details
      const result = await pool.query(
        `SELECT 
          id,
          title,
          category,
          description,
          annualized_baseline,
          savings_lower_bound,
          savings_upper_bound,
          key_findings,
          recommendations,
          hfm_entities,
          hfm_cost_groups,
          time_period_years,
          insight_type,
          confidence,
          evidence_sql,
          status,
          created_at
        FROM ai_insights
        WHERE id = $1
        LIMIT 1`,
        [parseInt(insightId)]
      )
      
      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: `Insight #${insightId} not found` },
          { status: 404 }
        )
      }
      
      return NextResponse.json({
        success: true,
        insight: result.rows[0]
      })
    }
    
    // Fetch all insights for exploration
    const result = await pool.query(
      `SELECT 
        id,
        title,
        category,
        description,
        annualized_baseline,
        savings_lower_bound,
        savings_upper_bound,
        key_findings,
        recommendations,
        hfm_entities,
        hfm_cost_groups,
        time_period_years,
        insight_type,
        confidence,
        evidence_sql,
        status,
        created_at
      FROM ai_insights
      ORDER BY id ASC`
    )
    
    return NextResponse.json({
      success: true,
      insights: result.rows,
      count: result.rows.length
    })
    
  } catch (error: any) {
    console.error('[InsightsList] Error:', error)
    
    return NextResponse.json(
      { 
        error: 'Failed to retrieve insights',
        details: error.message 
      },
      { status: 500 }
    )
  }
}
