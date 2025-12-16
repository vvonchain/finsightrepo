import { NextResponse } from 'next/server'
import { FactTableETL } from '@/lib/services/fact-table-etl'

export async function POST() {
  try {
    console.log('🔄 Starting Unified ETL via API...')
    
    const stats = await FactTableETL.populateUnifiedFactTable()
    
    return NextResponse.json({
      success: true,
      stats,
      message: 'Unified ETL completed successfully'
    })
  } catch (error) {
    console.error('ETL failed:', error)
    return NextResponse.json({
      success: false,
      error: String(error)
    }, { status: 500 })
  }
}
