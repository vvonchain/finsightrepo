import { NextRequest, NextResponse } from 'next/server'
import { setupQueryResultsCache } from '@/lib/mastra/tools/query-results-cache'

export async function GET(req: NextRequest) {
  try {
    await setupQueryResultsCache()
    
    return NextResponse.json({
      success: true,
      message: 'Query results cache table created successfully'
    })
  } catch (error) {
    console.error('Cache setup error:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
