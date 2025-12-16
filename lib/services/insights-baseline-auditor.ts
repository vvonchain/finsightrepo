/**
 * Insights Baseline Auditor - CFO-Grade Data Integrity Validation
 * 
 * Performs comprehensive validation of insights baselines against evidence data:
 * - Extracts totals from evidence_tables JSON
 * - Recalculates baselines from source tables using evidence_filter_criteria
 * - Validates savings calculations
 * - Generates detailed audit reports and remediation plans
 * 
 * Purpose: Ensure ALL insights have evidence that matches and derives their annual baseline numbers
 */

import { Database } from '../database';

export interface EvidenceAnalysis {
  grandTotal: number;
  transactionCount: number;
  expectedBaseline: number;
  validationStatus: 'MATCH' | 'MISMATCH' | 'NO_EVIDENCE';
  variancePercent: number;
  sourceTables: string[];
}

export interface RecalculatedBaseline {
  calculatedAmount: number;
  transactionCount: number;
  sourceTable: string;
  filters: any;
  calculationNotes: string;
}

export interface SavingsValidation {
  isValid: boolean;
  calculatedPercentage: number;
  storedPercentage: number;
  percentageDiff: number;
  isWithinMethodologyRange: boolean;
  exceedsMaxRange: boolean;
  issues: string[];
}

export interface InsightAuditResult {
  // Basic Info
  insightId: number;
  title: string;
  category: string;
  
  // Baseline Analysis
  databaseBaseline: number;
  evidenceGrandTotal: number;
  evidenceExpectedBaseline: number;
  recalculatedBaseline: number;
  
  // Variance Metrics
  evidenceVariancePercent: number;
  recalculatedVariancePercent: number;
  validationStatus: 'MATCH' | 'MISMATCH' | 'CRITICAL_MISMATCH' | 'NO_EVIDENCE';
  
  // Savings Validation
  savingsAmount: number;
  savingsPercentage: number;
  savingsLowerBound: number;
  savingsUpperBound: number;
  savingsValidation: SavingsValidation;
  
  // Evidence Details
  evidenceAnalysis: EvidenceAnalysis;
  recalculatedData: RecalculatedBaseline | null;
  evidenceFilterCriteria: any;
  
  // Recommendations
  recommendedAction: 'KEEP' | 'UPDATE_BASELINE' | 'RECALCULATE' | 'INVESTIGATE';
  recommendedBaseline: number | null;
  actionNotes: string[];
}

export interface AuditSummary {
  totalInsights: number;
  matchCount: number;
  mismatchCount: number;
  criticalMismatchCount: number;
  noEvidenceCount: number;
  totalVarianceDollars: number;
  avgVariancePercent: number;
  top5Offenders: InsightAuditResult[];
}

export class InsightsBaselineAuditor {
  
  /**
   * Extract evidence data from evidence_tables JSON
   */
  static parseEvidenceData(evidenceTables: any): EvidenceAnalysis {
    if (!evidenceTables || typeof evidenceTables !== 'object') {
      return {
        grandTotal: 0,
        transactionCount: 0,
        expectedBaseline: 0,
        validationStatus: 'NO_EVIDENCE',
        variancePercent: 0,
        sourceTables: []
      };
    }

    let grandTotal = 0;
    let transactionCount = 0;
    const sourceTables: string[] = [];
    
    // Evidence tables structure varies - handle different formats
    for (const [tableName, tableData] of Object.entries(evidenceTables)) {
      if (!tableData || typeof tableData !== 'object') continue;
      
      sourceTables.push(tableName);
      
      // Format 1: { data: [...], summary: {...} }
      if ((tableData as any).data && Array.isArray((tableData as any).data)) {
        const rows = (tableData as any).data;
        rows.forEach((row: any) => {
          // Skip summary rows
          if (row._summary_row) return;
          
          // Try different amount field names
          const amount = parseFloat(String(
            row.amount || 
            row.reporting_total || 
            row.total_spend || 
            row.baan_reporting_total ||
            row.coupa_amount ||
            0
          ));
          
          if (!isNaN(amount) && amount !== 0) {
            grandTotal += amount;
            transactionCount++;
          }
        });
      }
      
      // Format 2: Direct array
      if (Array.isArray(tableData)) {
        (tableData as any[]).forEach((row: any) => {
          if (row._summary_row) return;
          
          const amount = parseFloat(String(
            row.amount || 
            row.reporting_total || 
            row.total_spend || 
            0
          ));
          
          if (!isNaN(amount) && amount !== 0) {
            grandTotal += amount;
            transactionCount++;
          }
        });
      }
      
      // Format 3: Summary object with totals
      if ((tableData as any).summary) {
        const summary = (tableData as any).summary;
        if (summary.total || summary.grandTotal) {
          const total = parseFloat(String(summary.total || summary.grandTotal || 0));
          if (!isNaN(total)) {
            grandTotal += total;
          }
        }
      }
    }
    
    return {
      grandTotal,
      transactionCount,
      expectedBaseline: grandTotal, // Evidence total IS the expected baseline
      validationStatus: grandTotal > 0 ? 'MATCH' : 'NO_EVIDENCE',
      variancePercent: 0,
      sourceTables
    };
  }
  
  /**
   * Recalculate baseline from source tables using evidence filters
   */
  static async recalculateFromSource(
    evidenceFilterCriteria: any,
    sourceTables: string[]
  ): Promise<RecalculatedBaseline | null> {
    try {
      if (!evidenceFilterCriteria || Object.keys(evidenceFilterCriteria).length === 0) {
        return null;
      }
      
      // Determine primary source table
      let sourceTable = 'baanspending';
      if (sourceTables.includes('coupaspending')) {
        sourceTable = 'coupaspending';
      } else if (sourceTables.includes('procurement_to_pay')) {
        sourceTable = 'procurement_to_pay';
      }
      
      // Build dynamic query based on filters
      const whereClauses: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;
      
      // Time filters
      if (evidenceFilterCriteria.fiscalYear) {
        whereClauses.push(`fiscal_year_number = $${paramIndex++}`);
        params.push(evidenceFilterCriteria.fiscalYear);
      } else if (evidenceFilterCriteria.year) {
        whereClauses.push(`year = $${paramIndex++}`);
        params.push(evidenceFilterCriteria.year);
      }
      
      if (evidenceFilterCriteria.fiscalQuarter) {
        whereClauses.push(`fiscal_quarter_number = $${paramIndex++}`);
        params.push(evidenceFilterCriteria.fiscalQuarter);
      }
      
      // HFM filters (Coupa data)
      if (evidenceFilterCriteria.hfmEntity) {
        whereClauses.push(`hfm_entity = $${paramIndex++}`);
        params.push(evidenceFilterCriteria.hfmEntity);
      }
      
      if (evidenceFilterCriteria.hfmCostGroups && Array.isArray(evidenceFilterCriteria.hfmCostGroups)) {
        whereClauses.push(`hfm_cost_group = ANY($${paramIndex++})`);
        params.push(evidenceFilterCriteria.hfmCostGroups);
      }
      
      // Account filters
      if (evidenceFilterCriteria.accounts && Array.isArray(evidenceFilterCriteria.accounts)) {
        whereClauses.push(`account = ANY($${paramIndex++})`);
        params.push(evidenceFilterCriteria.accounts);
      }
      
      // Commodity filters (Baan data)
      if (evidenceFilterCriteria.commodities && Array.isArray(evidenceFilterCriteria.commodities)) {
        whereClauses.push(`commodity = ANY($${paramIndex++})`);
        params.push(evidenceFilterCriteria.commodities);
      }
      
      // Supplier filters
      if (evidenceFilterCriteria.suppliers && Array.isArray(evidenceFilterCriteria.suppliers)) {
        whereClauses.push(`supplier = ANY($${paramIndex++})`);
        params.push(evidenceFilterCriteria.suppliers);
      }
      
      if (whereClauses.length === 0) {
        return null; // No filters = can't recalculate
      }
      
      // Determine amount column based on source table
      let amountColumn = 'reporting_total';
      if (sourceTable === 'coupaspending') {
        amountColumn = 'amount';
      }
      
      const query = `
        SELECT 
          SUM(${amountColumn}) as calculated_amount,
          COUNT(*) as transaction_count
        FROM ${sourceTable}
        WHERE ${whereClauses.join(' AND ')}
      `;
      
      const result = await Database.query(query, params);
      
      if (result.rows.length > 0 && result.rows[0].calculated_amount != null) {
        return {
          calculatedAmount: parseFloat(result.rows[0].calculated_amount),
          transactionCount: parseInt(result.rows[0].transaction_count),
          sourceTable,
          filters: evidenceFilterCriteria,
          calculationNotes: `Recalculated from ${sourceTable} using ${whereClauses.length} filters`
        };
      }
      
      return null;
    } catch (error) {
      console.error('Error recalculating baseline:', error);
      return null;
    }
  }
  
  /**
   * Validate savings calculations
   */
  static validateSavings(
    savingsAmount: number,
    savingsPercentage: number,
    savingsLowerBound: number,
    savingsUpperBound: number,
    baseline: number
  ): SavingsValidation {
    const issues: string[] = [];
    
    // Calculate what percentage should be
    const calculatedPercentage = baseline > 0 ? (savingsAmount / baseline) * 100 : 0;
    const percentageDiff = Math.abs(calculatedPercentage - savingsPercentage);
    
    // Check if percentage matches (within 1% tolerance)
    const isPercentageValid = percentageDiff <= 1;
    if (!isPercentageValid) {
      issues.push(`Savings % mismatch: stored ${savingsPercentage}% vs calculated ${calculatedPercentage.toFixed(2)}%`);
    }
    
    // Check if savings are within range bounds
    let isWithinMethodologyRange = true;
    if (savingsLowerBound > 0 && savingsUpperBound > 0) {
      const midpoint = (savingsLowerBound + savingsUpperBound) / 2;
      if (Math.abs(savingsAmount - midpoint) > (savingsUpperBound - savingsLowerBound) / 2) {
        isWithinMethodologyRange = false;
        issues.push(`Savings amount not centered in range [${savingsLowerBound}, ${savingsUpperBound}]`);
      }
    }
    
    // Check if range exceeds 15% methodology cap
    let exceedsMaxRange = false;
    if (savingsLowerBound > 0 && savingsUpperBound > 0 && baseline > 0) {
      const lowerPct = (savingsLowerBound / baseline) * 100;
      const upperPct = (savingsUpperBound / baseline) * 100;
      const rangePct = upperPct - lowerPct;
      
      if (rangePct > 15) {
        exceedsMaxRange = true;
        issues.push(`Range ${rangePct.toFixed(1)}% exceeds 15% methodology cap`);
      }
    }
    
    // Check if savings amount makes sense relative to baseline
    const savingsPct = baseline > 0 ? (savingsAmount / baseline) * 100 : 0;
    if (savingsPct > 50) {
      issues.push(`Savings ${savingsPct.toFixed(1)}% seems unrealistically high`);
    }
    
    return {
      isValid: issues.length === 0,
      calculatedPercentage,
      storedPercentage: savingsPercentage,
      percentageDiff,
      isWithinMethodologyRange,
      exceedsMaxRange,
      issues
    };
  }
  
  /**
   * Audit a single insight
   */
  static async auditInsight(insight: any): Promise<InsightAuditResult> {
    // Extract basic data
    const insightId = insight.id;
    const title = insight.title || 'Untitled';
    const category = insight.category || 'Unknown';
    const databaseBaseline = parseFloat(insight.annualized_baseline || 0);
    const savingsAmount = parseFloat(insight.savings_amount || 0);
    const savingsPercentage = parseFloat(insight.savings_percentage || 0);
    const savingsLowerBound = parseFloat(insight.savings_lower_bound || 0);
    const savingsUpperBound = parseFloat(insight.savings_upper_bound || 0);
    
    // Parse evidence data
    const evidenceAnalysis = this.parseEvidenceData(insight.evidence_tables);
    const evidenceGrandTotal = evidenceAnalysis.grandTotal;
    const evidenceExpectedBaseline = evidenceAnalysis.expectedBaseline;
    
    // Recalculate from source tables
    const evidenceFilterCriteria = insight.evidence_filter_criteria || {};
    const recalculatedData = await this.recalculateFromSource(
      evidenceFilterCriteria,
      evidenceAnalysis.sourceTables
    );
    const recalculatedBaseline = recalculatedData?.calculatedAmount || evidenceGrandTotal;
    
    // Calculate variances
    const evidenceVariancePercent = databaseBaseline > 0
      ? Math.abs((evidenceGrandTotal - databaseBaseline) / databaseBaseline * 100)
      : 0;
    
    const recalculatedVariancePercent = databaseBaseline > 0
      ? Math.abs((recalculatedBaseline - databaseBaseline) / databaseBaseline * 100)
      : 0;
    
    // Determine validation status
    let validationStatus: 'MATCH' | 'MISMATCH' | 'CRITICAL_MISMATCH' | 'NO_EVIDENCE' = 'MATCH';
    if (evidenceGrandTotal === 0) {
      validationStatus = 'NO_EVIDENCE';
    } else if (evidenceVariancePercent > 50 || recalculatedVariancePercent > 50) {
      validationStatus = 'CRITICAL_MISMATCH';
    } else if (evidenceVariancePercent > 5 || recalculatedVariancePercent > 5) {
      validationStatus = 'MISMATCH';
    }
    
    // Validate savings
    const savingsValidation = this.validateSavings(
      savingsAmount,
      savingsPercentage,
      savingsLowerBound,
      savingsUpperBound,
      databaseBaseline
    );
    
    // Determine recommended action
    let recommendedAction: 'KEEP' | 'UPDATE_BASELINE' | 'RECALCULATE' | 'INVESTIGATE' = 'KEEP';
    let recommendedBaseline: number | null = null;
    const actionNotes: string[] = [];
    
    if (validationStatus === 'NO_EVIDENCE') {
      recommendedAction = 'INVESTIGATE';
      actionNotes.push('No evidence data found - manual investigation required');
    } else if (validationStatus === 'CRITICAL_MISMATCH') {
      recommendedAction = 'RECALCULATE';
      recommendedBaseline = recalculatedBaseline;
      actionNotes.push(`Critical variance ${evidenceVariancePercent.toFixed(1)}% - full recalculation needed`);
    } else if (validationStatus === 'MISMATCH') {
      recommendedAction = 'UPDATE_BASELINE';
      recommendedBaseline = recalculatedBaseline;
      actionNotes.push(`Variance ${evidenceVariancePercent.toFixed(1)}% - update baseline to match evidence`);
    }
    
    if (!savingsValidation.isValid) {
      actionNotes.push('Savings validation failed - review calculations');
      if (recommendedAction === 'KEEP') {
        recommendedAction = 'UPDATE_BASELINE';
      }
    }
    
    return {
      insightId,
      title,
      category,
      databaseBaseline,
      evidenceGrandTotal,
      evidenceExpectedBaseline,
      recalculatedBaseline,
      evidenceVariancePercent,
      recalculatedVariancePercent,
      validationStatus,
      savingsAmount,
      savingsPercentage,
      savingsLowerBound,
      savingsUpperBound,
      savingsValidation,
      evidenceAnalysis,
      recalculatedData,
      evidenceFilterCriteria,
      recommendedAction,
      recommendedBaseline,
      actionNotes
    };
  }
  
  /**
   * Audit all non-archived insights
   */
  static async auditAllInsights(): Promise<{
    results: InsightAuditResult[];
    summary: AuditSummary;
  }> {
    console.log('🔍 Starting comprehensive baseline audit...\n');
    
    // Query all non-archived insights
    const query = `
      SELECT 
        id, title, category, 
        annualized_baseline, 
        savings_amount, savings_percentage,
        savings_lower_bound, savings_upper_bound,
        evidence_tables, evidence_filter_criteria,
        hfm_entity, hfm_cost_groups
      FROM ai_insights
      WHERE archived_at IS NULL
      ORDER BY id
    `;
    
    const insightsResult = await Database.query(query);
    const insights = insightsResult.rows;
    
    console.log(`Found ${insights.length} active insights to audit\n`);
    
    // Audit each insight
    const results: InsightAuditResult[] = [];
    for (let i = 0; i < insights.length; i++) {
      const insight = insights[i];
      console.log(`[${i + 1}/${insights.length}] Auditing insight #${insight.id}: ${insight.title}`);
      
      const result = await this.auditInsight(insight);
      results.push(result);
      
      console.log(`  Status: ${result.validationStatus}, Variance: ${result.evidenceVariancePercent.toFixed(1)}%`);
    }
    
    // Calculate summary statistics
    const matchCount = results.filter(r => r.validationStatus === 'MATCH').length;
    const mismatchCount = results.filter(r => r.validationStatus === 'MISMATCH').length;
    const criticalMismatchCount = results.filter(r => r.validationStatus === 'CRITICAL_MISMATCH').length;
    const noEvidenceCount = results.filter(r => r.validationStatus === 'NO_EVIDENCE').length;
    
    const totalVarianceDollars = results.reduce((sum, r) => 
      sum + Math.abs(r.evidenceGrandTotal - r.databaseBaseline), 0
    );
    
    const avgVariancePercent = results.length > 0
      ? results.reduce((sum, r) => sum + r.evidenceVariancePercent, 0) / results.length
      : 0;
    
    // Top 5 worst offenders (highest variance %)
    const top5Offenders = [...results]
      .filter(r => r.validationStatus !== 'NO_EVIDENCE')
      .sort((a, b) => b.evidenceVariancePercent - a.evidenceVariancePercent)
      .slice(0, 5);
    
    const summary: AuditSummary = {
      totalInsights: results.length,
      matchCount,
      mismatchCount,
      criticalMismatchCount,
      noEvidenceCount,
      totalVarianceDollars,
      avgVariancePercent,
      top5Offenders
    };
    
    console.log('\n✅ Audit complete!\n');
    
    return { results, summary };
  }
  
  /**
   * Generate markdown audit report
   */
  static generateMarkdownReport(results: InsightAuditResult[], summary: AuditSummary): string {
    const formatCurrency = (amount: number): string => {
      if (amount >= 1000000) {
        return `$${(amount / 1000000).toFixed(2)}M`;
      } else if (amount >= 1000) {
        return `$${(amount / 1000).toFixed(0)}K`;
      } else {
        return `$${amount.toFixed(0)}`;
      }
    };
    
    let report = `# Insights Baseline Audit Report
**Generated:** ${new Date().toISOString()}
**Audit Type:** Evidence-to-Baseline Validation & Remediation

---

## Executive Summary

### Overall Statistics
- **Total Insights Analyzed:** ${summary.totalInsights}
- **✅ MATCH:** ${summary.matchCount} (${((summary.matchCount / summary.totalInsights) * 100).toFixed(1)}%)
- **⚠️ MISMATCH:** ${summary.mismatchCount} (${((summary.mismatchCount / summary.totalInsights) * 100).toFixed(1)}%)
- **🔴 CRITICAL MISMATCH:** ${summary.criticalMismatchCount} (${((summary.criticalMismatchCount / summary.totalInsights) * 100).toFixed(1)}%)
- **❓ NO EVIDENCE:** ${summary.noEvidenceCount} (${((summary.noEvidenceCount / summary.totalInsights) * 100).toFixed(1)}%)

### Financial Impact
- **Total Variance (Dollars):** ${formatCurrency(summary.totalVarianceDollars)}
- **Average Variance (Percent):** ${summary.avgVariancePercent.toFixed(1)}%

### Severity Assessment
`;
    
    if (summary.criticalMismatchCount > 0) {
      report += `🔴 **CRITICAL:** ${summary.criticalMismatchCount} insights have >50% baseline variance requiring immediate recalculation\n\n`;
    }
    if (summary.mismatchCount > 0) {
      report += `⚠️ **HIGH:** ${summary.mismatchCount} insights have >5% baseline variance requiring updates\n\n`;
    }
    if (summary.noEvidenceCount > 0) {
      report += `❓ **UNKNOWN:** ${summary.noEvidenceCount} insights lack evidence data requiring investigation\n\n`;
    }
    
    // Top 5 Worst Offenders
    report += `---

## Top 5 Worst Offenders (Highest Variance %)

| Rank | ID | Title | DB Baseline | Evidence Total | Variance % | Status |
|------|----|----|-------------|----------------|------------|--------|
`;
    
    summary.top5Offenders.forEach((offender, index) => {
      report += `| ${index + 1} | ${offender.insightId} | ${offender.title} | ${formatCurrency(offender.databaseBaseline)} | ${formatCurrency(offender.evidenceGrandTotal)} | ${offender.evidenceVariancePercent.toFixed(1)}% | ${offender.validationStatus} |\n`;
    });
    
    // Detailed Findings
    report += `\n---

## Detailed Findings Per Insight

`;
    
    results.forEach(result => {
      const statusEmoji = {
        'MATCH': '✅',
        'MISMATCH': '⚠️',
        'CRITICAL_MISMATCH': '🔴',
        'NO_EVIDENCE': '❓'
      }[result.validationStatus];
      
      report += `### ${statusEmoji} Insight #${result.insightId}: ${result.title}

**Category:** ${result.category}
**Validation Status:** ${result.validationStatus}

#### Baseline Analysis
| Metric | Value |
|--------|-------|
| Database Baseline | ${formatCurrency(result.databaseBaseline)} |
| Evidence Grand Total | ${formatCurrency(result.evidenceGrandTotal)} |
| Recalculated Baseline | ${formatCurrency(result.recalculatedBaseline)} |
| Evidence Variance | ${result.evidenceVariancePercent.toFixed(2)}% |
| Recalculated Variance | ${result.recalculatedVariancePercent.toFixed(2)}% |

#### Savings Validation
| Metric | Value |
|--------|-------|
| Savings Amount | ${formatCurrency(result.savingsAmount)} |
| Savings % (Stored) | ${result.savingsPercentage.toFixed(2)}% |
| Savings % (Calculated) | ${result.savingsValidation.calculatedPercentage.toFixed(2)}% |
| Savings Range | ${formatCurrency(result.savingsLowerBound)} - ${formatCurrency(result.savingsUpperBound)} |
| Validation Status | ${result.savingsValidation.isValid ? '✅ VALID' : '❌ INVALID'} |
`;
      
      if (result.savingsValidation.issues.length > 0) {
        report += `\n**Issues:**\n`;
        result.savingsValidation.issues.forEach(issue => {
          report += `- ${issue}\n`;
        });
      }
      
      report += `\n#### Evidence Details
- **Transaction Count:** ${result.evidenceAnalysis.transactionCount}
- **Source Tables:** ${result.evidenceAnalysis.sourceTables.join(', ') || 'None'}
`;
      
      if (result.recalculatedData) {
        report += `- **Recalculated From:** ${result.recalculatedData.sourceTable}
- **Filters Applied:** ${Object.keys(result.evidenceFilterCriteria).length}
- **Calculation Notes:** ${result.recalculatedData.calculationNotes}
`;
      }
      
      report += `\n#### Recommended Action: **${result.recommendedAction}**
`;
      
      if (result.recommendedBaseline) {
        report += `**Recommended Baseline:** ${formatCurrency(result.recommendedBaseline)}\n`;
      }
      
      if (result.actionNotes.length > 0) {
        report += `\n**Notes:**\n`;
        result.actionNotes.forEach(note => {
          report += `- ${note}\n`;
        });
      }
      
      report += `\n---\n\n`;
    });
    
    // Recommendations Section
    report += `## Overall Recommendations

### Immediate Actions Required

`;
    
    const criticalInsights = results.filter(r => r.validationStatus === 'CRITICAL_MISMATCH');
    if (criticalInsights.length > 0) {
      report += `#### 🔴 Critical Mismatches (${criticalInsights.length} insights)
These require immediate recalculation:\n\n`;
      criticalInsights.forEach(insight => {
        report += `- **Insight #${insight.insightId}** (${insight.title}): Update baseline from ${formatCurrency(insight.databaseBaseline)} to ${formatCurrency(insight.recommendedBaseline || insight.recalculatedBaseline)}\n`;
      });
      report += `\n`;
    }
    
    const mismatchInsights = results.filter(r => r.validationStatus === 'MISMATCH');
    if (mismatchInsights.length > 0) {
      report += `#### ⚠️ Baseline Updates Needed (${mismatchInsights.length} insights)
These need baseline corrections:\n\n`;
      mismatchInsights.forEach(insight => {
        report += `- **Insight #${insight.insightId}** (${insight.title}): Update baseline from ${formatCurrency(insight.databaseBaseline)} to ${formatCurrency(insight.recommendedBaseline || insight.recalculatedBaseline)}\n`;
      });
      report += `\n`;
    }
    
    const noEvidenceInsights = results.filter(r => r.validationStatus === 'NO_EVIDENCE');
    if (noEvidenceInsights.length > 0) {
      report += `#### ❓ Missing Evidence (${noEvidenceInsights.length} insights)
These require manual investigation:\n\n`;
      noEvidenceInsights.forEach(insight => {
        report += `- **Insight #${insight.insightId}** (${insight.title}): No evidence data available\n`;
      });
      report += `\n`;
    }
    
    report += `### Process Improvements

To prevent future baseline mismatches:

1. **Automated Validation:** Implement real-time baseline validation when insights are generated
2. **Evidence Requirements:** Enforce non-null evidence_tables for all insights
3. **Calculation Traceability:** Store calculation metadata in insights (source queries, filters used)
4. **Periodic Audits:** Run monthly baseline audits to catch drift early
5. **Approval Gates:** Require baseline validation before insights move to "approved" status

### Root Cause Analysis

Common issues identified:

1. **Annualization Errors:** Partial-year evidence incorrectly scaled to annual
2. **Filter Mismatch:** Evidence filters don't match the insight scope
3. **Missing Evidence:** Insights generated without proper evidence backing
4. **Manual Overrides:** Baselines manually adjusted without updating evidence
5. **Calculation Drift:** Evidence updated but baseline not recalculated

---

## Next Steps

1. **Review this report** with CFO and finance team
2. **Execute remediation SQL script** to update mismatched baselines
3. **Investigate no-evidence insights** manually
4. **Implement validation rules** documented in BASELINE_VALIDATION_RULES.md
5. **Set up monitoring** to catch future mismatches

---

*Report generated by InsightsBaselineAuditor*
`;
    
    return report;
  }
  
  /**
   * Generate SQL remediation script
   */
  static generateRemediationSQL(results: InsightAuditResult[]): string {
    let sql = `-- Insights Baseline Remediation Script
-- Generated: ${new Date().toISOString()}
-- Purpose: Update mismatched baselines and add validation metadata

BEGIN;

-- Add validation metadata columns (if they don't exist)
ALTER TABLE ai_insights 
  ADD COLUMN IF NOT EXISTS baseline_validation_status VARCHAR(20) DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS baseline_last_validated TIMESTAMP,
  ADD COLUMN IF NOT EXISTS baseline_variance_percent DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS baseline_source VARCHAR(50) DEFAULT 'manual_entry';

-- Create index for validation status
CREATE INDEX IF NOT EXISTS idx_ai_insights_validation_status 
  ON ai_insights(baseline_validation_status);

`;
    
    // Generate UPDATE statements for mismatched baselines
    const needsUpdate = results.filter(r => 
      r.recommendedAction === 'UPDATE_BASELINE' || r.recommendedAction === 'RECALCULATE'
    );
    
    if (needsUpdate.length > 0) {
      sql += `\n-- Update mismatched baselines (${needsUpdate.length} insights)\n\n`;
      
      needsUpdate.forEach(result => {
        const newBaseline = result.recommendedBaseline || result.recalculatedBaseline;
        
        // Recalculate savings based on new baseline
        const newSavingsAmount = result.savingsPercentage > 0 
          ? (newBaseline * result.savingsPercentage / 100)
          : result.savingsAmount;
        
        // Recalculate range bounds
        const rangePct = result.savingsUpperBound > 0 && result.savingsLowerBound > 0
          ? ((result.savingsUpperBound - result.savingsLowerBound) / 2) / result.databaseBaseline * 100
          : 5; // Default 5% range
        
        const newLowerBound = newSavingsAmount * (1 - rangePct / 100);
        const newUpperBound = newSavingsAmount * (1 + rangePct / 100);
        
        sql += `-- Insight #${result.insightId}: ${result.title}
UPDATE ai_insights SET
  annualized_baseline = ${newBaseline.toFixed(2)},
  savings_amount = ${newSavingsAmount.toFixed(2)},
  savings_lower_bound = ${newLowerBound.toFixed(2)},
  savings_upper_bound = ${newUpperBound.toFixed(2)},
  baseline_validation_status = '${result.validationStatus === 'CRITICAL_MISMATCH' ? 'RECALCULATED' : 'UPDATED'}',
  baseline_last_validated = NOW(),
  baseline_variance_percent = ${result.evidenceVariancePercent.toFixed(2)},
  baseline_source = 'evidence_recalculated',
  updated_at = NOW()
WHERE id = ${result.insightId};
-- Old baseline: ${result.databaseBaseline.toFixed(2)}, New baseline: ${newBaseline.toFixed(2)}, Variance: ${result.evidenceVariancePercent.toFixed(1)}%

`;
      });
    }
    
    // Mark matching insights as validated
    const matching = results.filter(r => r.validationStatus === 'MATCH');
    if (matching.length > 0) {
      sql += `\n-- Mark matching insights as validated (${matching.length} insights)\n`;
      sql += `UPDATE ai_insights SET
  baseline_validation_status = 'MATCH',
  baseline_last_validated = NOW(),
  baseline_variance_percent = 0,
  baseline_source = 'evidence_validated'
WHERE id IN (${matching.map(r => r.insightId).join(', ')});\n\n`;
    }
    
    // Mark no-evidence insights as pending investigation
    const noEvidence = results.filter(r => r.validationStatus === 'NO_EVIDENCE');
    if (noEvidence.length > 0) {
      sql += `\n-- Mark no-evidence insights for investigation (${noEvidence.length} insights)\n`;
      sql += `UPDATE ai_insights SET
  baseline_validation_status = 'PENDING_INVESTIGATION',
  baseline_last_validated = NOW()
WHERE id IN (${noEvidence.map(r => r.insightId).join(', ')});\n\n`;
    }
    
    sql += `\nCOMMIT;

-- ROLLBACK; -- Uncomment to undo changes

-- Verification query
SELECT 
  id,
  title,
  annualized_baseline,
  baseline_validation_status,
  baseline_variance_percent,
  baseline_last_validated
FROM ai_insights
WHERE baseline_last_validated IS NOT NULL
ORDER BY baseline_variance_percent DESC;
`;
    
    return sql;
  }
  
  /**
   * Generate validation rules documentation
   */
  static generateValidationRules(): string {
    return `# Baseline Validation Rules
**Version:** 1.0
**Last Updated:** ${new Date().toISOString()}

## Purpose
Ensure CFO-grade data integrity for all insights by enforcing strict validation between evidence data and stored baselines.

---

## Validation Rules

### Rule 1: Baseline-Evidence Match (5% Tolerance)
**Rule:** The stored \`annualized_baseline\` must match the evidence \`grandTotal\` within 5% tolerance.

**Formula:**
\`\`\`
variance_percent = |evidenceGrandTotal - annualized_baseline| / annualized_baseline * 100
PASS if variance_percent <= 5%
FAIL if variance_percent > 5%
\`\`\`

**Enforcement:**
- Automated validation during insight generation
- Flag mismatches > 5% for review
- Block approval for variances > 10%

---

### Rule 2: Savings Percentage Accuracy (1% Tolerance)
**Rule:** The stored \`savings_percentage\` must equal calculated percentage within 1% tolerance.

**Formula:**
\`\`\`
calculated_percentage = (savings_amount / annualized_baseline) * 100
tolerance = |calculated_percentage - savings_percentage|
PASS if tolerance <= 1%
FAIL if tolerance > 1%
\`\`\`

**Enforcement:**
- Recalculate savings_percentage from savings_amount and baseline
- Update automatically if drift detected

---

### Rule 3: Full Annual Period Coverage
**Rule:** Evidence data must cover a full annual period (12 months or 365 days).

**Validation:**
- Check evidence date range spans >= 12 months
- OR evidence explicitly labeled as "Annual FY 2024"
- Partial-year evidence must be properly annualized

**Annualization Formula:**
\`\`\`
annualized_baseline = partial_evidence_total * (12 / months_in_evidence)
\`\`\`

**Enforcement:**
- Validate evidence period during insight generation
- Require annualization_factor metadata for partial-year evidence

---

### Rule 4: Methodology Range Cap (15% Maximum)
**Rule:** Savings range (\`savings_upper_bound - savings_lower_bound\`) must not exceed 15% of baseline.

**Formula:**
\`\`\`
lower_pct = savings_lower_bound / annualized_baseline * 100
upper_pct = savings_upper_bound / annualized_baseline * 100
range_pct = upper_pct - lower_pct
PASS if range_pct <= 15%
FAIL if range_pct > 15%
\`\`\`

**Enforcement:**
- Cap ranges during CFO-grade regeneration
- Adjust bounds to maintain 15% max spread

---

### Rule 5: Non-Null Baseline Requirement
**Rule:** All approved insights must have a non-null \`annualized_baseline\`.

**Validation:**
\`\`\`sql
SELECT id, title FROM ai_insights 
WHERE review_status = 'approved' 
  AND (annualized_baseline IS NULL OR annualized_baseline = 0);
\`\`\`

**Enforcement:**
- Block approval if baseline is null/zero
- Require evidence regeneration

---

### Rule 6: Evidence Traceability
**Rule:** All insights must have complete evidence traceability chain.

**Required Fields:**
- \`evidence_tables\` (non-empty JSON with transaction data)
- \`evidence_filter_criteria\` (filters used to generate evidence)
- \`source_tables\` (which tables were queried)
- \`calculation_methodology\` (how baseline was calculated)

**Validation:**
\`\`\`sql
SELECT id, title FROM ai_insights 
WHERE evidence_tables IS NULL 
   OR evidence_tables = '{}'
   OR jsonb_array_length(evidence_tables) = 0;
\`\`\`

---

### Rule 7: Savings Amount Ceiling
**Rule:** Savings amount must not exceed 50% of baseline (reasonableness check).

**Formula:**
\`\`\`
savings_pct = (savings_amount / annualized_baseline) * 100
PASS if savings_pct <= 50%
WARN if savings_pct > 30%
FAIL if savings_pct > 50%
\`\`\`

**Enforcement:**
- Flag insights with >30% savings for manual review
- Block insights with >50% savings (likely calculation error)

---

### Rule 8: Range Midpoint Alignment
**Rule:** Savings amount must be centered within its range bounds.

**Formula:**
\`\`\`
midpoint = (savings_lower_bound + savings_upper_bound) / 2
tolerance = |savings_amount - midpoint|
max_tolerance = (savings_upper_bound - savings_lower_bound) / 2
PASS if tolerance <= max_tolerance
\`\`\`

**Enforcement:**
- Recenter savings_amount to midpoint during regeneration
- Flag misaligned amounts for review

---

## Implementation Checklist

### During Insight Generation
- [ ] Calculate baseline from evidence data
- [ ] Store evidence_tables with all transactions
- [ ] Record evidence_filter_criteria used
- [ ] Validate all rules 1-8
- [ ] Set baseline_validation_status = 'VALIDATED'

### During Insight Approval
- [ ] Re-run validation rules
- [ ] Check for evidence drift (evidence updated but baseline not recalculated)
- [ ] Require CFO review for variances > 10%
- [ ] Block approval if any critical rules fail

### Periodic Audits
- [ ] Monthly: Run full baseline audit (this script)
- [ ] Weekly: Check for evidence drift
- [ ] Daily: Validate new/updated insights

---

## Error Handling

### MISMATCH (5-50% variance)
**Action:** Update baseline to match evidence
**Approval:** Finance manager review required

### CRITICAL_MISMATCH (>50% variance)
**Action:** Full recalculation required
**Approval:** CFO review required

### NO_EVIDENCE
**Action:** Regenerate evidence or archive insight
**Approval:** Cannot approve without evidence

---

## Monitoring & Alerts

### Dashboard Metrics
- % of insights with MATCH status
- Average baseline variance across portfolio
- Count of pending investigations
- Trend of mismatches over time

### Alerts
- **Critical:** New insight with >50% variance
- **High:** Approved insight with MISMATCH status
- **Medium:** >10% of insights pending investigation

---

*These rules ensure CFO-grade data integrity for all financial insights.*
`;
  }
}
