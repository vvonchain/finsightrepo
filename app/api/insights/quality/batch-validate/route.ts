/**
 * Batch Quality Validation API
 * 
 * POST /api/insights/quality/batch-validate
 * - Validates all insights and updates quality scores
 * - Used for quality audits and regression checks
 */

import { NextRequest, NextResponse } from 'next/server'
import { InsightQualityService } from '@/lib/services/insight-quality-service'

export const runtime = 'nodejs'
export const maxDuration = 300 // 5 minutes for batch processing

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { updateDatabase = true } = body

    console.log('Starting batch quality validation...')
    console.log(`Update database: ${updateDatabase}`)

    const result = await InsightQualityService.batchValidateAll(updateDatabase)

    console.log(`Batch validation complete: ${result.validated}/${result.total} insights validated`)

    return NextResponse.json({
      success: true,
      result: {
        total: result.total,
        validated: result.validated,
        errors: result.errors,
        successRate: ((result.validated / result.total) * 100).toFixed(1) + '%'
      }
    })

  } catch (error) {
    console.error('Error in batch validation:', error)
    return NextResponse.json(
      { 
        error: 'Batch validation failed', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
