import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { threadService } from '@/lib/services/thread-service'

/**
 * GET /api/chat/threads?messageId=xxx
 * Get all threads for a specific message
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const searchParams = req.nextUrl.searchParams
    const messageId = searchParams.get('messageId')

    if (!messageId) {
      return NextResponse.json(
        { success: false, error: 'messageId is required' },
        { status: 400 }
      )
    }

    const threads = await threadService.getThreads(messageId, userId)

    return NextResponse.json({
      success: true,
      threads,
      count: threads.length
    })
  } catch (error) {
    console.error('[API] Failed to get threads:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve threads' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/chat/threads
 * Create a new thread
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const body = await req.json()
    const { rootChatId, parentMessageId, title } = body

    if (!rootChatId || !parentMessageId || !title) {
      return NextResponse.json(
        { success: false, error: 'rootChatId, parentMessageId, and title are required' },
        { status: 400 }
      )
    }

    const thread = await threadService.createThread(
      userId,
      parseInt(rootChatId),
      parentMessageId,
      title
    )

    if (!thread) {
      return NextResponse.json(
        { success: false, error: 'Failed to create thread' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      thread
    })
  } catch (error) {
    console.error('[API] Failed to create thread:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create thread' },
      { status: 500 }
    )
  }
}
