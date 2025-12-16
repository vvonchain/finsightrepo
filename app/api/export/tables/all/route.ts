import { NextRequest, NextResponse } from 'next/server';
import Database from '@/lib/database';
import JSZip from 'jszip';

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

function rowsToCSV(rows: any[]): string {
  if (rows.length === 0) return '';
  
  const headers = Object.keys(rows[0]);
  const csvRows = [
    headers.join(','),
    ...rows.map(row => 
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
  return csvRows.join('\n');
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const format = searchParams.get('format') || 'zip';
  const limit = parseInt(searchParams.get('limit') || '50000');

  const client = await Database.getClient();
  
  try {
    if (format === 'json') {
      const allData: Record<string, any> = {};
      
      for (const table of EXPORTABLE_TABLES) {
        try {
          const result = await client.query(`SELECT * FROM ${table} LIMIT $1`, [limit]);
          allData[table] = {
            row_count: result.rows.length,
            data: result.rows
          };
        } catch (err: any) {
          allData[table] = { error: err.message };
        }
      }
      
      return NextResponse.json({
        exported_at: new Date().toISOString(),
        table_count: EXPORTABLE_TABLES.length,
        tables: allData
      });
    }

    const zip = new JSZip();
    const manifest: Record<string, number> = {};

    for (const table of EXPORTABLE_TABLES) {
      try {
        const result = await client.query(`SELECT * FROM ${table} LIMIT $1`, [limit]);
        const csv = rowsToCSV(result.rows);
        zip.file(`${table}.csv`, csv);
        manifest[table] = result.rows.length;
      } catch (err: any) {
        zip.file(`${table}_ERROR.txt`, `Error exporting: ${err.message}`);
        manifest[table] = -1;
      }
    }

    zip.file('_manifest.json', JSON.stringify({
      exported_at: new Date().toISOString(),
      tables: manifest,
      total_rows: Object.values(manifest).filter(v => v > 0).reduce((a, b) => a + b, 0)
    }, null, 2));

    const zipBuffer = await zip.generateAsync({ type: 'uint8array' });

    return new Response(zipBuffer as unknown as BodyInit, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="finsight_export_${new Date().toISOString().split('T')[0]}.zip"`
      }
    });

  } finally {
    client.release();
  }
}
