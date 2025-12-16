import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'

export const runtime = 'nodejs'
export const maxDuration = 10

export async function POST(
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

    const body = await request.json()
    const { assignedTo } = body

    if (!assignedTo || typeof assignedTo !== 'string') {
      return NextResponse.json(
        { error: 'assignedTo is required and must be a string' },
        { status: 400 }
      )
    }

    // Update insight assignment
    await Database.query(
      `UPDATE ai_insights 
       SET assigned_to = $1,
           assigned_status = 'in_progress'
       WHERE id = $2`,
      [assignedTo, insightId]
    )

    console.log(`[Assignment] Insight ${insightId} assigned to ${assignedTo}`)

    return NextResponse.json({ 
      success: true,
      insightId,
      assignedTo,
      assignedStatus: 'in_progress'
    })
  } catch (error: any) {
    console.error('[Assignment] Error assigning insight:', error)
    return NextResponse.json(
      { 
        error: 'Failed to assign insight',
        details: error.message 
      },
      { status: 500 }
    )
  }
}

export async function DELETE(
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

    // Unassign insight
    await Database.query(
      `UPDATE ai_insights 
       SET assigned_to = NULL,
           assigned_status = 'unassigned'
       WHERE id = $1`,
      [insightId]
    )

    console.log(`[Assignment] Insight ${insightId} unassigned`)

    return NextResponse.json({ 
      success: true,
      insightId,
      assignedTo: null,
      assignedStatus: 'unassigned'
    })
  } catch (error: any) {
    console.error('[Assignment] Error unassigning insight:', error)
    return NextResponse.json(
      { 
        error: 'Failed to unassign insight',
        details: error.message 
      },
      { status: 500 }
    )
  }
}
