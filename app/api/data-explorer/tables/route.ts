import { NextResponse } from 'next/server'
import Database from '@/lib/database'

export async function GET() {
  try {
    const client = await Database.getClient()
    
    try {
      // Get all tables with their column information
      const tablesResult = await client.query(`
        SELECT 
          t.table_name,
          COUNT(c.column_name) as column_count
        FROM information_schema.tables t
        LEFT JOIN information_schema.columns c 
          ON t.table_name = c.table_name 
          AND c.table_schema = 'public'
        WHERE t.table_schema = 'public' 
          AND t.table_type = 'BASE TABLE'
        GROUP BY t.table_name
        ORDER BY t.table_name
      `)
      
      // Get row counts for each table and filter to show only core tables
      const tables = await Promise.all(
        tablesResult.rows
          .filter(table => isCoreTable(table.table_name))
          .map(async (table) => {
            try {
              const countResult = await client.query(
                `SELECT COUNT(*) as row_count FROM "${table.table_name}"`
              )
              return {
                name: table.table_name,
                column_count: parseInt(table.column_count),
                row_count: parseInt(countResult.rows[0].row_count),
                type: classifyTable(table.table_name)
              }
            } catch (error) {
              return {
                name: table.table_name,
                column_count: parseInt(table.column_count),
                row_count: 0,
                type: classifyTable(table.table_name)
              }
            }
          })
      )
      
      return NextResponse.json({ 
        tables: tables.sort((a, b) => a.name.localeCompare(b.name))
      })
    } finally {
      client.release()
    }
  } catch (error) {
    console.error('Error fetching tables:', error)
    return NextResponse.json(
      { error: 'Failed to fetch tables' },
      { status: 500 }
    )
  }
}

// Core tables to display in the data catalog
const CORE_TRANSACTION_TABLES = [
  'baanspending',
  'coupaspending'
]

const CORE_COMBINED_TABLES = [
  'procurement_to_pay'
]

const CORE_ANALYTICS_TABLES = [
  'supplier_performance_metrics',
  'cost_center_efficiency_metrics',
  'temporal_spend_trends',
  'ai_insights'
]

function isCoreTable(tableName: string): boolean {
  return CORE_TRANSACTION_TABLES.includes(tableName) || 
         CORE_COMBINED_TABLES.includes(tableName) ||
         CORE_ANALYTICS_TABLES.includes(tableName)
}

function classifyTable(tableName: string): 'transaction' | 'analytics' | 'metadata' | 'combined' {
  if (CORE_TRANSACTION_TABLES.includes(tableName)) return 'transaction'
  if (CORE_COMBINED_TABLES.includes(tableName)) return 'combined'
  if (CORE_ANALYTICS_TABLES.includes(tableName)) return 'analytics'
  return 'metadata'
}
