import { NextRequest, NextResponse } from 'next/server'
// TODO: Consolidation - StagedEvidenceGenerator service removed

/**
 * API endpoint to generate staged evidence files
 * GET /api/evidence/generate-staged - Generate for all insights
 * GET /api/evidence/generate-staged?insightId=6 - Generate for specific insight
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const insightIdParam = searchParams.get('insightId')
    
    // TODO: Consolidation - service removed
    // const generator = new StagedEvidenceGenerator()
    
    if (insightIdParam) {
      return NextResponse.json(
        { 
          success: false, 
          error: 'StagedEvidenceGenerator service removed during consolidation'
        },
        { status: 501 }
      )
      /*
      // Generate for specific insight
      const insightId = parseInt(insightIdParam, 10)
      
      if (isNaN(insightId)) {
        return NextResponse.json(
          { success: false, error: 'Invalid insight ID' },
          { status: 400 }
        )
      }
      
      console.log(`[API] Generating staged evidence for insight #${insightId}...`)
      
      const result = await generator.generateEvidenceForInsight(insightId)
      
      return NextResponse.json({
        success: true,
        message: `Generated evidence for insight #${insightId}`,
        result: {
          insightId: result.insightId,
          insightTitle: result.insightTitle,
          outputDir: result.outputDir,
          evidenceFile: result.evidenceFile,
          pivotFiles: result.pivotFiles,
          validation: result.validationReport
        }
      })
      */
    } else {
      return NextResponse.json(
        { 
          success: false, 
          error: 'StagedEvidenceGenerator service removed during consolidation'
        },
        { status: 501 }
      )
      /*
      // Generate for all insights
      console.log('[API] Starting staged evidence generation for all insights...')
      
      const results = await generator.generateAllEvidence()
      
      const validCount = results.filter(r => r.validationReport.isValid).length
      const invalidCount = results.length - validCount
      
      return NextResponse.json({
        success: true,
        message: `Generated evidence for ${results.length} insights`,
        summary: {
          total: results.length,
          valid: validCount,
          invalid: invalidCount
        },
        results: results.map(r => ({
          insightId: r.insightId,
          insightTitle: r.insightTitle,
          outputDir: r.outputDir,
          evidenceFile: r.evidenceFile,
          pivotCount: r.pivotFiles.length,
          validation: r.validationReport
        }))
      })
      */
    }
  } catch (error) {
    console.error('[API] Error generating staged evidence:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to generate staged evidence',
        details: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    )
  }
}
