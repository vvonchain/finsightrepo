import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import Database from '@/lib/database';

export async function GET() {
  try {
    await requireAuth();
    
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          i.id,
          i.title,
          i.category,
          i.annualized_baseline,
          i.savings_amount,
          ROUND((i.savings_amount / NULLIF(i.annualized_baseline, 0)) * 100) as savings_percent,
          
          -- Calculation Method
          CASE 
            WHEN i.category = 'Supplier Consolidation' THEN 'Volume discount analysis with supplier concentration'
            WHEN i.category = 'Process Optimization' THEN 'Workflow efficiency improvements and automation'
            WHEN i.category = 'Contract Optimization' THEN 'Rate negotiation and contract restructuring'
            WHEN i.category = 'Payment Terms' THEN 'Early payment discount capture (2/10 net 30)'
            ELSE 'Baseline comparison analysis (2023-2024 average)'
          END as calculation_method,
          
          -- Evidence Files (from evidence_tables JSONB)
          COALESCE(
            (
              SELECT json_agg(DISTINCT table_name)
              FROM jsonb_each(i.evidence_tables) AS table_name
            ),
            '[]'::json
          ) as evidence_files,
          
          -- Deep Dive Summary (first 200 chars of executive summary)
          LEFT(i.executive_summary, 200) || '...' as deep_dive_summary,
          
          -- Impact Range
          CASE 
            WHEN i.savings_amount >= 200000 THEN 'High Impact ($200K+)'
            WHEN i.savings_amount >= 100000 THEN 'Medium Impact ($100K-$200K)'
            WHEN i.savings_amount >= 50000 THEN 'Moderate Impact ($50K-$100K)'
            ELSE 'Low Impact (<$50K)'
          END as impact_range,
          
          -- Data Quality Score (based on evidence completeness)
          COALESCE(
            CASE 
              WHEN jsonb_array_length(i.evidence_tables::jsonb) >= 3 THEN 95
              WHEN jsonb_array_length(i.evidence_tables::jsonb) >= 2 THEN 85
              WHEN jsonb_array_length(i.evidence_tables::jsonb) >= 1 THEN 75
              ELSE 60
            END,
            70
          ) as data_quality_score,
          
          -- Validation Status (from evidence_approvals table)
          COALESCE(ea.status, 'pending') as validation_status,
          
          -- Evidence Table Count
          COALESCE(
            jsonb_object_keys_count(i.evidence_tables),
            0
          ) as evidence_table_count,
          
          i.created_at
          
        FROM ai_insights i
        LEFT JOIN evidence_approvals ea ON ea.insight_id = i.id
        ORDER BY i.id ASC
      `);
      
      return NextResponse.json({
        success: true,
        insights: result.rows
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin Portfolio] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch portfolio' },
      { status: 500 }
    );
  }
}

// Helper function to count JSONB object keys
function jsonb_object_keys_count(obj: any): number {
  if (!obj || typeof obj !== 'object') return 0;
  return Object.keys(obj).length;
}
