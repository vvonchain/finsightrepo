/**
 * Quality Validation API
 * 
 * POST /api/insights/quality/validate
 * - Validates a single insight against CFO-grade standards
 * - Returns quality score and issues
 */

import { NextRequest, NextResponse } from 'next/server'
import { InsightQualityService } from '@/lib/services/insight-quality-service'
import Database from '@/lib/database'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { insightId, saveToDatabase } = body

    if (!insightId) {
      return NextResponse.json(
        { error: 'Missing insightId parameter' },
        { status: 400 }
      )
    }

    // Fetch insight from database
    const result = await Database.query(
      `SELECT 
        id, impact, savings_amount, evidence_tables, 
        calculation_methodology, executive_summary,
        title, category
      FROM ai_insights 
      WHERE id = $1`,
      [insightId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insight = result.rows[0]

    // Validate insight
    const validation = await InsightQualityService.validateInsight({
      id: insight.id,
      impact: insight.impact,
      savings_amount: insight.savings_amount,
      evidence_tables: insight.evidence_tables,
      calculation_methodology: insight.calculation_methodology,
      executive_summary: insight.executive_summary
    })

    // Optionally save to database
    if (saveToDatabase) {
      await InsightQualityService.saveQualityMetrics(insight.id, validation)
    }

    return NextResponse.json({
      success: true,
      insightId: insight.id,
      title: insight.title,
      category: insight.category,
      validation: {
        passed: validation.passed,
        score: validation.score,
        issues: validation.issues,
        warnings: validation.warnings
      }
    })

  } catch (error) {
    console.error('Error validating insight:', error)
    return NextResponse.json(
      { 
        error: 'Failed to validate insight', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
