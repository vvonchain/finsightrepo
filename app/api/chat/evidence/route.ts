import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireApiUser } from '@/lib/auth'

const ALLOWED_TABLES = [
  'baanspending',
  'coupaspending', 
  'baan_coupa_matched',
  'ai_insights',
  'commodity_spend_summary',
  'supplier_spend_summary',
  'hfm_entity_spend_summary'
]

interface EvidenceQuery {
  table: string
  columns?: string[]
  filters?: Record<string, any>
  search?: string
  page?: number
  pageSize?: number
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireApiUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const body: EvidenceQuery = await request.json()
    const { 
      table, 
      columns,
      filters = {},
      search,
      page = 1, 
      pageSize = 50,
      sortBy,
      sortOrder = 'desc'
    } = body

    if (!table || !ALLOWED_TABLES.includes(table)) {
      return NextResponse.json(
        { error: `Invalid table. Allowed: ${ALLOWED_TABLES.join(', ')}` },
        { status: 400 }
      )
    }

    const client = await Database.getClient()
    
    try {
      const tableColumns = await client.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position
      `, [table])
      
      const allColumnNames = tableColumns.rows.map(r => r.column_name)
      
      const excludeColumns = ['embedding', 'search_text', 'created_at', 'updated_at']
      const availableColumns = allColumnNames.filter(c => 
        !excludeColumns.some(ex => c.toLowerCase().includes(ex.toLowerCase()))
      )
      
      const selectColumns = columns?.length 
        ? columns.filter(c => availableColumns.includes(c))
        : availableColumns.slice(0, 15)

      const whereConditions: string[] = []
      const params: any[] = []
      let paramIndex = 1

      for (const [key, value] of Object.entries(filters)) {
        if (value !== undefined && value !== null && value !== '' && availableColumns.includes(key)) {
          if (Array.isArray(value) && value.length > 0) {
            whereConditions.push(`"${key}" = ANY($${paramIndex})`)
            params.push(value)
          } else if (typeof value === 'string') {
            whereConditions.push(`"${key}" ILIKE $${paramIndex}`)
            params.push(`%${value}%`)
          } else {
            whereConditions.push(`"${key}" = $${paramIndex}`)
            params.push(value)
          }
          paramIndex++
        }
      }

      if (search && search.trim()) {
        const searchableColumns = availableColumns.filter(c => 
          ['supplier', 'commodity', 'description', 'hfm_entity', 'hfm_cost_group', 
           'fim_account', 'reference', 'invoice_number', 'account', 'title', 'category']
          .some(s => c.toLowerCase().includes(s))
        )
        
        if (searchableColumns.length > 0) {
          const searchConditions = searchableColumns.map((col, i) => {
            params.push(`%${search}%`)
            return `"${col}"::text ILIKE $${paramIndex + i}`
          })
          whereConditions.push(`(${searchConditions.join(' OR ')})`)
          paramIndex += searchableColumns.length
        }
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}` 
        : ''

      const orderColumn = sortBy && availableColumns.includes(sortBy) ? sortBy : availableColumns[0]
      const orderDirection = sortOrder === 'asc' ? 'ASC' : 'DESC'
      const orderClause = `ORDER BY "${orderColumn}" ${orderDirection} NULLS LAST`

      const offset = (page - 1) * pageSize

      const countQuery = `SELECT COUNT(*) as total FROM "${table}" ${whereClause}`
      const countResult = await client.query(countQuery, params)
      const totalCount = parseInt(countResult.rows[0].total)

      const selectClause = selectColumns.map(c => `"${c}"`).join(', ')
      const dataQuery = `
        SELECT ${selectClause}
        FROM "${table}"
        ${whereClause}
        ${orderClause}
        LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
      `
      
      const dataResult = await client.query(dataQuery, [...params, pageSize, offset])

      return NextResponse.json({
        data: dataResult.rows,
        pagination: {
          page,
          pageSize,
          totalCount,
          totalPages: Math.ceil(totalCount / pageSize),
          hasNextPage: page * pageSize < totalCount,
          hasPrevPage: page > 1
        },
        meta: {
          table,
          columns: selectColumns,
          availableColumns,
          appliedFilters: filters,
          search
        }
      })

    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Chat evidence API error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch evidence data' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  const user = await requireApiUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  
  const searchParams = request.nextUrl.searchParams
  const table = searchParams.get('table')
  
  if (!table || !ALLOWED_TABLES.includes(table)) {
    return NextResponse.json({
      tables: ALLOWED_TABLES,
      message: 'Provide a valid table parameter'
    })
  }

  try {
    const client = await Database.getClient()
    
    try {
      const columnsResult = await client.query(`
        SELECT column_name, data_type
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
        ORDER BY ordinal_position
      `, [table])

      const countResult = await client.query(`SELECT COUNT(*) as total FROM "${table}"`)

      return NextResponse.json({
        table,
        columns: columnsResult.rows,
        totalRows: parseInt(countResult.rows[0].total)
      })

    } finally {
      client.release()
    }

  } catch (error) {
    console.error('Chat evidence metadata error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch table metadata' },
      { status: 500 }
    )
  }
}
