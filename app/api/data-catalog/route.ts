import { type NextRequest, NextResponse } from "next/server"
import { requireAuth } from '@/lib/dal'
import { Client } from 'pg'

export const dynamic = 'force-dynamic';

const TABLE_DESCRIPTIONS: Record<string, { description: string; category: string; owner: string }> = {
  'ai_insights': {
    description: 'AI-generated cost savings insights with deep dive questions, assumptions, and recommended actions',
    category: 'AI Analytics',
    owner: 'AI Systems Team'
  },
  'entity_relationships': {
    description: 'Graph-based relationships between entities for intelligent context-aware queries',
    category: 'AI Analytics',
    owner: 'AI Systems Team'
  },
  'conversation_context': {
    description: 'Conversation state tracking including critical entities, unresolved issues, and execution steps',
    category: 'AI Analytics',
    owner: 'AI Systems Team'
  },
  'procurement_to_pay': {
    description: 'Unified P2P data integrating Baan and Coupa for procurement reconciliation',
    category: 'Procurement Data',
    owner: 'Data Integration Team'
  },
  'baanspending': {
    description: 'Baan ERP financial transaction data with cost center and account allocations',
    category: 'Financial Data',
    owner: 'ERP Systems Team'
  },
  'coupaspending': {
    description: 'Coupa procurement platform transaction data',
    category: 'Procurement Data',
    owner: 'Procurement Operations Team'
  },
  'query_results_cache': {
    description: 'Performance optimization cache for frequently accessed query results (24h TTL)',
    category: 'System',
    owner: 'Platform Team'
  },
  'supplier_performance_metrics': {
    description: 'Supplier performance KPIs and analytics',
    category: 'Analytics',
    owner: 'Procurement Analytics Team'
  },
  'temporal_spend_trends': {
    description: 'Time-series spending patterns and trend analysis',
    category: 'Analytics',
    owner: 'Finance Analytics Team'
  },
  'data_dictionary': {
    description: 'Semantic metadata and embeddings for intelligent data discovery',
    category: 'Metadata',
    owner: 'Data Governance Team'
  }
}

const dataSources = [
  {
    id: "coupa",
    name: "Coupa Platform",
    description: "Procurement transactions and vendor management",
    status: "Active",
    type: "Procurement Data",
  },
  {
    id: "baan",
    name: "Baan ERP",
    description: "Financial transactions and cost center data",
    status: "Active",
    type: "Financial Data",
  },
  {
    id: "ai_engine",
    name: "AI Analytics Engine",
    description: "AI-generated insights, relationships, and conversation intelligence",
    status: "Active",
    type: "AI Analytics",
  },
]

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth()
    
    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type")

    if (type === "sources") {
      return NextResponse.json({ dataSources })
    }

  if (type === "tables") {
    const client = new Client({
      connectionString: process.env.DATABASE_URL
    })

    try {
      await client.connect()

      // Get only core, aggregated, and evidence tables (not all 114 database tables)
      // Core tables: baanspending, coupaspending, baan_coupa_matched
      // Aggregated: *_summary, mv_* (materialized views)
      // Evidence: ai_insights*, evaluation*, dimension_values, data_dictionary
      const result = await client.query(`
        SELECT 
          t.table_name,
          (SELECT COUNT(*) FROM information_schema.columns c WHERE c.table_name = t.table_name) as column_count,
          COALESCE(
            (SELECT reltuples::bigint FROM pg_class WHERE relname = t.table_name),
            0
          ) as row_count_estimate
        FROM information_schema.tables t
        WHERE t.table_schema = 'public' 
          AND t.table_type = 'BASE TABLE'
          AND (
            -- Core transaction tables (3 only)
            t.table_name IN ('baanspending', 'coupaspending', 'baan_coupa_matched')
            -- Aggregated summary tables
            OR t.table_name LIKE '%_spend_summary'
            OR t.table_name LIKE 'mv_insights%'
            OR t.table_name LIKE 'mv_hierarchy%'
            OR t.table_name LIKE 'mv_dimension%'
            -- AI insight evidence tables only
            OR t.table_name = 'ai_insights'
            OR t.table_name LIKE 'evaluation_results%'
            -- Essential dimension lookup
            OR t.table_name = 'dimension_values'
          )
        ORDER BY 
          CASE 
            WHEN t.table_name IN ('baanspending', 'coupaspending', 'baan_coupa_matched') THEN 1
            WHEN t.table_name = 'ai_insights' THEN 2
            WHEN t.table_name LIKE '%_spend_summary' THEN 3
            WHEN t.table_name LIKE 'mv_%' THEN 4
            ELSE 5
          END,
          t.table_name
      `)

      const tables = result.rows.map((row) => {
        const tableName = row.table_name
        const metadata = TABLE_DESCRIPTIONS[tableName] || {
          description: `${tableName} table`,
          category: 'Other',
          owner: 'System'
        }

        return {
          id: tableName,
          name: tableName,
          description: metadata.description,
          records: row.row_count_estimate?.toLocaleString() || '0',
          columns: row.column_count?.toString() || '0',
          owner: metadata.owner,
          classification: metadata.category,
          updateFrequency: tableName.includes('cache') ? 'Real-time (24h TTL)' : 'Daily',
        }
      })

      return NextResponse.json({ tables })
    } catch (error) {
      console.error('Data catalog error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch table metadata' },
        { status: 500 }
      )
    } finally {
      await client.end()
    }
  }

    return NextResponse.json({
      dataSources,
      tables: []
    })
  } catch (error) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
}
