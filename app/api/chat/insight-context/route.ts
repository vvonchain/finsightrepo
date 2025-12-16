import { NextRequest, NextResponse } from 'next/server'
import { insightContextManager } from '@/lib/services/insight-context-manager'

export const dynamic = 'force-dynamic'

// POST: Track active insight for a conversation
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { conversationId, insightId, insightData } = body

    if (!conversationId || !insightId) {
      return NextResponse.json(
        { error: 'conversationId and insightId are required' },
        { status: 400 }
      )
    }

    const result = await insightContextManager.trackActiveInsight(
      conversationId,
      insightId,
      insightData
    )

    if (!result) {
      return NextResponse.json(
        { error: 'Failed to track insight' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    console.error('Error tracking active insight:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET: Get active insight context for a conversation OR structured summary for an insight
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const conversationId = searchParams.get('conversationId')
    const insightId = searchParams.get('insightId')

    // If insightId provided, return structured summary for side panel
    if (insightId) {
      const { getStructuredInsightSummary } = await import('@/lib/services/insight-summary-service')
      const summary = await getStructuredInsightSummary(parseInt(insightId))
      
      if (!summary.success) {
        return NextResponse.json(
          { error: summary.error || 'Insight not found' },
          { status: 404 }
        )
      }
      
      return NextResponse.json(summary)
    }

    // Otherwise, return active insight context for conversation
    if (!conversationId) {
      return NextResponse.json(
        { error: 'conversationId or insightId is required' },
        { status: 400 }
      )
    }

    const context = insightContextManager.getActiveInsightContext(conversationId)

    return NextResponse.json({ success: true, data: context })
  } catch (error) {
    console.error('Error getting active insight context:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE: Clear active insight for a conversation
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const conversationId = searchParams.get('conversationId')

    if (!conversationId) {
      return NextResponse.json(
        { error: 'conversationId is required' },
        { status: 400 }
      )
    }

    insightContextManager.clearActiveInsight(conversationId)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error clearing active insight:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
