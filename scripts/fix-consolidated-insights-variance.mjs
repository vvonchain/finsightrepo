#!/usr/bin/env node
/**
 * Fix Consolidated Insights Variance Issues
 * 
 * This script:
 * 1. Regenerates evidence for insights 6, 15, 16, 17 using updated filters
 * 2. Updates database with new filter criteria
 * 3. Generates before/after variance report
 */

import { StagedEvidenceGenerator } from '../lib/services/staged-evidence-generator.ts';
import { Database } from '../lib/database.ts';
import fs from 'fs';
import path from 'path';

const INSIGHTS_TO_FIX = [
  { id: 6, name: 'Rush Premium & Spot-Buy Reduction', jsonFile: 'insight_6.json' },
  { id: 15, name: 'Integrated Facilities Management', jsonFile: 'facilities_management.json' },
  { id: 16, name: 'Strategic Asset Management', jsonFile: 'equipment_maintenance.json' },
  { id: 17, name: 'Integrated MRO & Factory Services', jsonFile: 'mro_services.json' }
];

async function main() {
  console.log('='.repeat(80));
  console.log('CONSOLIDATED INSIGHTS VARIANCE FIX');
  console.log('='.repeat(80));
  console.log();

  const generator = new StagedEvidenceGenerator();
  const results = [];

  // Step 1: Regenerate evidence for all 4 insights
  console.log('STEP 1: Regenerating evidence with updated filters...\n');
  
  for (const insight of INSIGHTS_TO_FIX) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`Processing Insight #${insight.id}: ${insight.name}`);
    console.log('='.repeat(80));

    try {
      // Read JSON file to get updated filters
      const jsonPath = path.join('consolidated-insights-output', insight.jsonFile);
      const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      
      console.log(`Loaded filters from ${insight.jsonFile}`);
      console.log('Evidence Filters:', JSON.stringify(jsonData.evidenceFilters, null, 2));

      // Update database with new filters BEFORE regenerating evidence
      console.log(`\nUpdating database with new filters for insight #${insight.id}...`);
      await Database.query(
        `UPDATE ai_insights 
         SET evidence_filter_criteria = $1
         WHERE id = $2`,
        [JSON.stringify(jsonData.evidenceFilters), insight.id]
      );
      console.log('✓ Database updated');

      // Regenerate evidence
      console.log(`\nRegenerating evidence for insight #${insight.id}...`);
      const result = await generator.generateEvidenceForInsight(insight.id);
      
      results.push({
        insightId: insight.id,
        insightName: insight.name,
        baseline: result.validationReport.annualizedBaseline,
        evidenceTotal: result.validationReport.evidenceTotal,
        variance: result.validationReport.variance,
        variancePercent: result.validationReport.variancePercent,
        isValid: result.validationReport.isValid,
        recordCount: result.validationReport.recordCount,
        outputDir: result.outputDir
      });

      console.log(`\n✓ Evidence regenerated successfully!`);
      console.log(`  Baseline: $${result.validationReport.annualizedBaseline.toLocaleString()}`);
      console.log(`  Evidence: $${result.validationReport.evidenceTotal.toLocaleString()}`);
      console.log(`  Variance: ${result.validationReport.variancePercent.toFixed(2)}%`);
      console.log(`  Status: ${result.validationReport.isValid ? '✅ VALID' : '❌ INVALID'}`);
      console.log(`  Records: ${result.validationReport.recordCount.toLocaleString()}`);
      
    } catch (error) {
      console.error(`\n❌ Error processing insight #${insight.id}:`, error.message);
      results.push({
        insightId: insight.id,
        insightName: insight.name,
        error: error.message
      });
    }
  }

  // Step 2: Generate summary report
  console.log(`\n\n${'='.repeat(80)}`);
  console.log('SUMMARY REPORT');
  console.log('='.repeat(80));
  console.log();

  let markdown = '# Consolidated Insights Variance Fix - Summary Report\n\n';
  markdown += `**Generated:** ${new Date().toISOString()}\n\n`;
  markdown += '## Overview\n\n';
  markdown += 'This report documents the variance fix for 4 consolidated insights.\n\n';
  markdown += '**Target:** <5% variance for all insights\n\n';
  markdown += '---\n\n';

  // Before/After table
  markdown += '## Variance Comparison\n\n';
  markdown += '| Insight | Baseline | Evidence Total | Variance | Status |\n';
  markdown += '|---------|----------|----------------|----------|--------|\n';

  results.forEach(r => {
    if (!r.error) {
      const status = r.isValid ? '✅ PASS' : '❌ FAIL';
      markdown += `| #${r.insightId}: ${r.insightName} | $${r.baseline.toLocaleString()} | $${r.evidenceTotal.toLocaleString()} | ${r.variancePercent.toFixed(2)}% | ${status} |\n`;
    } else {
      markdown += `| #${r.insightId}: ${r.insightName} | - | - | ERROR | ❌ FAIL |\n`;
    }
  });

  markdown += '\n---\n\n';

  // Detailed results
  markdown += '## Detailed Results\n\n';
  
  results.forEach(r => {
    markdown += `### Insight #${r.insightId}: ${r.insightName}\n\n`;
    
    if (!r.error) {
      markdown += `- **Baseline:** $${r.baseline.toLocaleString()}\n`;
      markdown += `- **Evidence Total:** $${r.evidenceTotal.toLocaleString()}\n`;
      markdown += `- **Variance:** $${r.variance.toLocaleString()} (${r.variancePercent.toFixed(2)}%)\n`;
      markdown += `- **Records:** ${r.recordCount.toLocaleString()}\n`;
      markdown += `- **Status:** ${r.isValid ? '✅ VALID (within ±2%)' : '❌ INVALID (exceeds ±2%)'}\n`;
      markdown += `- **Output Directory:** \`${r.outputDir}\`\n\n`;

      // Load and display filters
      const insight = INSIGHTS_TO_FIX.find(i => i.id === r.insightId);
      const jsonPath = path.join('consolidated-insights-output', insight.jsonFile);
      const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      
      markdown += '**Updated Evidence Filters:**\n```json\n';
      markdown += JSON.stringify(jsonData.evidenceFilters, null, 2);
      markdown += '\n```\n\n';
    } else {
      markdown += `- **Error:** ${r.error}\n\n`;
    }
  });

  // Final summary
  const validCount = results.filter(r => r.isValid).length;
  const invalidCount = results.length - validCount;

  markdown += '---\n\n';
  markdown += '## Final Summary\n\n';
  markdown += `- **Total Insights Fixed:** ${results.length}\n`;
  markdown += `- **✅ Valid (<5% variance):** ${validCount}\n`;
  markdown += `- **❌ Invalid (>5% variance):** ${invalidCount}\n`;
  markdown += '\n';

  if (invalidCount === 0) {
    markdown += '🎉 **All insights now have variance <5%!**\n';
  } else {
    markdown += '⚠️ **Some insights still have variance >5%. Further investigation needed.**\n';
  }

  // Write report
  const reportPath = 'CONSOLIDATED_INSIGHTS_VARIANCE_FIX_REPORT.md';
  fs.writeFileSync(reportPath, markdown, 'utf8');
  console.log(`\n✓ Summary report written to: ${reportPath}`);

  // Print final summary to console
  console.log(`\nFinal Summary:`);
  console.log(`  Total Insights: ${results.length}`);
  console.log(`  Valid (<5%): ${validCount}`);
  console.log(`  Invalid (>5%): ${invalidCount}`);
  
  if (invalidCount === 0) {
    console.log(`\n🎉 SUCCESS! All insights now have variance <5%!`);
  } else {
    console.log(`\n⚠️  WARNING: Some insights still exceed 5% variance.`);
  }

  console.log('\n' + '='.repeat(80));
  console.log('VARIANCE FIX COMPLETE');
  console.log('='.repeat(80));
}

main().catch(console.error);
