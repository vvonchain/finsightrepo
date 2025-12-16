import { NextResponse } from 'next/server'
import { ArtifactGenerator } from '@/lib/services/artifact-generator'
import { formatArtifactChunk } from '@/lib/types/streaming-events'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(req: Request) {
  try {
    const { queryAnalysis, retrievedData, persona, artifactType } = await req.json()

    if (!queryAnalysis || !retrievedData || !artifactType) {
      return NextResponse.json(
        { error: 'Missing required fields: queryAnalysis, retrievedData, and artifactType' },
        { status: 400 }
      )
    }

    const artifactGenerator = new ArtifactGenerator()
    const artifacts: any[] = []

    // Generate based on requested type
    if (artifactType === 'charts') {
      const chartArtifact = artifactGenerator.generateChartArtifact(
        queryAnalysis,
        retrievedData
      )
      if (chartArtifact) {
        artifacts.push({
          type: 'artifact',
          artifactType: 'chart',
          content: chartArtifact,
          metadata: {
            generated_at: new Date().toISOString(),
          }
        })
      }
    } else if (artifactType === 'data') {
      const tableArtifact = artifactGenerator.generateTableArtifact(
        queryAnalysis,
        retrievedData
      )
      if (tableArtifact) {
        artifacts.push({
          type: 'artifact',
          artifactType: 'table',
          content: tableArtifact,
          metadata: {
            generated_at: new Date().toISOString(),
          }
        })
      }
    }

    return NextResponse.json({ 
      artifacts,
      count: artifacts.length 
    })
  } catch (error) {
    console.error('Artifact generation error:', error)
    return NextResponse.json(
      { error: 'Failed to generate artifacts' },
      { status: 500 }
    )
  }
}
