import { NextRequest, NextResponse } from 'next/server'
import { ArtifactBundleService } from '@/lib/services/artifact-bundle'

export async function POST(request: NextRequest) {
  try {
    const { conversationId, title, includeMetadata = true } = await request.json()

    if (!conversationId) {
      return NextResponse.json(
        { error: 'Conversation ID is required' },
        { status: 400 }
      )
    }

    // Create artifact bundle using the service
    const zipBlob = await ArtifactBundleService.createBundle({
      conversationId,
      title,
      includeMetadata
    })

    // Generate filename
    const sanitizedTitle = (title || 'conversation')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50)
    
    const timestamp = new Date().toISOString().split('T')[0]
    const filename = `finsight-artifacts-${sanitizedTitle}-${timestamp}.zip`

    // Convert blob to ArrayBuffer for NextResponse
    const arrayBuffer = await zipBlob.arrayBuffer()

    return new NextResponse(arrayBuffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('[ArtifactDownload] Error creating bundle:', error)
    
    const errorMessage = error instanceof Error 
      ? error.message 
      : 'Failed to create artifact bundle'
    
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    )
  }
}
