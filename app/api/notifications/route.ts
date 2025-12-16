import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { Database } from '@/lib/database'

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const { searchParams } = new URL(request.url)
    const read = searchParams.get('read')
    const limit = parseInt(searchParams.get('limit') || '50')
    
    // Complex query: for user-specific notifications use n.read,
    // for broadcast notifications check the join table
    let query = `
      SELECT 
        n.*,
        i.title as insight_title,
        i.category as insight_category,
        CASE 
          WHEN n.user_id IS NULL THEN 
            COALESCE((SELECT true FROM notification_user_read_status 
                      WHERE notification_id = n.id AND user_id = $1), false)
          ELSE n.read
        END as read,
        CASE 
          WHEN n.user_id IS NULL THEN 
            (SELECT read_at FROM notification_user_read_status 
             WHERE notification_id = n.id AND user_id = $1)
          ELSE n.read_at
        END as read_at
      FROM notifications n
      LEFT JOIN ai_insights i ON n.insight_id = i.id
      WHERE (n.user_id = $1 OR n.user_id IS NULL)
    `
    
    const params: any[] = [userId]
    let paramIndex = 2
    
    // Filter by read status using the computed read field
    if (read === 'true') {
      query += ` AND CASE 
        WHEN n.user_id IS NULL THEN 
          EXISTS(SELECT 1 FROM notification_user_read_status 
                 WHERE notification_id = n.id AND user_id = $1)
        ELSE n.read = true
      END`
    } else if (read === 'false') {
      query += ` AND CASE 
        WHEN n.user_id IS NULL THEN 
          NOT EXISTS(SELECT 1 FROM notification_user_read_status 
                     WHERE notification_id = n.id AND user_id = $1)
        ELSE n.read = false
      END`
    }
    
    query += ` ORDER BY n.created_at DESC LIMIT $${paramIndex}`
    params.push(limit)
    
    const result = await Database.query(query, params)
    
    return NextResponse.json({
      success: true,
      notifications: result.rows
    })
    
  } catch (error: any) {
    console.error('[NotificationsAPI] Error fetching:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch notifications' },
      { status: 500 }
    )
  }
}
