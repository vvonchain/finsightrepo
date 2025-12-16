import { NextRequest, NextResponse } from 'next/server'
import { ArtifactBundler } from '@/lib/services/artifact-bundler'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const { artifacts, responseText, citations, persona } = await req.json()

    if (!artifacts || artifacts.length === 0) {
      return NextResponse.json(
        { error: 'No artifacts to download' },
        { status: 400 }
      )
    }

    const bundler = new ArtifactBundler()

    artifacts.forEach((artifact: any, index: number) => {
      bundler.addSQLArtifact(artifact, index)
      bundler.addTableArtifact(artifact, index)
      bundler.addChartMetadata(artifact, index)
    })

    if (responseText) {
      bundler.addResponseSummary(responseText, citations || [], persona || 'detailed')
    }

    if (citations && citations.length > 0) {
      bundler.addCitationsCSV(citations)
    }

    const zipBlob = await bundler.generateZip()
    const buffer = Buffer.from(await zipBlob.arrayBuffer())

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="finsight-artifacts-${Date.now()}.zip"`,
      },
    })
  } catch (error) {
    console.error('[Download] Error generating artifact bundle:', error)
    return NextResponse.json(
      { error: 'Failed to generate download' },
      { status: 500 }
    )
  }
}
