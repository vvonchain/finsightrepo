import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { Database } from '@/lib/database'

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    // Mark user-specific notifications as read
    await Database.query(
      `UPDATE notifications 
       SET read = true, read_at = NOW() 
       WHERE read = false AND user_id = $1`,
      [userId]
    )
    
    // Mark broadcast notifications as read using join table
    // Get all unread broadcast notifications for this user
    await Database.query(
      `INSERT INTO notification_user_read_status (notification_id, user_id, read_at)
       SELECT n.id, $1, NOW()
       FROM notifications n
       WHERE n.user_id IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM notification_user_read_status nurs
           WHERE nurs.notification_id = n.id AND nurs.user_id = $1
         )
       ON CONFLICT (notification_id, user_id) DO NOTHING`,
      [userId]
    )
    
    return NextResponse.json({ 
      success: true,
      message: 'All notifications marked as read'
    })
    
  } catch (error: any) {
    console.error('[NotificationsAPI] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to mark all as read' },
      { status: 500 }
    )
  }
}
