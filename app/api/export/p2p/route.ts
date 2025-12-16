import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAuth } from '@/lib/dal'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    // Require authentication
    await requireAuth()
    
    const { searchParams } = new URL(request.url)
    const format = searchParams.get('format') || 'csv'
    const limit = parseInt(searchParams.get('limit') || '10000')
    
    // Query the P2P data with limit
    const result = await Database.query(
      `SELECT * FROM fact_p2p_unified ORDER BY transaction_date DESC LIMIT $1`,
      [limit]
    )
    
    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'No data found' }, { status: 404 })
    }
    
    // Generate CSV
    const headers = Object.keys(result.rows[0])
    const csvRows = [headers.join(',')]
    
    result.rows.forEach(row => {
      const values = headers.map(header => {
        const value = row[header]
        // Escape commas and quotes in CSV
        if (value === null || value === undefined) return ''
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
        'Content-Disposition': `attachment; filename="p2p_data_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    })
    
  } catch (error) {
    console.error('[Export P2P] Error:', error)
    return NextResponse.json(
      { error: 'Failed to export P2P data' },
      { status: 500 }
    )
  }
}
