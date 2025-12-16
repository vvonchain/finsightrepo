import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { Database } from '@/lib/database'

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const notificationId = parseInt(params.id)
    
    // First check if this is a broadcast notification
    const checkResult = await Database.query(
      `SELECT user_id FROM notifications WHERE id = $1`,
      [notificationId]
    )
    
    if (checkResult.rows.length === 0) {
      return NextResponse.json({ error: 'Notification not found' }, { status: 404 })
    }
    
    const notification = checkResult.rows[0]
    
    if (notification.user_id === null) {
      // Broadcast notification - use join table
      await Database.query(
        `INSERT INTO notification_user_read_status (notification_id, user_id, read_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (notification_id, user_id) 
         DO UPDATE SET read_at = NOW()`,
        [notificationId, userId]
      )
    } else {
      // User-specific notification - update directly
      await Database.query(
        `UPDATE notifications 
         SET read = true, read_at = NOW() 
         WHERE id = $1 AND user_id = $2`,
        [notificationId, userId]
      )
    }
    
    return NextResponse.json({ 
      success: true,
      message: 'Notification marked as read'
    })
    
  } catch (error: any) {
    console.error('[NotificationsAPI] Error marking read:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to mark notification as read' },
      { status: 500 }
    )
  }
}
