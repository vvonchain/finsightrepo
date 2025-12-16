import { NextRequest, NextResponse } from 'next/server'
import { getStructuredSummary, generateStructuredSummary, saveStructuredSummary } from '@/lib/services/structured-summary-generator'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const insightId = parseInt(id)
    
    if (isNaN(insightId)) {
      return NextResponse.json({ error: 'Invalid insight ID' }, { status: 400 })
    }
    
    const summary = await getStructuredSummary(insightId)
    
    if (!summary) {
      return NextResponse.json({ error: 'Insight not found' }, { status: 404 })
    }
    
    return NextResponse.json({ success: true, summary })
  } catch (error: any) {
    console.error('[StructuredSummary API] Error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const insightId = parseInt(id)
    
    if (isNaN(insightId)) {
      return NextResponse.json({ error: 'Invalid insight ID' }, { status: 400 })
    }
    
    console.log(`[StructuredSummary API] Regenerating summary for insight #${insightId}`)
    
    const summary = await generateStructuredSummary(insightId)
    
    if (!summary) {
      return NextResponse.json({ error: 'Failed to generate summary' }, { status: 500 })
    }
    
    const saved = await saveStructuredSummary(insightId, summary)
    
    if (!saved) {
      return NextResponse.json({ error: 'Failed to save summary' }, { status: 500 })
    }
    
    console.log(`[StructuredSummary API] Successfully regenerated summary for insight #${insightId}`)
    
    return NextResponse.json({ success: true, summary })
  } catch (error: any) {
    console.error('[StructuredSummary API] Error regenerating:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
