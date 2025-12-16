import { NextRequest, NextResponse } from 'next/server'
import { InsightsContextService } from '@/lib/services/insights-context-service'
import { requireUser } from '@/lib/auth'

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

    const insight = await InsightsContextService.getInsightById(insightId)
    
    if (!insight) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const chatContext = await InsightsContextService.generateInsightChatContext(insight)
    
    return NextResponse.json({
      insight: {
        id: insight.id,
        title: insight.title,
        category: insight.category,
        executive_summary: insight.executive_summary,
        chat_summary: insight.chat_summary,
        savings_amount: insight.savings_amount,
        savings_lower_bound: insight.savings_lower_bound,
        savings_upper_bound: insight.savings_upper_bound,
        confidence_score: insight.confidence_score,
        hfm_entity: insight.hfm_entity,
        hfm_cost_groups: insight.hfm_cost_groups,
        annualized_baseline: insight.annualized_baseline,
        recommendations: insight.recommendations,
        deep_dive_summary: insight.deep_dive_summary,
        deep_dive_questions: insight.deep_dive_questions
      },
      chatContext
    })
  } catch (error: any) {
    console.error('[Insight Context API] Error:', error)
    return NextResponse.json(
      { error: 'Failed to load insight context' },
      { status: 500 }
    )
  }
}
