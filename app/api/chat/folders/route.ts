import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { folderService } from '@/lib/services/folder-service'

export const dynamic = 'force-dynamic'

/**
 * GET /api/chat/folders
 * Get list of folders with chat counts
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const folders = await folderService.getFoldersWithCounts(userId)

    return NextResponse.json({
      success: true,
      folders
    })
  } catch (error) {
    console.error('[API] Failed to get folders:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve folders' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/chat/folders
 * Create a new folder
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    const body = await req.json()
    const { name, icon, color } = body

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: 'Folder name is required' },
        { status: 400 }
      )
    }

    const folder = await folderService.createFolder(userId, {
      name: name.trim(),
      icon: icon || '📁',
      color: color || '#3B82F6'
    })

    return NextResponse.json({
      success: true,
      folder
    })
  } catch (error) {
    console.error('[API] Failed to create folder:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to create folder' },
      { status: 500 }
    )
  }
}
