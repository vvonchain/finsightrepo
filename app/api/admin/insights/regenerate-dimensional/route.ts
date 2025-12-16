import { NextRequest, NextResponse } from 'next/server';
import { InsightEvidenceRegenerator } from '@/lib/services/insight-evidence-regenerator';
import { Database } from '@/lib/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * POST /api/admin/insights/regenerate-dimensional
 * Regenerate evidence using InsightEvidenceRegenerator service
 * This runs the full pipeline: EvidenceGenerator → DimensionalEnricher → ExecutiveSummaryEnhancer
 * 
 * Body: { insightIds: number[] }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { insightIds } = body;
    
    if (!insightIds || !Array.isArray(insightIds)) {
      return NextResponse.json(
        { success: false, error: 'insightIds array required' },
        { status: 400 }
      );
    }
    
    console.log(`[API] Regenerating dimensional evidence for ${insightIds.length} insights`);
    
    const results = [];
    
    for (const insightId of insightIds) {
      try {
        console.log(`\n${'='.repeat(80)}`);
        console.log(`Starting regeneration for Insight #${insightId}`);
        console.log('='.repeat(80));
        
        const result = await InsightEvidenceRegenerator.regenerateInsightEvidence(insightId);
        results.push({ success: true, ...result });
        
        console.log(`\n✅ Successfully regenerated evidence for Insight #${insightId}`);
        
      } catch (error: any) {
        console.error(`\n❌ Failed to regenerate Insight #${insightId}:`, error);
        results.push({ 
          success: false, 
          insightId, 
          error: error.message || String(error)
        });
      }
    }
    
    // Verification: Check that evidence_tables is now populated
    console.log('\n' + '='.repeat(80));
    console.log('VERIFICATION: Checking evidence_tables status');
    console.log('='.repeat(80) + '\n');
    
    const verificationResult = await Database.query(`
      SELECT 
        id, 
        title,
        CASE 
          WHEN evidence_tables IS NULL THEN 'NULL'
          WHEN jsonb_typeof(evidence_tables) = 'null' THEN 'NULL'
          WHEN evidence_tables = '{}'::jsonb THEN 'EMPTY'
          ELSE 'POPULATED'
        END as evidence_status,
        data_completeness_percentage,
        hierarchy_path
      FROM ai_insights 
      WHERE id = ANY($1)
      ORDER BY id
    `, [insightIds]);
    
    console.log('Evidence Tables Status:');
    console.log('------------------------');
    for (const row of verificationResult.rows) {
      console.log(`\nInsight #${row.id}: ${row.title}`);
      console.log(`  Status: ${row.evidence_status}`);
      console.log(`  Completeness: ${row.data_completeness_percentage || 0}%`);
      console.log(`  Hierarchy: ${row.hierarchy_path || 'Not set'}`);
    }
    
    // Summary
    const successCount = results.filter((r: any) => r.success).length;
    const failCount = results.filter((r: any) => !r.success).length;
    
    console.log('\n' + '='.repeat(80));
    console.log('SUMMARY');
    console.log('='.repeat(80));
    console.log(`\n✅ Successful: ${successCount}/${insightIds.length}`);
    console.log(`❌ Failed: ${failCount}/${insightIds.length}`);
    
    return NextResponse.json({
      success: true,
      results,
      verification: verificationResult.rows,
      summary: {
        total: insightIds.length,
        successful: successCount,
        failed: failCount
      }
    });
    
  } catch (error: any) {
    console.error('[API] Dimensional evidence regeneration failed:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || String(error)
      },
      { status: 500 }
    );
  }
}
