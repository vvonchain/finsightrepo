import Database from '@/lib/database'
import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST() {
  try {
    await Database.setupBatchInsightsGeneration()
    
    return NextResponse.json({
      success: true,
      message: 'Batch insights generation tables created successfully'
    })
  } catch (error: any) {
    console.error('Setup error:', error)
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 })
  }
}
