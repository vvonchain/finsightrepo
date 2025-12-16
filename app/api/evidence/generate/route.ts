import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { EvidenceGenerator } from '@/lib/services/evidence-generator'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { insightId, generateAll } = body

    const generator = new EvidenceGenerator()

    if (generateAll) {
      // Generate evidence for all insights
      const results = await generator.generateEvidenceForAllInsights()

      return NextResponse.json({
        success: true,
        message: `Generated evidence for ${results.length} insights`,
        results: results.map(r => ({
          insightId: r.insightId,
          filesCount: r.files.length,
          totalRecords: r.totalRecords
        }))
      })
    } else if (insightId) {
      // Generate evidence for a single insight
      const result = await generator.generateEvidenceForInsight(parseInt(insightId))

      return NextResponse.json({
        success: true,
        message: `Generated ${result.files.length} evidence files for insight #${insightId}`,
        result: {
          insightId: result.insightId,
          files: result.files,
          totalRecords: result.totalRecords,
          totalSources: result.totalSources
        }
      })
    } else {
      return NextResponse.json(
        { error: 'Either insightId or generateAll must be provided' },
        { status: 400 }
      )
    }
  } catch (error: any) {
    console.error('[EvidenceAPI] Error generating evidence:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate evidence' },
      { status: 500 }
    )
  }
}
