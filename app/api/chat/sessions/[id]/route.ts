import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { databaseChatStorage } from '@/lib/storage/database-chat-storage'

export const dynamic = 'force-dynamic'

/**
 * GET /api/chat/sessions/[id]
 * Retrieve a single chat session by ID
 */
export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const chatId = parseInt(params.id)

    if (isNaN(chatId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid chat ID' },
        { status: 400 }
      )
    }

    const chat = await databaseChatStorage.getChatById(chatId, userId)

    if (!chat) {
      return NextResponse.json(
        { success: false, error: 'Chat not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      chat
    })
  } catch (error) {
    console.error('[API] Failed to get chat session:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve chat session' },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/chat/sessions/[id]
 * Update a chat session
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const chatId = parseInt(params.id)

    if (isNaN(chatId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid chat ID' },
        { status: 400 }
      )
    }

    const body = await req.json()
    const { title, messages, mode, folder, artifacts, tags } = body

    const updatedChat = await databaseChatStorage.updateChat(chatId, userId, {
      title,
      messages,
      mode,
      folder,
      artifacts,
      tags
    })

    if (!updatedChat) {
      return NextResponse.json(
        { success: false, error: 'Chat not found or update failed' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      chat: updatedChat
    })
  } catch (error) {
    console.error('[API] Failed to update chat session:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to update chat session' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/chat/sessions/[id]
 * Delete a chat session
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const chatId = parseInt(params.id)

    if (isNaN(chatId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid chat ID' },
        { status: 400 }
      )
    }

    const deleted = await databaseChatStorage.deleteChat(chatId, userId)

    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Chat not found or delete failed' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Chat deleted successfully'
    })
  } catch (error) {
    console.error('[API] Failed to delete chat session:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to delete chat session' },
      { status: 500 }
    )
  }
}
