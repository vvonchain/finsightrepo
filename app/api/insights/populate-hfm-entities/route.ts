import { NextResponse } from 'next/server'
import { HFMEntityExtractor } from '@/lib/services/hfm-entity-extractor'

export async function POST() {
  try {
    const result = await HFMEntityExtractor.populateAllInsights()
    
    return NextResponse.json({
      success: true,
      result
    })
  } catch (error: any) {
    console.error('[API] HFM entity population failed:', error)
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
