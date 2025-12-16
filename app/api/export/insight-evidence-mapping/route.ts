import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAuth } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Require authentication
    await requireAuth()
    
    // Query insights with evidence mapping
    const result = await Database.query(
      `SELECT 
        id,
        title,
        evidence_table_names,
        evidence_sql,
        fiscal_years,
        filters
      FROM ai_insights 
      ORDER BY id ASC`
    )
    
    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'No insights found' }, { status: 404 })
    }
    
    // Generate CSV with expanded mapping
    const csvRows = ['insight_id,title,evidence_table_name,fiscal_years,filters,evidence_sql']
    
    result.rows.forEach(row => {
      const evidenceTables = row.evidence_table_names || []
      const tableNames = Array.isArray(evidenceTables) ? evidenceTables : [evidenceTables]
      
      // Create one row per evidence table
      if (tableNames.length > 0) {
        tableNames.forEach(tableName => {
          const values = [
            row.id,
            `"${(row.title || '').replace(/"/g, '""')}"`,
            tableName || '',
            Array.isArray(row.fiscal_years) ? row.fiscal_years.join(';') : row.fiscal_years || '',
            row.filters ? `"${JSON.stringify(row.filters).replace(/"/g, '""')}"` : '',
            row.evidence_sql ? `"${row.evidence_sql.replace(/"/g, '""')}"` : ''
          ]
          csvRows.push(values.join(','))
        })
      } else {
        // No evidence tables - create single row
        const values = [
          row.id,
          `"${(row.title || '').replace(/"/g, '""')}"`,
          '',
          Array.isArray(row.fiscal_years) ? row.fiscal_years.join(';') : row.fiscal_years || '',
          row.filters ? `"${JSON.stringify(row.filters).replace(/"/g, '""')}"` : '',
          row.evidence_sql ? `"${row.evidence_sql.replace(/"/g, '""')}"` : ''
        ]
        csvRows.push(values.join(','))
      }
    })
    
    const csv = csvRows.join('\n')
    
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="insight_evidence_mapping_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
    
  } catch (error) {
    console.error('[Export Insight-Evidence Mapping] Error:', error)
    return NextResponse.json(
      { error: 'Failed to export insight-evidence mapping' },
      { status: 500 }
    )
  }
}
