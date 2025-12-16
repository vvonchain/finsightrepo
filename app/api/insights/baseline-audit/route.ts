import { NextResponse } from 'next/server';
import { InsightsBaselineAuditor } from '@/lib/services/insights-baseline-auditor';
import * as fs from 'fs';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const generateReports = searchParams.get('generateReports') === 'true';

    console.log('🚀 Starting comprehensive baseline audit...');
    
    // Run comprehensive audit
    const { results, summary } = await InsightsBaselineAuditor.auditAllInsights();
    
    // Generate reports if requested
    if (generateReports) {
      console.log('📄 Generating reports...');
      
      // Generate Markdown Report
      const markdownReport = InsightsBaselineAuditor.generateMarkdownReport(results, summary);
      fs.writeFileSync('/tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md', markdownReport);
      console.log('✅ Report saved to: /tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md');
      
      // Generate SQL Remediation Script
      const remediationSQL = InsightsBaselineAuditor.generateRemediationSQL(results);
      fs.writeFileSync('/tmp/INSIGHTS_BASELINE_REMEDIATION.sql', remediationSQL);
      console.log('✅ SQL script saved to: /tmp/INSIGHTS_BASELINE_REMEDIATION.sql');
      
      // Generate Validation Rules Documentation
      const validationRules = InsightsBaselineAuditor.generateValidationRules();
      fs.writeFileSync('/tmp/BASELINE_VALIDATION_RULES.md', validationRules);
      console.log('✅ Rules saved to: /tmp/BASELINE_VALIDATION_RULES.md');
    }
    
    return NextResponse.json({
      success: true,
      summary,
      results,
      reportsGenerated: generateReports,
      reportPaths: generateReports ? {
        auditReport: '/tmp/INSIGHTS_BASELINE_AUDIT_REPORT.md',
        remediationSQL: '/tmp/INSIGHTS_BASELINE_REMEDIATION.sql',
        validationRules: '/tmp/BASELINE_VALIDATION_RULES.md'
      } : null
    });
  } catch (error) {
    console.error('Baseline audit error:', error);
    return NextResponse.json(
      { error: 'Failed to audit baselines', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
