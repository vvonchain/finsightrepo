import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { unifiedStorage } from '@/lib/storage/unified-storage'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id

    const { id } = await params
    const messageId = id
    const sqlQuery = await unifiedStorage.getMessageSQLQuery(messageId, userId)

    if (!sqlQuery) {
      return NextResponse.json(
        { error: 'SQL query not found for this message' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      sqlQuery,
      messageId
    })
  } catch (error) {
    console.error('Error retrieving SQL query:', error)
    return NextResponse.json(
      { error: 'Failed to retrieve SQL query' },
      { status: 500 }
    )
  }
}