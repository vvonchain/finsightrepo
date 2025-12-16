import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAuth } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Require authentication
    await requireAuth()
    
    // Query all insights with key metadata
    const result = await Database.query(
      `SELECT 
        id,
        title,
        insight_type,
        category,
        priority,
        confidence,
        savings_lower_bound,
        savings_upper_bound,
        hfm_entity,
        fiscal_years,
        governance_status,
        review_status,
        executive_summary,
        chat_summary,
        recommendations,
        filters,
        evidence_sql,
        evidence_table_names,
        created_at,
        updated_at
      FROM ai_insights 
      ORDER BY id ASC`
    )
    
    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'No insights found' }, { status: 404 })
    }
    
    // Generate CSV
    const headers = Object.keys(result.rows[0])
    const csvRows = [headers.join(',')]
    
    result.rows.forEach(row => {
      const values = headers.map(header => {
        const value = row[header]
        // Handle null/undefined
        if (value === null || value === undefined) return ''
        
        // Handle arrays and objects - stringify them
        if (typeof value === 'object') {
          const jsonString = JSON.stringify(value)
          return `"${jsonString.replace(/"/g, '""')}"`
        }
        
        // Escape commas and quotes in CSV
        const stringValue = String(value)
        if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
          return `"${stringValue.replace(/"/g, '""')}"`
        }
        return stringValue
      })
      csvRows.push(values.join(','))
    })
    
    const csv = csvRows.join('\n')
    
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="ai_insights_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
    
  } catch (error) {
    console.error('[Export Insights] Error:', error)
    return NextResponse.json(
      { error: 'Failed to export insights data' },
      { status: 500 }
    )
  }
}
