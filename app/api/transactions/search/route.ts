import { NextRequest, NextResponse } from 'next/server'
import { Pool } from 'pg'
import { z } from 'zod'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
})

const ALLOWED_TABLES = ['baanspending', 'coupaspending', 'baan_coupa_matched', 'coupa_directspend'] as const
type AllowedTable = typeof ALLOWED_TABLES[number]

const TABLE_COLUMNS: Record<AllowedTable, { 
  columns: string[], 
  searchable: string[], 
  sortable: string[],
  filterable: string[]
}> = {
  coupa_directspend: {
    columns: [
      'id', 'po_number', 'order_date', 'requested_by', 'account', 'supplier',
      'order_status', 'order_transmission_status', 'qty', 'item', 'price', 'line_total', 'uom'
    ],
    searchable: ['po_number', 'requested_by', 'account', 'supplier', 'item'],
    sortable: ['id', 'po_number', 'order_date', 'requested_by', 'supplier', 'line_total', 'price', 'qty'],
    filterable: ['requested_by', 'account', 'supplier', 'order_status', 'order_transmission_status', 'uom']
  },
  baanspending: {
    columns: [
      'id', 'invoice_number', 'invoice_created_date', 'fiscal_year_number', 'year', 'month', 
      'quarter', 'quarter_year', 'commodity', 'description', 'supplier', 
      'reporting_total', 'po_ship_to_city', 'location', 'chart_of_accounts', 
      'accounting_currency', 'spend_classification'
    ],
    searchable: ['invoice_number', 'commodity', 'supplier', 'description', 'po_ship_to_city'],
    sortable: ['id', 'invoice_number', 'invoice_created_date', 'fiscal_year_number', 'commodity', 'supplier', 'reporting_total', 'location', 'year'],
    filterable: ['commodity', 'supplier', 'fiscal_year_number', 'location', 'spend_classification', 'quarter', 'year']
  },
  coupaspending: {
    columns: [
      'id', 'reference', 'fiscal_year_number', 'fiscal_quarter_number', 'fiscal_year_month',
      'fiscal_day', 'finalization_date', 'hfm_entity', 'hfm_cost_group', 
      'fim_account', 'account_code', 'account', 'cost_center_code', 'cost_center', 
      'amount', 'transaction_type_code', 'location', 'spend_classification'
    ],
    searchable: ['reference', 'hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center', 'account'],
    sortable: ['id', 'reference', 'fiscal_year_number', 'hfm_entity', 'hfm_cost_group', 'amount', 'finalization_date'],
    filterable: ['hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center', 'fiscal_year_number', 'fiscal_quarter_number', 'spend_classification']
  },
  baan_coupa_matched: {
    columns: [
      'id', 'baan_invoice_number', 'baan_year', 'baan_month', 'baan_quarter',
      'baan_commodity', 'baan_description', 'baan_supplier', 'baan_reporting_total',
      'baan_po_ship_to_city', 'is_matched', 'coupa_fiscal_year_number', 
      'coupa_fiscal_quarter_number', 'coupa_hfm_entity', 'coupa_hfm_cost_group',
      'coupa_fim_account', 'coupa_cost_center', 'coupa_reference', 'coupa_amount'
    ],
    searchable: ['baan_invoice_number', 'baan_commodity', 'baan_supplier', 'coupa_reference', 'coupa_hfm_entity'],
    sortable: ['id', 'baan_invoice_number', 'baan_supplier', 'baan_reporting_total', 'coupa_hfm_entity', 'coupa_amount'],
    filterable: ['baan_commodity', 'baan_supplier', 'coupa_hfm_entity', 'coupa_hfm_cost_group', 'coupa_fiscal_year_number', 'is_matched']
  }
}

const searchRequestSchema = z.object({
  table: z.enum(ALLOWED_TABLES),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(10).max(100).default(25),
  sortColumn: z.string().optional(),
  sortDirection: z.enum(['asc', 'desc']).optional().default('desc'),
  globalSearch: z.string().optional(),
  searchMode: z.enum(['all', 'supplier', 'commodity']).optional().default('all'),
  years: z.array(z.number()).optional(),
  filters: z.record(z.union([z.string(), z.array(z.string())])).optional()
})

export async function POST(request: NextRequest) {
  const client = await pool.connect()
  
  try {
    const body = await request.json()
    const parsed = searchRequestSchema.safeParse(body)
    
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request parameters', details: parsed.error.issues },
        { status: 400 }
      )
    }
    
    const { table, page, pageSize, sortColumn, sortDirection, globalSearch, searchMode, years, filters } = parsed.data
    const tableConfig = TABLE_COLUMNS[table]
    
    const whereConditions: string[] = []
    const params: any[] = []
    let paramIndex = 1
    
    if (globalSearch && globalSearch.trim()) {
      let searchColumns: string[]
      
      if (searchMode === 'supplier' && table === 'baanspending') {
        searchColumns = ['supplier']
      } else if (searchMode === 'commodity' && table === 'baanspending') {
        searchColumns = ['commodity']
      } else {
        searchColumns = tableConfig.searchable
      }
      
      const searchConditions = searchColumns.map(col => {
        params.push(`%${globalSearch.trim()}%`)
        return `CAST(${col} AS TEXT) ILIKE $${paramIndex++}`
      })
      whereConditions.push(`(${searchConditions.join(' OR ')})`)
    }
    
    if (years && years.length > 0 && table === 'baanspending') {
      const yearPlaceholders = years.map(() => `$${paramIndex++}`)
      params.push(...years)
      whereConditions.push(`year IN (${yearPlaceholders.join(', ')})`)
    }
    
    if (filters && Object.keys(filters).length > 0) {
      for (const [column, value] of Object.entries(filters)) {
        if (!tableConfig.filterable.includes(column)) continue
        if (!value || (Array.isArray(value) && value.length === 0)) continue
        
        if (Array.isArray(value)) {
          const placeholders = value.map(() => `$${paramIndex++}`)
          params.push(...value)
          whereConditions.push(`${column} IN (${placeholders.join(', ')})`)
        } else {
          params.push(value)
          whereConditions.push(`${column} = $${paramIndex++}`)
        }
      }
    }
    
    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}` 
      : ''
    
    let orderByClause = 'ORDER BY id DESC'
    if (sortColumn && tableConfig.sortable.includes(sortColumn)) {
      const direction = sortDirection === 'asc' ? 'ASC' : 'DESC'
      orderByClause = `ORDER BY ${sortColumn} ${direction} NULLS LAST`
    }
    
    const offset = (page - 1) * pageSize
    const columnsStr = tableConfig.columns.join(', ')
    
    const countQuery = `SELECT COUNT(*) as total FROM ${table} ${whereClause}`
    const countResult = await client.query(countQuery, params)
    const totalCount = parseInt(countResult.rows[0].total, 10)
    
    const dataQuery = `
      SELECT ${columnsStr} 
      FROM ${table} 
      ${whereClause} 
      ${orderByClause} 
      LIMIT ${pageSize} OFFSET ${offset}
    `
    const dataResult = await client.query(dataQuery, params)
    
    const totalPages = Math.ceil(totalCount / pageSize)
    
    return NextResponse.json({
      data: dataResult.rows,
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
      },
      meta: {
        table,
        columns: tableConfig.columns,
        searchableColumns: tableConfig.searchable,
        filterableColumns: tableConfig.filterable,
        sortableColumns: tableConfig.sortable
      }
    })
    
  } catch (error) {
    console.error('Transaction search error:', error)
    return NextResponse.json(
      { error: 'Failed to search transactions', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  } finally {
    client.release()
  }
}

export async function GET(request: NextRequest) {
  const client = await pool.connect()
  
  try {
    const { searchParams } = new URL(request.url)
    const table = searchParams.get('table') as AllowedTable
    
    if (!table || !ALLOWED_TABLES.includes(table)) {
      return NextResponse.json({
        tables: ALLOWED_TABLES,
        schemas: TABLE_COLUMNS
      })
    }
    
    const tableConfig = TABLE_COLUMNS[table]
    
    const facets: Record<string, { value: string; count: number }[]> = {}
    
    for (const column of tableConfig.filterable.slice(0, 6)) {
      const facetQuery = `
        SELECT ${column} as value, COUNT(*) as count 
        FROM ${table} 
        WHERE ${column} IS NOT NULL AND ${column} != ''
        GROUP BY ${column} 
        ORDER BY count DESC 
        LIMIT 50
      `
      const result = await client.query(facetQuery)
      facets[column] = result.rows.map(r => ({
        value: String(r.value),
        count: parseInt(r.count, 10)
      }))
    }
    
    return NextResponse.json({
      table,
      columns: tableConfig.columns,
      searchableColumns: tableConfig.searchable,
      filterableColumns: tableConfig.filterable,
      sortableColumns: tableConfig.sortable,
      facets
    })
    
  } catch (error) {
    console.error('Transaction metadata error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch metadata', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  } finally {
    client.release()
  }
}
