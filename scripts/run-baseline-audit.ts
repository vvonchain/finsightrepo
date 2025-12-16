/**
 * Run Baseline Audit Script
 * 
 * Executes comprehensive baseline audit and generates all reports
 */

import { InsightsBaselineAuditor } from '../lib/services/insights-baseline-auditor';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  console.log('🚀 Starting Baseline Audit...\n');
  console.log('═'.repeat(80));
  console.log('  CRITICAL DATA INTEGRITY AUDIT');
  console.log('  Evidence-to-Baseline Validation & Remediation');
  console.log('═'.repeat(80));
  console.log('\n');
  
  try {
    // Run comprehensive audit
    const { results, summary } = await InsightsBaselineAuditor.auditAllInsights();
    
    console.log('\n');
    console.log('═'.repeat(80));
    console.log('  AUDIT COMPLETE - Generating Reports');
    console.log('═'.repeat(80));
    console.log('\n');
    
    // Generate Markdown Report
    console.log('📄 Generating markdown audit report...');
    const markdownReport = InsightsBaselineAuditor.generateMarkdownReport(results, summary);
    fs.writeFileSync('/tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md', markdownReport);
    console.log('✅ Report saved to: /tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md\n');
    
    // Generate SQL Remediation Script
    console.log('🔧 Generating SQL remediation script...');
    const remediationSQL = InsightsBaselineAuditor.generateRemediationSQL(results);
    fs.writeFileSync('/tmp/INSIGHTS_BASELINE_REMEDIATION.sql', remediationSQL);
    console.log('✅ SQL script saved to: /tmp/INSIGHTS_BASELINE_REMEDIATION.sql\n');
    
    // Generate Validation Rules Documentation
    console.log('📋 Generating validation rules documentation...');
    const validationRules = InsightsBaselineAuditor.generateValidationRules();
    fs.writeFileSync('/tmp/BASELINE_VALIDATION_RULES.md', validationRules);
    console.log('✅ Rules saved to: /tmp/BASELINE_VALIDATION_RULES.md\n');
    
    // Print Summary
    console.log('\n');
    console.log('═'.repeat(80));
    console.log('  AUDIT SUMMARY');
    console.log('═'.repeat(80));
    console.log('\n');
    console.log(`Total Insights Analyzed: ${summary.totalInsights}`);
    console.log(`✅ MATCH:             ${summary.matchCount} (${((summary.matchCount / summary.totalInsights) * 100).toFixed(1)}%)`);
    console.log(`⚠️  MISMATCH:          ${summary.mismatchCount} (${((summary.mismatchCount / summary.totalInsights) * 100).toFixed(1)}%)`);
    console.log(`🔴 CRITICAL MISMATCH: ${summary.criticalMismatchCount} (${((summary.criticalMismatchCount / summary.totalInsights) * 100).toFixed(1)}%)`);
    console.log(`❓ NO EVIDENCE:       ${summary.noEvidenceCount} (${((summary.noEvidenceCount / summary.totalInsights) * 100).toFixed(1)}%)`);
    console.log('\n');
    console.log(`Total Variance: $${(summary.totalVarianceDollars / 1000000).toFixed(2)}M`);
    console.log(`Avg Variance %: ${summary.avgVariancePercent.toFixed(1)}%`);
    console.log('\n');
    
    // Top 5 Offenders
    if (summary.top5Offenders.length > 0) {
      console.log('🔴 Top 5 Worst Offenders:');
      console.log('─'.repeat(80));
      summary.top5Offenders.forEach((offender, index) => {
        console.log(`${index + 1}. Insight #${offender.insightId}: ${offender.title}`);
        console.log(`   Variance: ${offender.evidenceVariancePercent.toFixed(1)}% | Status: ${offender.validationStatus}`);
      });
      console.log('\n');
    }
    
    console.log('═'.repeat(80));
    console.log('  ALL REPORTS GENERATED');
    console.log('═'.repeat(80));
    console.log('\n');
    console.log('📁 Generated Files:');
    console.log('   1. /tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md');
    console.log('   2. /tmp/INSIGHTS_BASELINE_REMEDIATION.sql');
    console.log('   3. /tmp/BASELINE_VALIDATION_RULES.md');
    console.log('\n');
    console.log('🎯 Next Steps:');
    console.log('   1. Review the audit report (/tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md)');
    console.log('   2. Present findings to CFO and finance team');
    console.log('   3. Execute SQL remediation script (after review)');
    console.log('   4. Implement validation rules for future prevention');
    console.log('\n');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Audit failed:', error);
    process.exit(1);
  }
}

main();
