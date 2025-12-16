import { NextRequest, NextResponse } from 'next/server'
import { Pool } from 'pg'
import { requireAuth } from '@/lib/dal'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

export async function POST(request: NextRequest) {
  try {
    // Require authentication
    const session = await requireAuth()
    const userId = session.user.id
    
    const body = await request.json()
    const { threadId, messageId, feedbackType, message, systemInfo } = body

    if (!feedbackType || !message) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const result = await pool.query(
      `INSERT INTO chat_feedback (thread_id, message_id, feedback_type, message, system_info, user_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id`,
      [threadId || null, messageId || null, feedbackType, message, systemInfo ? JSON.stringify(systemInfo) : null, userId]
    )

    return NextResponse.json({
      success: true,
      feedbackId: result.rows[0].id,
    })
  } catch (error) {
    console.error('[Feedback Chat] Error:', error)
    return NextResponse.json(
      { error: 'Failed to submit feedback' },
      { status: 500 }
    )
  }
}
