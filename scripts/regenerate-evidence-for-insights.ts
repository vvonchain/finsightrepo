/**
 * Regenerate Evidence for Fixed Consolidated Insights
 */

// TODO: Consolidation - StagedEvidenceGenerator service removed
import fs from 'fs';

const INSIGHTS_TO_REGENERATE = [6, 15, 16, 17];

async function main() {
  console.log('='.repeat(80));
  console.log('REGENERATING EVIDENCE FOR FIXED INSIGHTS');
  console.log('='.repeat(80));
  console.log();

  // TODO: Consolidation - service removed
  // const generator = new StagedEvidenceGenerator();
  const results = [];

  for (const insightId of INSIGHTS_TO_REGENERATE) {
    try {
      console.log(`\nRegenerating evidence for insight #${insightId}...`);
      throw new Error('StagedEvidenceGenerator service removed during consolidation');
      // const result = await generator.generateEvidenceForInsight(insightId);
      
      console.log(`✓ Evidence regenerated!`);
      console.log(`  Baseline: $${result.validationReport.annualizedBaseline.toLocaleString()}`);
      console.log(`  Evidence: $${result.validationReport.evidenceTotal.toLocaleString()}`);
      console.log(`  Variance: ${result.validationReport.variancePercent.toFixed(2)}%`);
      console.log(`  Status: ${result.validationReport.isValid ? '✅ VALID' : '❌ INVALID'}`);
      
      results.push(result.validationReport);
    } catch (error) {
      console.error(`❌ Error for insight #${insightId}:`, error.message);
    }
  }

  // Generate summary
  console.log('\n' + '='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));
  console.log();

  results.forEach(r => {
    console.log(`Insight #${r.insightId}: ${r.isValid ? '✅' : '❌'} ${r.variancePercent.toFixed(2)}%`);
  });

  const validCount = results.filter(r => r.isValid).length;
  console.log(`\nValid: ${validCount}/${results.length}`);
}

main().catch(console.error);
