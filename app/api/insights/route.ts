import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from '@/lib/dal'
import { Database } from "@/lib/database"
import { BaselineCalculator } from "@/lib/services/baseline-calculator"

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Convert numeric confidence (0-1) to ConfidenceLevel enum
function normalizeConfidence(confidence: any): 'low' | 'medium' | 'high' {
  // If already a valid enum string, return it unchanged
  if (confidence === 'high' || confidence === 'medium' || confidence === 'low') {
    return confidence
  }
  
  // Convert numeric values (0-1 scale) to enum
  const numConfidence = typeof confidence === 'string' ? parseFloat(confidence) : confidence
  if (numConfidence >= 0.75) return 'high'
  if (numConfidence >= 0.5) return 'medium'
  return 'low'
}

// Transform database row to match frontend Insight type
function transformInsight(row: any) {
  return {
    ...row,
    confidence: normalizeConfidence(row.confidence),
    // Ensure priority has a default value
    priority: row.priority || 'medium',
    // Map database governance fields to frontend format
    hfm_entity: row.hfm_entity || 'Not Specified',
    assigned_to: row.assigned_to || null,
    review_status: row.review_status || 'draft',
    governance_status: row.governance_status || 'draft',
    // Parse JSON fields if needed
    source_data: typeof row.source_data === 'string' ? JSON.parse(row.source_data) : row.source_data,
    evidence_data_json: typeof row.evidence_data_json === 'string' ? JSON.parse(row.evidence_data_json) : row.evidence_data_json
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth()
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")
    const status = searchParams.get("status")
    
    if (id) {
      const result = await Database.query(
        'SELECT * FROM ai_insights WHERE id = $1',
        [parseInt(id)]
      )
      
      if (result.rows.length === 0) {
        return NextResponse.json(
          { error: 'Insight not found' },
          { status: 404 }
        )
      }
      
      const insight = result.rows[0]
      
      // Generate baseline traceability report using BaselineCalculator
      let baselineTraceability = null
      try {
        // Extract insight context for validation matching
        const insightContext = {
          commodity: insight.commodity || null,
          supplier: insight.supplier || null,
          entity: insight.hfm_entity || null,
          costGroup: insight.hfm_cost_group || null,
          account: insight.fim_account || null
        }
        
        // Generate traceability report
        baselineTraceability = await BaselineCalculator.generateTraceabilityReport(
          insight.evidence_data_json,
          insightContext
        )
      } catch (error) {
        console.error('Error generating baseline traceability:', error)
        // Continue without traceability report if it fails
      }
      
      return NextResponse.json({
        ...transformInsight(insight),
        baseline_traceability: baselineTraceability
      })
    }
    
    let query = 'SELECT * FROM ai_insights WHERE archived_at IS NULL'
    const params: any[] = []
    
    if (status) {
      // Support filtering by review_status (e.g., 'Rejected', 'Approved', 'Pending')
      query += ' AND review_status = $1'
      params.push(status)
    }
    
    query += ' ORDER BY id ASC'
    
    const result = await Database.query(query, params.length > 0 ? params : undefined)
    
    return NextResponse.json(result.rows.map(transformInsight))
  } catch (error: any) {
    console.error('Error fetching insights:', error)
    if (error.message === 'Unauthorized') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    return NextResponse.json(
      { error: 'Failed to fetch insights', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
