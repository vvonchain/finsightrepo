import Database from '../database';
import { EvidenceGenerator } from './evidence-generator';
import { DimensionalEnricher } from './dimensional-enricher';
// TODO: Consolidation - ExecutiveSummaryEnhancer service removed

/**
 * Insight Evidence Regenerator - Pure Orchestrator
 * 
 * This service orchestrates the dimensional enhancement pipeline by calling
 * existing audited services in the correct order:
 * 
 * 1. EvidenceGenerator → Generates evidence files and pivot tables (existing service)
 * 2. DimensionalEnricher → Extracts dimensional metadata from generated pivots (new service)  
 * 3. ExecutiveSummaryEnhancer → Adds data lineage to executive summary (new service)
 * 
 * This ensures we don't duplicate evidence generation logic and maintain compatibility
 * with the existing validation/quality gates.
 */
export class InsightEvidenceRegenerator {
  
  static async regenerateInsightEvidence(insightId: number) {
    console.log(`\n🔄 Starting dimensional enhancement for Insight #${insightId}\n`);
    
    try {
      // STEP 1: Generate evidence using existing EvidenceGenerator service
      // This creates CSV files and populates evidence_tables JSONB
      console.log('Step 1/3: Generating evidence and pivot tables...');
      const evidenceGenerator = new EvidenceGenerator();
      const evidenceResult = await evidenceGenerator.generateEvidenceForInsight(insightId);
      console.log(`  ✓ Generated ${evidenceResult.files.length} evidence files`);
      console.log(`  ✓ Total records: ${evidenceResult.totalRecords}`);
      
      // STEP 2: Extract dimensional data from generated evidence
      // This reads evidence_tables JSONB and populates dimensional columns
      console.log('\nStep 2/3: Extracting dimensional metadata from pivots...');
      const dimensionalResult = await DimensionalEnricher.enrichInsightDimensions(insightId);
      console.log(`  ✓ Data completeness: ${dimensionalResult.completenessPercentage.toFixed(1)}%`);
      console.log(`  ✓ Hierarchy path: ${dimensionalResult.hierarchyPath}`);
      console.log(`  ✓ Fact tables: ${Object.keys(dimensionalResult.factTableSources).join(', ')}`);
      
      // TODO: Consolidation - service removed
      // STEP 3: Enhance executive summary with data lineage
      // This adds "Data Lineage & Quality" section to executive_summary
      console.log('\nStep 3/3: Enhancing executive summary with data lineage (skipped - service removed)...');
      // await ExecutiveSummaryEnhancer.enhanceExecutiveSummary(insightId);
      console.log(`  ✓ Executive summary enhancement skipped`);
      
      console.log(`\n✅ Successfully completed dimensional enhancement for Insight #${insightId}\n`);
      
      return {
        insightId,
        evidenceFiles: evidenceResult.files.length,
        completenessPercentage: dimensionalResult.completenessPercentage,
        hierarchyPath: dimensionalResult.hierarchyPath,
        factTableSources: dimensionalResult.factTableSources
      };
      
    } catch (error) {
      console.error(`\n❌ Failed to enhance Insight #${insightId}:`, error);
      throw error;
    }
  }
  
  static async regenerateAllInsights() {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`SELECT id, title FROM ai_insights ORDER BY id`);
      const insights = result.rows;
      
      console.log(`\n=== Starting dimensional enhancement for ${insights.length} insights ===\n`);
      
      const results = [];
      for (const insight of insights) {
        try {
          const result = await this.regenerateInsightEvidence(insight.id);
          results.push(result);
        } catch (error) {
          console.error(`Failed to enhance insight #${insight.id}: ${error}`);
          results.push({
            insightId: insight.id,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }
      
      console.log(`\n✅ Dimensional enhancement complete for all ${insights.length} insights\n`);
      
      return results;
      
    } finally {
      client.release();
    }
  }
}
