import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { Database } from '@/lib/database'

export const dynamic = 'force-dynamic'

interface FeedbackSubmitRequest {
  insightId: number
  insightTitle: string
  feedbackFromPerson: string
  feedbackText: string
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const body: FeedbackSubmitRequest = await req.json()
    
    const { insightId, insightTitle, feedbackFromPerson, feedbackText } = body

    // Validate required fields
    if (!insightId || !feedbackFromPerson || !feedbackText) {
      return NextResponse.json(
        { error: 'Missing required fields. Please fill in all fields.' },
        { status: 400 }
      )
    }

    // Validate feedback length (minimum 10 characters)
    if (feedbackText.trim().length < 10) {
      return NextResponse.json(
        { error: 'Feedback must be at least 10 characters long.' },
        { status: 400 }
      )
    }

    // Ensure the feedback table exists
    try {
      await Database.setupInsightFeedbackTable()
    } catch (error) {
      console.log('Feedback table already exists or error creating it:', error)
    }

    // Insert feedback into database
    const result = await Database.query(
      `INSERT INTO insight_feedback 
        (insight_id, insight_title, feedback_from_person, feedback_text, created_by, created_at) 
       VALUES ($1, $2, $3, $4, $5, NOW()) 
       RETURNING id`,
      [insightId, insightTitle, feedbackFromPerson, feedbackText.trim(), userId]
    )

    console.log(`[Feedback] New feedback submitted for insight ${insightId} by user ${userId}`)

    return NextResponse.json({
      success: true,
      feedbackId: result.rows[0].id,
      message: 'Feedback submitted successfully!'
    })

  } catch (error: any) {
    console.error('[Feedback Submit] Error:', error)
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json(
      { 
        error: 'Failed to submit feedback. Please try again.',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const insightId = searchParams.get('insightId')

    let query = `
      SELECT 
        f.*,
        i.title as current_insight_title
      FROM insight_feedback f
      LEFT JOIN ai_insights i ON f.insight_id = i.id
      ORDER BY f.created_at DESC
    `
    const params: any[] = []

    if (insightId) {
      query = `
        SELECT 
          f.*,
          i.title as current_insight_title
        FROM insight_feedback f
        LEFT JOIN ai_insights i ON f.insight_id = i.id
        WHERE f.insight_id = $1
        ORDER BY f.created_at DESC
      `
      params.push(parseInt(insightId))
    }

    const result = await Database.query(query, params)

    return NextResponse.json({
      success: true,
      feedback: result.rows,
      count: result.rows.length
    })

  } catch (error) {
    console.error('[Feedback GET] Error:', error)
    return NextResponse.json(
      { error: 'Failed to retrieve feedback' },
      { status: 500 }
    )
  }
}
