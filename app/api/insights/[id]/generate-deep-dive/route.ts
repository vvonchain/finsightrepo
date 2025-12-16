import { NextRequest, NextResponse } from 'next/server'
import { ComprehensiveDeepDiveGenerator } from '@/lib/services/deep-dive-comprehensive-generator'
import { ValidationPivotExecutor } from '@/lib/services/validation-pivot-executor'
import { Database } from '@/lib/database'

export const runtime = 'nodejs'
export const maxDuration = 60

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

    // Check if deep dive already exists in database
    const existingResult = await Database.query(
      `SELECT deep_dive_json, deep_dive_generated_at, validation_pivots_json, annualized_baseline
       FROM ai_insights 
       WHERE id = $1`,
      [insightId]
    )

    if (existingResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const existingData = existingResult.rows[0]

    // If deep dive exists and was generated recently (within 24 hours), return cached version
    if (existingData.deep_dive_json && existingData.deep_dive_generated_at) {
      const generatedAt = new Date(existingData.deep_dive_generated_at)
      const now = new Date()
      const hoursSinceGeneration = (now.getTime() - generatedAt.getTime()) / (1000 * 60 * 60)

      if (hoursSinceGeneration < 24) {
        console.log(`[DeepDive] Returning cached deep dive for insight ${insightId} (generated ${hoursSinceGeneration.toFixed(1)}h ago)`)
        // Return both deep dive and validation pivots from cache
        return NextResponse.json({
          ...existingData.deep_dive_json,
          validationPivots: existingData.validation_pivots_json || []
        })
      }
    }

    console.log(`[DeepDive] Generating comprehensive deep dive for insight ${insightId}...`)

    // Generate deep dive and validation pivots in parallel
    const [deepDive, validationPivots] = await Promise.all([
      ComprehensiveDeepDiveGenerator.generateDeepDive(insightId),
      ValidationPivotExecutor.executeValidationPivots(insightId).catch(err => {
        console.warn(`[DeepDive] Could not generate validation pivots for insight ${insightId}:`, err.message)
        return [] // Return empty array if pivots fail
      })
    ])

    // Store results in database
    await Database.query(
      `UPDATE ai_insights 
       SET deep_dive_json = $1,
           deep_dive_generated_at = NOW(),
           validation_pivots_json = $2
       WHERE id = $3`,
      [JSON.stringify(deepDive), JSON.stringify(validationPivots), insightId]
    )

    console.log(`[DeepDive] Successfully generated and stored deep dive for insight ${insightId}`)

    // Return both deep dive and validation pivots
    return NextResponse.json({
      ...deepDive,
      validationPivots
    })
  } catch (error: any) {
    console.error('[DeepDive] Error generating comprehensive deep dive:', error)
    return NextResponse.json(
      { 
        error: 'Failed to generate comprehensive deep dive',
        details: error.message 
      },
      { status: 500 }
    )
  }
}
