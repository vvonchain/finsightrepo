import { NextRequest, NextResponse } from 'next/server';
import Database from '@/lib/database';

const EXPORTABLE_TABLES = [
  'fact_p2p_unified',
  'ai_insights',
  'baanspending',
  'coupaspending',
  'dim_account',
  'dim_commodity',
  'dim_cost_center',
  'dim_fim_account',
  'dim_hfm_cost_group',
  'dim_hfm_entity',
  'dim_supplier',
  'table_metadata',
  'table_relationships',
  'data_dictionary',
  'commodity_spend_summary',
  'cost_center_spend_summary',
  'supplier_spend_summary',
  'hfm_entity_spend_summary',
  'spend_cube_summary',
  'temporal_spend_trends',
  'query_patterns',
];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const table = searchParams.get('table');
  const format = searchParams.get('format') || 'json';
  const limit = parseInt(searchParams.get('limit') || '10000');

  if (!table) {
    return NextResponse.json({
      message: 'Available tables for export',
      tables: EXPORTABLE_TABLES,
      usage: {
        single_table: '/api/export/tables?table=fact_p2p_unified&format=csv',
        formats: ['json', 'csv'],
        limit: 'Optional: &limit=1000 (default: 10000)'
      }
    });
  }

  if (!EXPORTABLE_TABLES.includes(table)) {
    return NextResponse.json({
      error: `Table '${table}' is not available for export`,
      available_tables: EXPORTABLE_TABLES
    }, { status: 400 });
  }

  const client = await Database.getClient();
  
  try {
    const result = await client.query(`SELECT * FROM ${table} LIMIT $1`, [limit]);
    
    if (format === 'csv') {
      if (result.rows.length === 0) {
        return new Response('No data', {
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="${table}.csv"`
          }
        });
      }

      const headers = Object.keys(result.rows[0]);
      const csvRows = [
        headers.join(','),
        ...result.rows.map(row => 
          headers.map(h => {
            const val = row[h];
            if (val === null || val === undefined) return '';
            const str = String(val);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
          }).join(',')
        )
      ];

      return new Response(csvRows.join('\n'), {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="${table}.csv"`
        }
      });
    }

    return NextResponse.json({
      table,
      row_count: result.rows.length,
      data: result.rows
    });

  } finally {
    client.release();
  }
}
