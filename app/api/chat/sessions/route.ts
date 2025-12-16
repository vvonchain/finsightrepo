import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { databaseChatStorage } from '@/lib/storage/database-chat-storage'

export const dynamic = 'force-dynamic'

/**
 * GET /api/chat/sessions
 * Retrieve all chat sessions with optional filtering and search
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const searchParams = req.nextUrl.searchParams
    const search = searchParams.get('search') || ''
    const folder = searchParams.get('folder')
    const mode = searchParams.get('mode')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const sortBy = searchParams.get('sortBy') as 'recent' | 'oldest' | 'alphabetical' | 'messages' | 'relevant' | null
    const limit = parseInt(searchParams.get('limit') || '50')

    const chats = await databaseChatStorage.searchChatsFullText(
      userId,
      search,
      {
        folder: folder || undefined,
        mode: mode || undefined,
        dateFrom: dateFrom ? new Date(dateFrom) : undefined,
        dateTo: dateTo ? new Date(dateTo) : undefined,
        sortBy: sortBy || 'recent',
        limit
      }
    )

    return NextResponse.json({
      success: true,
      chats,
      sessions: chats, // Also provide as 'sessions' for sidebar compatibility
      count: chats.length
    })
  } catch (error) {
    console.error('[API] Failed to get chat sessions:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve chat sessions' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/chat/sessions
 * Create a new chat session
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const body = await req.json()
    const { title, messages, mode, folder, artifacts, tags, category } = body

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { success: false, error: 'Messages array is required' },
        { status: 400 }
      )
    }

    const chatTitle = title || databaseChatStorage.generateTitle(messages)

    const savedChat = await databaseChatStorage.saveChat(
      userId,
      chatTitle,
      messages,
      mode || 'pro',
      { folder, artifacts, tags, category }
    )

    if (!savedChat) {
      return NextResponse.json(
        { success: false, error: 'Failed to save chat' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      chat: savedChat
    })
  } catch (error) {
    console.error('[API] Failed to create chat session:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create chat session' },
      { status: 500 }
    )
  }
}
