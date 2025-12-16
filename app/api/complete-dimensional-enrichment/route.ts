import { NextResponse } from 'next/server';
import { DimensionalEnricher } from '@/lib/services/dimensional-enricher';
// TODO: Consolidation - ExecutiveSummaryEnhancer service removed
import { Database } from '@/lib/database';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * GET /api/complete-dimensional-enrichment
 * Complete the dimensional enrichment pipeline for insights that already have evidence_tables populated
 * Runs: DimensionalEnricher → ExecutiveSummaryEnhancer
 */
export async function GET() {
  try {
    console.log('\n=== Completing Dimensional Enrichment for Insights #3, #7, #8 ===\n');
    
    const insightIds = [3, 7, 8];
    const results = [];
    
    for (const insightId of insightIds) {
      try {
        console.log(`\n${'='.repeat(80)}`);
        console.log(`Processing Insight #${insightId}`);
        console.log('='.repeat(80));
        
        // STEP 2: Extract dimensional data from evidence_tables
        console.log('\nStep 2/2: Extracting dimensional metadata from pivots...');
        const dimensionalResult = await DimensionalEnricher.enrichInsightDimensions(insightId);
        console.log(`  ✓ Data completeness: ${dimensionalResult.completenessPercentage.toFixed(1)}%`);
        console.log(`  ✓ Hierarchy path: ${dimensionalResult.hierarchyPath}`);
        console.log(`  ✓ Fact tables: ${Object.keys(dimensionalResult.factTableSources).join(', ')}`);
        
        // TODO: Consolidation - service removed
        // STEP 3: Enhance executive summary with data lineage
        console.log('\nStep 3/2: Enhancing executive summary with data lineage (skipped - service removed)...');
        // await ExecutiveSummaryEnhancer.enhanceExecutiveSummary(insightId);
        console.log(`  ✓ Executive summary enhancement skipped`);
        
        console.log(`\n✅ Successfully completed dimensional enrichment for Insight #${insightId}`);
        
        results.push({
          success: true,
          insightId,
          completenessPercentage: dimensionalResult.completenessPercentage,
          hierarchyPath: dimensionalResult.hierarchyPath,
          factTableSources: dimensionalResult.factTableSources
        });
        
      } catch (error: any) {
        console.error(`\n❌ Failed to process Insight #${insightId}:`, error);
        results.push({
          success: false,
          insightId,
          error: error.message || String(error)
        });
      }
    }
    
    // Verification
    console.log('\n' + '='.repeat(80));
    console.log('VERIFICATION: Final status');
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
        hierarchy_path,
        hfm_entities,
        hfm_cost_groups,
        commodities,
        suppliers
      FROM ai_insights 
      WHERE id IN (3, 7, 8)
      ORDER BY id
    `);
    
    console.log('Final Status:');
    console.log('-------------');
    for (const row of verificationResult.rows) {
      console.log(`\nInsight #${row.id}: ${row.title}`);
      console.log(`  Evidence tables: ${row.evidence_status}`);
      console.log(`  Completeness: ${row.data_completeness_percentage || 0}%`);
      console.log(`  Hierarchy: ${row.hierarchy_path || 'Not set'}`);
      console.log(`  HFM Entities: ${row.hfm_entities?.length || 0}`);
      console.log(`  HFM Cost Groups: ${row.hfm_cost_groups?.length || 0}`);
      console.log(`  Commodities: ${row.commodities?.length || 0}`);
      console.log(`  Suppliers: ${row.suppliers?.length || 0}`);
    }
    
    const successCount = results.filter((r: any) => r.success).length;
    
    console.log('\n' + '='.repeat(80));
    console.log(`SUMMARY: ${successCount}/3 successful`);
    console.log('='.repeat(80) + '\n');
    
    return NextResponse.json({
      success: true,
      results,
      verification: verificationResult.rows,
      summary: {
        total: insightIds.length,
        successful: successCount,
        failed: insightIds.length - successCount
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
