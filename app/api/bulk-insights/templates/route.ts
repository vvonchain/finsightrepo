import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth()
    // Return empty templates array for now
    // This endpoint can be expanded later when bulk insights feature is implemented
    return NextResponse.json({
      success: true,
      templates: []
    })
  } catch (error: any) {
    console.error('[BulkInsights] Error fetching templates:', error)
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json(
      { error: error.message || 'Failed to fetch templates' },
      { status: 500 }
    )
  }
}
