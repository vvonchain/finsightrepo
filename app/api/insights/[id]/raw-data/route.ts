import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"

export const dynamic = 'force-dynamic'

/**
 * Embedding and technical columns to filter from raw data
 */
const EMBEDDING_COLUMNS = [
  'supplier_embedding',
  'supplier_embedding_768',
  'commodity_embedding',
  'commodity_embedding_768',
  'combined_text_embedding',
  'combined_text_embedding_768',
  'search_text',
  'supplier_e',
  'commodit',
  'combined_search_text',
  'combined_text_embe',
  'embedding',
  'vector',
  'search_vector',
  'tsv',
  'tsvector'
]

/**
 * Filter out embedding and technical columns from data
 */
function filterEmbeddingColumns(data: any[]): any[] {
  if (!data || data.length === 0) return data
  
  return data.map(row => {
    const cleaned: any = {}
    Object.keys(row).forEach(key => {
      const isEmbeddingColumn = EMBEDDING_COLUMNS.some(
        embCol => key.toLowerCase().includes(embCol.toLowerCase())
      )
      
      if (!isEmbeddingColumn) {
        cleaned[key] = row[key]
      }
    })
    return cleaned
  })
}

/**
 * Fetch actual raw transaction records from baanspending for an insight
 * Executes the insight's evidence_sql to return real data with all columns
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    // Fetch insight to get the SQL query
    const insightResult = await Database.query(
      'SELECT id, title, evidence_sql, category FROM ai_insights WHERE id = $1',
      [parseInt(params.id)]
    )

    if (insightResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insight = insightResult.rows[0]
    const sql = insight.evidence_sql

    if (!sql) {
      return NextResponse.json(
        { error: 'No SQL query available for this insight' },
        { status: 400 }
      )
    }

    // Execute the SQL query to get actual raw records
    // Add LIMIT and OFFSET for pagination
    let executionSQL = sql.trim()
    
    // Remove existing LIMIT clause if present
    executionSQL = executionSQL.replace(/LIMIT\s+\d+/i, '')
    
    // Add pagination
    executionSQL += ` LIMIT ${limit} OFFSET ${offset}`

    // Get total count (execute original query wrapped in COUNT)
    const countSQL = `SELECT COUNT(*) as total FROM (${sql.replace(/LIMIT\s+\d+/i, '')}) as subquery`
    const countResult = await Database.query(countSQL)
    const totalRecords = parseInt(countResult.rows[0]?.total || '0')

    // Execute main query with pagination
    const dataResult = await Database.query(executionSQL)

    // Filter out embedding columns (client-side backup)
    const cleanedData = filterEmbeddingColumns(dataResult.rows)

    // Get column information (after filtering)
    const columns = dataResult.fields
      ?.filter(field => {
        // Filter out embedding columns from column metadata
        const isEmbeddingColumn = EMBEDDING_COLUMNS.some(
          embCol => field.name.toLowerCase().includes(embCol.toLowerCase())
        )
        return !isEmbeddingColumn
      })
      .map(field => ({
        name: field.name,
        type: field.dataTypeID
      })) || []

    return NextResponse.json({
      success: true,
      insight: {
        id: insight.id,
        title: insight.title,
        category: insight.category
      },
      data: cleanedData,
      columns: columns,
      pagination: {
        limit,
        offset,
        totalRecords,
        totalPages: Math.ceil(totalRecords / limit),
        currentPage: Math.floor(offset / limit) + 1
      },
      sql: executionSQL
    })

  } catch (error) {
    console.error('Error fetching raw data:', error)
    return NextResponse.json(
      { 
        error: 'Failed to fetch raw data', 
        details: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
