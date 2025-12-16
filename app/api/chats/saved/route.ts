import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/auth'
import { Database } from '@/lib/database'

export async function GET(request: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id
    
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT 
          sc.id,
          sc.title,
          sc.folder_id as "folderId",
          sc.created_at as "createdAt",
          COUNT(cm.id) as "messageCount"
        FROM saved_chats sc
        LEFT JOIN chat_messages cm ON sc.id = cm.conversation_id
        WHERE sc.user_id = $1
        GROUP BY sc.id, sc.title, sc.folder_id, sc.created_at
        ORDER BY sc.created_at DESC
        LIMIT 50
      `, [userId])

      return NextResponse.json({ chats: result.rows })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error fetching saved chats:', error)
    return NextResponse.json({ chats: [] })
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireUser()
    const userId = session.user.id

    const body = await request.json()
    const { title, conversationId, folderId } = body

    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        INSERT INTO saved_chats (id, user_id, title, folder_id, created_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (id) DO UPDATE SET title = $3, folder_id = $4
        RETURNING id, title, folder_id as "folderId", created_at as "createdAt"
      `, [conversationId, userId, title, folderId || null])

      return NextResponse.json({ success: true, chat: result.rows[0] })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error saving chat:', error)
    return NextResponse.json({ error: 'Failed to save chat' }, { status: 500 })
  }
}
