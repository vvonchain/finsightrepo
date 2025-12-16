import { NextRequest, NextResponse } from 'next/server'
import Database from '@/lib/database'

export const runtime = 'nodejs'

interface FeedbackRequest {
  messageId: string
  conversationId?: string
  rating: 'positive' | 'negative'
  timestamp?: string
  feedback?: string
}

export async function POST(req: NextRequest) {
  try {
    const body: FeedbackRequest = await req.json()
    
    const messageId = body.messageId
    const rating = body.rating
    const conversationId = body.conversationId || 'default'
    const userId = 'system' // In production, get from auth session

    console.log(`[Feedback] Message ${messageId}: ${rating || body.feedback}`)

    // Persist to database
    await Database.query(`
      INSERT INTO message_feedback (
        message_id, user_id, rating, notes, feedback_type, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (message_id, user_id) 
      DO UPDATE SET 
        rating = EXCLUDED.rating,
        notes = EXCLUDED.notes,
        updated_at = NOW()
    `, [
      messageId,
      userId,
      rating,
      body.feedback || null,
      'user_rating'
    ])

    return NextResponse.json({ 
      success: true, 
      messageId, 
      rating: rating || body.feedback
    })
  } catch (error) {
    console.error('[Feedback] Error:', error)
    return NextResponse.json(
      { error: 'Failed to save feedback' },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const conversationId = url.searchParams.get('conversationId')
    const messageId = url.searchParams.get('messageId')

    // Fetch from database
    if (messageId) {
      const result = await Database.query(`
        SELECT * FROM message_feedback WHERE message_id = $1
      `, [messageId])
      return NextResponse.json({ feedback: result.rows })
    }

    if (conversationId) {
      // Note: We don't have conversationId in message_feedback table
      // This would need to be joined with another table if needed
      return NextResponse.json({ feedback: [] })
    }

    // Return all feedback
    const result = await Database.query(`
      SELECT * FROM message_feedback 
      ORDER BY created_at DESC 
      LIMIT 100
    `)

    return NextResponse.json({ 
      feedback: result.rows,
      count: result.rows.length 
    })
  } catch (error) {
    console.error('[Feedback] GET error:', error)
    return NextResponse.json(
      { error: 'Failed to retrieve feedback' },
      { status: 500 }
    )
  }
}
