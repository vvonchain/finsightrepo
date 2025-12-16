import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { DataAggregationUtils } from '@/lib/utils/data-aggregation-utils'

function escapeCSVValue(value: any): string {
  if (value === null || value === undefined) {
    return ''
  }
  
  const stringValue = String(value)
  
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`
  }
  
  return stringValue
}

function convertToCSV(data: any[]): string {
  if (!data || data.length === 0) {
    return ''
  }
  
  const headers = Object.keys(data[0])
  const csvHeaders = headers.map(escapeCSVValue).join(',')
  
  const csvRows = data.map(row => {
    return headers.map(header => escapeCSVValue(row[header])).join(',')
  })
  
  return [csvHeaders, ...csvRows].join('\n')
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const insightId = parseInt(id)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }
    
    const result = await Database.query(
      'SELECT id, title, evidence_data_json FROM ai_insights WHERE id = $1',
      [insightId]
    )
    
    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }
    
    const insight = result.rows[0]
    
    if (!insight.evidence_data_json) {
      return NextResponse.json(
        { error: 'No evidence data available for this insight' },
        { status: 404 }
      )
    }
    
    let evidenceData: any[]
    try {
      evidenceData = typeof insight.evidence_data_json === 'string'
        ? JSON.parse(insight.evidence_data_json)
        : insight.evidence_data_json
    } catch (e) {
      return NextResponse.json(
        { error: 'Invalid evidence data format' },
        { status: 500 }
      )
    }
    
    if (!Array.isArray(evidenceData) || evidenceData.length === 0) {
      return NextResponse.json(
        { error: 'Evidence data is empty' },
        { status: 404 }
      )
    }
    
    // BUG-015 FIX: Generate summary header with aggregated counts using shared utilities
    // This ensures CSV shows the same unique counts as PDF and UI
    const aggregatedRows = DataAggregationUtils.filterSummaryRows(evidenceData)
    const uniqueSupplierCount = DataAggregationUtils.countUniqueSuppliers(evidenceData)
    const uniqueCommodityCount = DataAggregationUtils.countUniqueCommodities(evidenceData)
    const uniqueHfmEntityCount = DataAggregationUtils.countUniqueHfmEntities(evidenceData)
    
    // Create CSV with summary header
    const summaryHeader = [
      '# Evidence Data Summary',
      `# Insight ID: ${insightId}`,
      `# Generated: ${new Date().toISOString()}`,
      `# Total Rows: ${evidenceData.length.toLocaleString()} (includes summary metrics + aggregated data)`,
      `# Aggregated Data Rows: ${aggregatedRows.length.toLocaleString()}`,
      `# Unique Suppliers: ${uniqueSupplierCount.toLocaleString()} (counted from aggregated evidence data)`,
      `# Unique Commodities: ${uniqueCommodityCount.toLocaleString()}`,
      `# Unique HFM Entities: ${uniqueHfmEntityCount.toLocaleString()}`,
      '# Note: Unique counts match the PDF Evidence Summary and UI displays',
      '# Note: Uses DataAggregationUtils for consistent counting across all exports',
      '',
      ''
    ].join('\n')
    
    const csv = summaryHeader + convertToCSV(evidenceData)
    
    const filename = `insight-${insightId}-evidence-data.csv`
    
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-cache',
      },
    })
    
  } catch (error) {
    console.error('CSV download error:', error)
    return NextResponse.json(
      { error: 'Failed to generate CSV' },
      { status: 500 }
    )
  }
}
