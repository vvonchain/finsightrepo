import { Sidebar } from "@/components/ui/sidebar"
import { requireUser } from '@/lib/auth'
import { Database } from '@/lib/database'
import DataCatalogClient from "./data-catalog-client"

export const dynamic = 'force-dynamic';

async function getTableMetadata() {
  await requireUser()
  
  try {
    const client = await Database.getClient()
    
    try {
      const tablesResult = await client.query(`
        SELECT 
          t.table_name,
          t.table_type,
          COUNT(c.column_name) as column_count,
          obj_description(('"' || t.table_schema || '"."' || t.table_name || '"')::regclass, 'pg_class') as description
        FROM information_schema.tables t
        LEFT JOIN information_schema.columns c 
          ON t.table_name = c.table_name 
          AND c.table_schema = 'public'
        WHERE t.table_schema = 'public' 
          AND t.table_type IN ('BASE TABLE', 'VIEW')
        GROUP BY t.table_name, t.table_type, t.table_schema
        ORDER BY t.table_name
      `)
      
      const tables = await Promise.all(
        tablesResult.rows.map(async (table) => {
          try {
            const countResult = await client.query(
              `SELECT COUNT(*) as row_count FROM "${table.table_name}"`
            )
            
            const columnsResult = await client.query(`
              SELECT column_name, data_type, is_nullable, column_default
              FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = $1
              ORDER BY ordinal_position
            `, [table.table_name])
            
            return {
              name: table.table_name,
              type: table.table_type === 'VIEW' ? 'view' : 'table',
              column_count: parseInt(table.column_count),
              row_count: parseInt(countResult.rows[0].row_count),
              description: table.description,
              columns: columnsResult.rows.slice(0, 10),
              category: classifyTable(table.table_name)
            }
          } catch (error) {
            return {
              name: table.table_name,
              type: table.table_type === 'VIEW' ? 'view' : 'table',
              column_count: parseInt(table.column_count),
              row_count: 0,
              description: table.description,
              columns: [],
              category: classifyTable(table.table_name)
            }
          }
        })
      )
      
      return { success: true, tables, error: null }
    } finally {
      client.release()
    }
  } catch (error: any) {
    console.error('Error fetching tables:', error)
    return { 
      success: false, 
      error: error.message || 'Failed to fetch database tables',
      tables: [] 
    }
  }
}

function classifyTable(tableName: string): string {
  if (['baanspending', 'coupaspending', 'baan_coupa_matched'].includes(tableName)) return 'transaction'
  if (tableName.startsWith('dim_')) return 'dimension'
  if (tableName.startsWith('fact_')) return 'fact'
  if (tableName.startsWith('mv_')) return 'materialized_view'
  if (tableName.includes('_summary')) return 'summary'
  if (tableName.includes('insight') || tableName.includes('eval')) return 'analytics'
  if (tableName.includes('chat') || tableName.includes('session') || tableName.includes('user')) return 'application'
  return 'system'
}

async function getConnectorStatus() {
  return {
    baan: {
      name: 'Baan ERP',
      status: 'connected',
      lastSync: '2025-12-10T09:30:00',
      recordCount: 14768,
      syncFrequency: 'Daily'
    },
    coupa: {
      name: 'Coupa P2P',
      status: 'connected', 
      lastSync: '2025-12-10T08:45:00',
      recordCount: 24567,
      syncFrequency: 'Daily'
    }
  }
}

export default async function DataCatalogPage() {
  const tableResult = await getTableMetadata()
  const connectors = await getConnectorStatus()
  
  return (
    <Sidebar>
      <DataCatalogClient 
        tables={tableResult.tables || []}
        connectors={connectors}
        error={tableResult.error}
      />
    </Sidebar>
  )
}
