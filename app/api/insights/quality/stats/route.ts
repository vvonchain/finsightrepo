/**
 * Quality Statistics API
 * 
 * GET /api/insights/quality/stats
 * - Returns quality metrics for all insights
 * - Used by quality dashboard
 */

import { NextRequest, NextResponse } from 'next/server'
import { InsightQualityService } from '@/lib/services/insight-quality-service'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const stats = await InsightQualityService.getQualityStats()
    const needsImprovement = await InsightQualityService.getInsightsNeedingImprovement(75)

    return NextResponse.json({
      success: true,
      stats,
      needsImprovement: needsImprovement.map(insight => ({
        id: insight.id,
        title: insight.title,
        category: insight.category,
        qualityScore: insight.quality_score,
        issues: insight.quality_issues
      }))
    })

  } catch (error) {
    console.error('Error fetching quality stats:', error)
    return NextResponse.json(
      { 
        error: 'Failed to fetch quality stats', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
