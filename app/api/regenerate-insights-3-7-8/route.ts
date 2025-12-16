import { NextResponse } from 'next/server';
import { InsightEvidenceRegenerator } from '@/lib/services/insight-evidence-regenerator';
import { Database } from '@/lib/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * GET /api/regenerate-insights-3-7-8
 * One-time endpoint to regenerate evidence for insights #3, #7, #8
 * Uses InsightEvidenceRegenerator service
 */
export async function GET() {
  try {
    console.log('\n=== Regenerating Evidence for Insights #3, #7, #8 ===\n');
    
    const insightIds = [3, 7, 8];
    const results = [];
    
    for (const insightId of insightIds) {
      try {
        console.log(`\n${'='.repeat(80)}`);
        console.log(`Starting regeneration for Insight #${insightId}`);
        console.log('='.repeat(80));
        
        const result = await InsightEvidenceRegenerator.regenerateInsightEvidence(insightId);
        results.push({ success: true, ...result });
        
        console.log(`\n✅ Successfully regenerated evidence for Insight #${insightId}`);
        console.log(`   - Evidence files: ${result.evidenceFiles}`);
        console.log(`   - Completeness: ${result.completenessPercentage}%`);
        console.log(`   - Hierarchy: ${result.hierarchyPath}`);
        console.log(`   - Fact tables: ${Object.keys(result.factTableSources).join(', ')}`);
        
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
        jsonb_object_keys(evidence_tables) as pivot_types,
        data_completeness_percentage,
        hierarchy_path
      FROM ai_insights 
      WHERE id IN (3, 7, 8)
      ORDER BY id
    `);
    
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
    console.log(`\n✅ Successful: ${successCount}/3`);
    console.log(`❌ Failed: ${failCount}/3`);
    
    if (failCount > 0) {
      console.log('\nFailed insights:');
      results.filter((r: any) => !r.success).forEach((r: any) => {
        console.log(`  - Insight #${r.insightId}: ${r.error}`);
      });
    }
    
    console.log('\n' + '='.repeat(80) + '\n');
    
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
    console.error('[API] Fatal error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || String(error)
      },
      { status: 500 }
    );
  }
}
