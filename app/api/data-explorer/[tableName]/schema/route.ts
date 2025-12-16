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
    const client = await Database.getClient()
    
    try {
      const schemaResult = await client.query(`
        SELECT 
          column_name,
          data_type,
          character_maximum_length,
          is_nullable,
          column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' 
          AND table_name = $1
        ORDER BY ordinal_position
      `, [tableName])
      
      const filteredSchema = schemaResult.rows.filter(
        col => !shouldHideColumn(col.column_name)
      )
      
      return NextResponse.json({ 
        schema: filteredSchema 
      })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error fetching schema:', error)
    return NextResponse.json(
      { error: 'Failed to fetch schema' },
      { status: 500 }
    )
  }
}
