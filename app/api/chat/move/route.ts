import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { databaseChatStorage } from '@/lib/storage/database-chat-storage'

export const dynamic = 'force-dynamic'

/**
 * POST /api/chat/move
 * Move a chat to a different folder
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const body = await req.json()
    const { chatId, folderName } = body

    if (!chatId) {
      return NextResponse.json(
        { success: false, error: 'Chat ID is required' },
        { status: 400 }
      )
    }

    const success = await databaseChatStorage.moveChatToFolder(
      parseInt(chatId),
      folderName,
      userId
    )

    if (!success) {
      return NextResponse.json(
        { success: false, error: 'Failed to move chat' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Chat moved successfully'
    })
  } catch (error) {
    console.error('[API] Failed to move chat:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to move chat' },
      { status: 500 }
    )
  }
}
