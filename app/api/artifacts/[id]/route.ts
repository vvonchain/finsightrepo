import { NextRequest, NextResponse } from 'next/server'
import { artifactStorage } from '@/lib/storage/artifact-storage'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const artifactId = params.id

    if (!artifactId) {
      return NextResponse.json(
        { error: 'Artifact ID is required' },
        { status: 400 }
      )
    }

    const artifact = await artifactStorage.get(artifactId)

    if (!artifact) {
      return NextResponse.json(
        { error: 'Artifact not found or expired' },
        { status: 404 }
      )
    }

    return NextResponse.json(artifact)
  } catch (error) {
    console.error('[Artifact API] Error fetching artifact:', error)
    return NextResponse.json(
      { error: 'Failed to fetch artifact' },
      { status: 500 }
    )
  }
}
