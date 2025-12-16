import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { folderService } from '@/lib/services/folder-service'

export const dynamic = 'force-dynamic'

/**
 * PUT /api/chat/folders/[id]
 * Update a folder
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const folderId = parseInt(params.id)
    
    if (isNaN(folderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid folder ID' },
        { status: 400 }
      )
    }

    const body = await req.json()
    const { name, icon, color, position } = body

    const updates: any = {}
    if (name !== undefined) updates.name = name.trim()
    if (icon !== undefined) updates.icon = icon
    if (color !== undefined) updates.color = color
    if (position !== undefined) updates.position = position

    const folder = await folderService.updateFolder(folderId, userId, updates)

    return NextResponse.json({
      success: true,
      folder
    })
  } catch (error) {
    console.error('[API] Failed to update folder:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to update folder' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/chat/folders/[id]
 * Delete a folder (moves chats to "Uncategorized")
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const folderId = parseInt(params.id)
    
    if (isNaN(folderId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid folder ID' },
        { status: 400 }
      )
    }

    await folderService.deleteFolder(folderId, userId)

    return NextResponse.json({
      success: true,
      message: 'Folder deleted successfully'
    })
  } catch (error) {
    console.error('[API] Failed to delete folder:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Failed to delete folder' },
      { status: 500 }
    )
  }
}
