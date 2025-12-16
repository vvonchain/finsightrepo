import { NextRequest, NextResponse } from 'next/server'
import { ValidationPivotExecutor } from '@/lib/services/validation-pivot-executor'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: idStr } = await params
    const insightId = parseInt(idStr)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    console.log(`[ValidationPivots] Executing validation pivots for insight ${insightId}...`)

    try {
      const pivots = await ValidationPivotExecutor.executeValidationPivots(insightId)
      console.log(`[ValidationPivots] Successfully generated ${pivots.length} pivots for insight ${insightId}`)
      return NextResponse.json({ pivots })
    } catch (executorError: any) {
      // Validation pivots are optional - if they fail, return empty array with warning
      console.warn(`[ValidationPivots] Could not generate validation pivots for insight ${insightId}:`, executorError.message)
      console.warn('[ValidationPivots] Returning empty pivots array to allow graceful degradation')
      
      return NextResponse.json({ 
        pivots: [],
        warning: 'Validation pivots unavailable',
        reason: executorError.message
      })
    }
  } catch (error: any) {
    console.error('[ValidationPivots] Unexpected error:', error)
    return NextResponse.json(
      { 
        error: 'Failed to process validation pivots request',
        details: error.message 
      },
      { status: 500 }
    )
  }
}
