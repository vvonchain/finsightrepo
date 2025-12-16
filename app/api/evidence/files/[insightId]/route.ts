import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { DataSourceRouter } from '@/lib/services/data-source-router'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ insightId: string }> }
) {
  try {
    const { insightId: insightIdStr } = await params
    const insightId = parseInt(insightIdStr)

    // Get insight filter criteria to determine correct evidence type
    const insightResult = await Database.query(
      `SELECT evidence_filter_criteria, evidence_data_json FROM ai_insights WHERE id = $1`,
      [insightId]
    )

    if (insightResult.rows.length === 0) {
      return NextResponse.json({ success: true, files: [] })
    }

    const filterCriteria = insightResult.rows[0].evidence_filter_criteria || {}
    const evidenceDataJson = insightResult.rows[0].evidence_data_json || []

    // Use DataSourceRouter to determine correct evidence type
    const router = new DataSourceRouter()
    const correctEvidenceType = await router.selectDataSource(filterCriteria)
    
    console.log(`[EvidenceAPI] Insight #${insightId} correct evidence type: ${correctEvidenceType}`)

    // Get all evidence files for this insight
    const result = await Database.query(
      `SELECT id, insight_id, evidence_type, file_path, record_count, total_spend, generated_at
       FROM insight_evidence_files
       WHERE insight_id = $1
       ORDER BY evidence_type ASC`,
      [insightId]
    )

    const files = result.rows

    // Check if the correct evidence file exists and has records
    const hasCorrectFile = files.some((f: any) => 
      f.evidence_type === correctEvidenceType && f.record_count > 0
    )

    // If no correct evidence file with records, check evidence_data_json as fallback
    if (!hasCorrectFile && Array.isArray(evidenceDataJson) && evidenceDataJson.length > 0) {
      const totalSpend = evidenceDataJson.reduce((sum: number, row: any) => 
        sum + (parseFloat(row.reporting_total || row.amount || 0)), 0
      )
      
      files.push({
        id: -1, // Virtual file ID to indicate fallback source
        insight_id: insightId,
        evidence_type: correctEvidenceType,
        file_path: 'inline:evidence_data_json',
        record_count: evidenceDataJson.length,
        total_spend: totalSpend,
        generated_at: new Date().toISOString()
      })
      
      console.log(`[EvidenceAPI] Added virtual ${correctEvidenceType} file for insight #${insightId} with ${evidenceDataJson.length} records from evidence_data_json`)
    }

    return NextResponse.json({
      success: true,
      files
    })
  } catch (error: any) {
    console.error('[EvidenceAPI] Error fetching evidence files:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch evidence files' },
      { status: 500 }
    )
  }
}
