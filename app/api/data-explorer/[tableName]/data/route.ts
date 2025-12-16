import { NextRequest, NextResponse } from 'next/server'
import Database from '@/lib/database'

const HIDDEN_COLUMNS = ['embeddings', 'embedding']

function shouldHideColumn(columnName: string): boolean {
  const lowerColumnName = columnName.toLowerCase()
  return HIDDEN_COLUMNS.some(hiddenCol => 
    lowerColumnName === hiddenCol || lowerColumnName.endsWith('_' + hiddenCol)
  )
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tableName: string }> }
) {
  try {
    const { tableName } = await params
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '1000')
    const offset = parseInt(searchParams.get('offset') || '0')
    const search = searchParams.get('search') || ''
    
    const client = await Database.getClient()
    
    try {
      const allColumnsResult = await client.query(`
        SELECT column_name 
        FROM information_schema.columns
        WHERE table_schema = 'public' 
          AND table_name = $1
        ORDER BY ordinal_position
      `, [tableName])
      
      const visibleColumns = allColumnsResult.rows
        .map(row => row.column_name)
        .filter(col => !shouldHideColumn(col))
      
      const columnsList = visibleColumns.map(col => `"${col}"`).join(', ')
      
      let query = `SELECT ${columnsList} FROM "${tableName}"`
      let countQuery = `SELECT COUNT(*) as total FROM "${tableName}"`
      const params: any[] = []
      
      // Add search filter if provided
      if (search) {
        // Get all text columns for this table
        const columnsResult = await client.query(`
          SELECT column_name 
          FROM information_schema.columns
          WHERE table_schema = 'public' 
            AND table_name = $1
            AND data_type IN ('character varying', 'text', 'varchar')
        `, [tableName])
        
        const searchableColumns = columnsResult.rows
          .map(row => row.column_name)
          .filter(col => !shouldHideColumn(col))
        
        if (searchableColumns.length > 0) {
          const searchConditions = searchableColumns
            .map((col, i) => `CAST("${col}" AS TEXT) ILIKE $${i + 1}`)
            .join(' OR ')
          
          query += ` WHERE ${searchConditions}`
          countQuery += ` WHERE ${searchConditions}`
          
          searchableColumns.forEach(() => {
            params.push(`%${search}%`)
          })
        }
      }
      
      query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
      params.push(limit, offset)
      
      const [dataResult, countResult] = await Promise.all([
        client.query(query, params),
        client.query(countQuery, params.slice(0, params.length - 2))
      ])
      
      return NextResponse.json({ 
        data: dataResult.rows,
        total: parseInt(countResult.rows[0].total),
        limit,
        offset
      })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error fetching data:', error)
    return NextResponse.json(
      { error: 'Failed to fetch data' },
      { status: 500 }
    )
  }
}
