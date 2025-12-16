import { Database } from '../database';

export interface ValidationIssue {
  insightId: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: 'baseline' | 'savings' | 'evidence' | 'narrative' | 'data_quality' | 'methodology';
  field: string;
  issue: string;
  expected: any;
  actual: any;
  recommendation: string;
}

export interface ValidationReport {
  insightId: number;
  title: string;
  passed: boolean;
  issues: ValidationIssue[];
  summary: string;
}

interface EvidenceRecord {
  id?: number;
  year?: number;
  month?: number;
  quarter?: string;
  supplier?: string;
  commodity?: string;
  reporting_total?: string | number;
  invoice_number?: string;
  source?: string;
  [key: string]: any;
}

interface InsightData {
  id: number;
  title: string;
  executive_summary: string;
  annualized_baseline: number | string;
  savings_amount: number | string;
  savings_percentage: number | string;
  calculation_methodology: any;
  evidence_data_json: any;
  evidence_filter_criteria: any;
  category?: string;
}

export class InsightValidator {
  private static readonly BASELINE_TOLERANCE = 0.02; // 2%
  private static readonly SAVINGS_TOLERANCE = 0.01; // 1%
  private static readonly COUNT_TOLERANCE = 0.05; // 5% for count discrepancies

  static async validateInsight(insightId: number): Promise<ValidationReport> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, title, executive_summary, annualized_baseline, savings_amount, 
                savings_percentage, calculation_methodology, evidence_data_json, 
                evidence_filter_criteria, category
         FROM ai_insights 
         WHERE id = $1`,
        [insightId]
      );

      if (result.rows.length === 0) {
        return {
          insightId,
          title: 'Not Found',
          passed: false,
          issues: [{
            insightId,
            severity: 'critical',
            category: 'data_quality',
            field: 'id',
            issue: 'Insight not found',
            expected: insightId,
            actual: null,
            recommendation: 'Verify the insight ID exists in the database'
          }],
          summary: 'Insight not found in database'
        };
      }

      const insight = result.rows[0] as InsightData;
      return this.performValidation(insight);
      
    } finally {
      client.release();
    }
  }

  static async validateAllInsights(): Promise<ValidationReport[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, title, executive_summary, annualized_baseline, savings_amount, 
                savings_percentage, calculation_methodology, evidence_data_json, 
                evidence_filter_criteria, category
         FROM ai_insights 
         ORDER BY id`
      );

      const reports: ValidationReport[] = [];
      for (const insight of result.rows) {
        const report = this.performValidation(insight as InsightData);
        reports.push(report);
      }

      return reports;
      
    } finally {
      client.release();
    }
  }

  private static performValidation(insight: InsightData): ValidationReport {
    const issues: ValidationIssue[] = [];

    const evidenceRecords = this.parseEvidenceData(insight.evidence_data_json);
    
    this.validateBaseline(insight, evidenceRecords, issues);
    this.validateSavingsCalculations(insight, issues);
    this.validateEvidenceCount(insight, evidenceRecords, issues);
    this.validateNarrativeConsistency(insight, evidenceRecords, issues);
    this.validateDataQuality(insight, evidenceRecords, issues);
    this.validateMethodology(insight, issues);

    const criticalIssues = issues.filter(i => i.severity === 'critical').length;
    const highIssues = issues.filter(i => i.severity === 'high').length;
    const passed = criticalIssues === 0 && highIssues === 0;

    const summary = this.generateSummary(issues, passed);

    return {
      insightId: insight.id,
      title: insight.title,
      passed,
      issues,
      summary
    };
  }

  private static parseEvidenceData(evidenceDataJson: any): EvidenceRecord[] {
    if (!evidenceDataJson) return [];

    try {
      let parsed = evidenceDataJson;
      
      if (typeof evidenceDataJson === 'string') {
        parsed = JSON.parse(evidenceDataJson);
      }

      if (Array.isArray(parsed)) {
        return parsed;
      }

      if (typeof parsed === 'object' && parsed.data && Array.isArray(parsed.data)) {
        return parsed.data;
      }

      return [];
    } catch (error) {
      console.error('Error parsing evidence data:', error);
      return [];
    }
  }

  private static validateBaseline(
    insight: InsightData,
    evidenceRecords: EvidenceRecord[],
    issues: ValidationIssue[]
  ): void {
    if (!insight.annualized_baseline || evidenceRecords.length === 0) {
      return;
    }

    const baseline = this.parseNumber(insight.annualized_baseline);
    if (baseline === null) {
      issues.push({
        insightId: insight.id,
        severity: 'critical',
        category: 'baseline',
        field: 'annualized_baseline',
        issue: 'Invalid baseline value',
        expected: 'Valid number',
        actual: insight.annualized_baseline,
        recommendation: 'Ensure annualized_baseline is a valid numeric value'
      });
      return;
    }

    const sumReportingTotal = evidenceRecords.reduce((sum, record) => {
      const amount = this.parseNumber(record.reporting_total);
      return sum + (amount || 0);
    }, 0);

    const years = evidenceRecords
      .map(r => r.year)
      .filter((y): y is number => typeof y === 'number')
      .filter((y, i, arr) => arr.indexOf(y) === i)
      .sort();

    const uniqueYearsCount = years.length || 1;
    const expectedAnnualizedBaseline = sumReportingTotal / uniqueYearsCount;

    const discrepancy = Math.abs(baseline - expectedAnnualizedBaseline);
    const discrepancyPercent = baseline > 0 ? (discrepancy / baseline) : 0;

    if (discrepancyPercent > this.BASELINE_TOLERANCE) {
      const yearRangeText = years.length > 0 
        ? `across ${uniqueYearsCount} year(s) [${years.join(', ')}]`
        : 'with no year information';
      
      issues.push({
        insightId: insight.id,
        severity: 'high',
        category: 'baseline',
        field: 'annualized_baseline',
        issue: `Baseline discrepancy of ${(discrepancyPercent * 100).toFixed(2)}% exceeds ${this.BASELINE_TOLERANCE * 100}% tolerance`,
        expected: expectedAnnualizedBaseline,
        actual: baseline,
        recommendation: `Review baseline calculation. Evidence totals $${sumReportingTotal.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${yearRangeText}, annualized to $${expectedAnnualizedBaseline.toLocaleString('en-US', { maximumFractionDigits: 2 })}, but baseline is $${baseline.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
      });
    }

    if (years.length > 0) {
      const yearRange = years.length === 1 ? `${years[0]}` : `${years[0]}-${years[years.length - 1]}`;
      const methodologyText = JSON.stringify(insight.calculation_methodology || {});
      
      if (!methodologyText.toLowerCase().includes('annualized') && 
          !methodologyText.toLowerCase().includes('annual') &&
          years.length === 1) {
        issues.push({
          insightId: insight.id,
          severity: 'medium',
          category: 'baseline',
          field: 'calculation_methodology',
          issue: 'Baseline may not be properly annualized',
          expected: 'Methodology should explain annualization approach',
          actual: `Data from ${yearRange} only`,
          recommendation: 'Verify baseline is correctly annualized for the time period covered'
        });
      }
    }
  }

  private static validateSavingsCalculations(
    insight: InsightData,
    issues: ValidationIssue[]
  ): void {
    const baseline = this.parseNumber(insight.annualized_baseline);
    const savingsAmount = this.parseNumber(insight.savings_amount);
    const savingsPercentage = this.parseNumber(insight.savings_percentage);

    if (baseline === null || savingsAmount === null) {
      return;
    }

    if (savingsPercentage !== null) {
      const expectedSavingsAmount = baseline * (savingsPercentage / 100);
      const amountDiscrepancy = Math.abs(savingsAmount - expectedSavingsAmount);
      const amountDiscrepancyPercent = savingsAmount > 0 ? (amountDiscrepancy / savingsAmount) : 0;

      if (amountDiscrepancyPercent > this.SAVINGS_TOLERANCE) {
        issues.push({
          insightId: insight.id,
          severity: 'critical',
          category: 'savings',
          field: 'savings_amount',
          issue: `Savings amount doesn't match savings_percentage calculation`,
          expected: expectedSavingsAmount,
          actual: savingsAmount,
          recommendation: `Expected $${expectedSavingsAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })} (${savingsPercentage}% of $${baseline.toLocaleString('en-US', { maximumFractionDigits: 2 })}), but got $${savingsAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
        });
      }

      const expectedPercentage = baseline > 0 ? (savingsAmount / baseline) * 100 : 0;
      const percentDiscrepancy = Math.abs(savingsPercentage - expectedPercentage);
      
      if (percentDiscrepancy > this.SAVINGS_TOLERANCE) {
        issues.push({
          insightId: insight.id,
          severity: 'high',
          category: 'savings',
          field: 'savings_percentage',
          issue: `Savings percentage doesn't match calculated value`,
          expected: expectedPercentage,
          actual: savingsPercentage,
          recommendation: `Expected ${expectedPercentage.toFixed(2)}% ($${savingsAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })} / $${baseline.toLocaleString('en-US', { maximumFractionDigits: 2 })} * 100), but got ${savingsPercentage}%`
        });
      }
    }

    if (savingsAmount > baseline) {
      issues.push({
        insightId: insight.id,
        severity: 'critical',
        category: 'savings',
        field: 'savings_amount',
        issue: 'Savings amount exceeds baseline',
        expected: `<= ${baseline}`,
        actual: savingsAmount,
        recommendation: 'Savings cannot exceed the baseline spend. Review calculation methodology.'
      });
    }
  }

  private static validateEvidenceCount(
    insight: InsightData,
    evidenceRecords: EvidenceRecord[],
    issues: ValidationIssue[]
  ): void {
    const actualCount = evidenceRecords.length;

    const countMatches = [
      ...insight.executive_summary.matchAll(/(\d{1,3}(?:,\d{3})*)\s+(?:purchase orders|transactions|records|invoices|POs)/gi),
    ];

    for (const match of countMatches) {
      const claimedCount = parseInt(match[1].replace(/,/g, ''), 10);
      const discrepancy = Math.abs(actualCount - claimedCount);
      const discrepancyPercent = claimedCount > 0 ? (discrepancy / claimedCount) : 0;

      if (discrepancyPercent > this.COUNT_TOLERANCE && discrepancy > 10) {
        issues.push({
          insightId: insight.id,
          severity: 'high',
          category: 'evidence',
          field: 'evidence_data_json',
          issue: `Evidence count mismatch: narrative claims ${claimedCount}, but actual evidence has ${actualCount} records`,
          expected: claimedCount,
          actual: actualCount,
          recommendation: `Update executive summary to reflect actual evidence count of ${actualCount} or provide ${claimedCount} evidence records`
        });
      }
    }
  }

  private static validateNarrativeConsistency(
    insight: InsightData,
    evidenceRecords: EvidenceRecord[],
    issues: ValidationIssue[]
  ): void {
    const dollarMatches = [
      ...insight.executive_summary.matchAll(/\$(\d{1,3}(?:,?\d{3})*(?:\.\d+)?)\s*([KMB])?/g)
    ];

    const baseline = this.parseNumber(insight.annualized_baseline);
    const savingsAmount = this.parseNumber(insight.savings_amount);

    for (const match of dollarMatches) {
      let amount = parseFloat(match[1].replace(/,/g, ''));
      const multiplier = match[2];
      
      if (multiplier === 'K') amount *= 1000;
      else if (multiplier === 'M') amount *= 1000000;
      else if (multiplier === 'B') amount *= 1000000000;

      if (baseline !== null) {
        const baselineDiscrepancy = Math.abs(amount - baseline) / baseline;
        if (baselineDiscrepancy < 0.1 && Math.abs(amount - baseline) > baseline * 0.02) {
          issues.push({
            insightId: insight.id,
            severity: 'medium',
            category: 'narrative',
            field: 'executive_summary',
            issue: `Narrative mentions $${this.formatCurrency(amount)}, but baseline is $${this.formatCurrency(baseline)}`,
            expected: baseline,
            actual: amount,
            recommendation: 'Ensure dollar amounts in narrative match the annualized baseline exactly'
          });
        }
      }

      if (savingsAmount !== null) {
        const savingsDiscrepancy = Math.abs(amount - savingsAmount) / savingsAmount;
        if (savingsDiscrepancy < 0.1 && Math.abs(amount - savingsAmount) > savingsAmount * 0.02) {
          issues.push({
            insightId: insight.id,
            severity: 'medium',
            category: 'narrative',
            field: 'executive_summary',
            issue: `Narrative mentions $${this.formatCurrency(amount)}, but savings is $${this.formatCurrency(savingsAmount)}`,
            expected: savingsAmount,
            actual: amount,
            recommendation: 'Ensure dollar amounts in narrative match the savings amount exactly'
          });
        }
      }
    }

    const topSuppliers = evidenceRecords
      .map(r => ({
        supplier: r.supplier || 'Unknown',
        amount: this.parseNumber(r.reporting_total) || 0
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    for (const topSupplier of topSuppliers.slice(0, 5)) {
      const supplierWords = topSupplier.supplier
        .split(/[\s_-]+/)
        .filter(w => w.length > 3)
        .map(w => w.toLowerCase());

      const summaryLower = insight.executive_summary.toLowerCase();
      const isSupplierMentioned = supplierWords.some(word => summaryLower.includes(word));

      if (topSupplier.amount > (baseline || 0) * 0.05 && !isSupplierMentioned) {
        issues.push({
          insightId: insight.id,
          severity: 'low',
          category: 'narrative',
          field: 'executive_summary',
          issue: `Top supplier "${topSupplier.supplier}" ($${this.formatCurrency(topSupplier.amount)}) not mentioned in summary`,
          expected: `Mention of ${topSupplier.supplier}`,
          actual: 'Not mentioned',
          recommendation: 'Consider mentioning significant suppliers in the executive summary for context'
        });
      }
    }

    const years = evidenceRecords
      .map(r => r.year)
      .filter((y): y is number => typeof y === 'number')
      .filter((y, i, arr) => arr.indexOf(y) === i)
      .sort();

    if (years.length > 0) {
      const yearsInSummary = [...insight.executive_summary.matchAll(/20\d{2}/g)]
        .map(m => parseInt(m[0], 10));

      for (const year of years) {
        if (!yearsInSummary.includes(year)) {
          issues.push({
            insightId: insight.id,
            severity: 'medium',
            category: 'narrative',
            field: 'executive_summary',
            issue: `Evidence includes year ${year}, but not mentioned in summary`,
            expected: `Mention of ${year}`,
            actual: 'Not mentioned',
            recommendation: 'Update executive summary to reflect all years covered in evidence data'
          });
        }
      }
    }
  }

  private static validateDataQuality(
    insight: InsightData,
    evidenceRecords: EvidenceRecord[],
    issues: ValidationIssue[]
  ): void {
    const placeholders = [
      'no data found',
      'no records found',
      'n/a',
      'not available',
      'tbd',
      'to be determined',
      'placeholder'
    ];

    const summaryLower = insight.executive_summary?.toLowerCase() || '';
    for (const placeholder of placeholders) {
      if (summaryLower.includes(placeholder)) {
        issues.push({
          insightId: insight.id,
          severity: 'critical',
          category: 'data_quality',
          field: 'executive_summary',
          issue: `Placeholder text found: "${placeholder}"`,
          expected: 'Complete data',
          actual: placeholder,
          recommendation: 'Remove placeholder text and provide actual analysis'
        });
      }
    }

    if (!insight.annualized_baseline || this.parseNumber(insight.annualized_baseline) === null) {
      issues.push({
        insightId: insight.id,
        severity: 'critical',
        category: 'data_quality',
        field: 'annualized_baseline',
        issue: 'Missing or invalid annualized baseline',
        expected: 'Valid number > 0',
        actual: insight.annualized_baseline,
        recommendation: 'Populate annualized_baseline with validated baseline spend'
      });
    }

    if (!insight.savings_amount || this.parseNumber(insight.savings_amount) === null) {
      issues.push({
        insightId: insight.id,
        severity: 'critical',
        category: 'data_quality',
        field: 'savings_amount',
        issue: 'Missing or invalid savings amount',
        expected: 'Valid number > 0',
        actual: insight.savings_amount,
        recommendation: 'Populate savings_amount with calculated savings'
      });
    }

    const requiredFields = ['reporting_total', 'supplier', 'commodity'];
    let recordsWithMissingFields = 0;

    for (const record of evidenceRecords) {
      const missingFields = requiredFields.filter(field => {
        const value = record[field];
        return value === null || value === undefined || value === '';
      });

      if (missingFields.length > 0) {
        recordsWithMissingFields++;
      }
    }

    if (recordsWithMissingFields > 0) {
      const percentMissing = (recordsWithMissingFields / evidenceRecords.length) * 100;
      const severity: 'critical' | 'high' | 'medium' = 
        percentMissing > 10 ? 'critical' : percentMissing > 5 ? 'high' : 'medium';

      issues.push({
        insightId: insight.id,
        severity,
        category: 'data_quality',
        field: 'evidence_data_json',
        issue: `${recordsWithMissingFields} of ${evidenceRecords.length} evidence records missing required fields`,
        expected: 'All records with reporting_total, supplier, and commodity',
        actual: `${percentMissing.toFixed(1)}% incomplete`,
        recommendation: 'Ensure all evidence records have complete data for required fields'
      });
    }
  }

  private static validateMethodology(
    insight: InsightData,
    issues: ValidationIssue[]
  ): void {
    if (!insight.calculation_methodology) {
      issues.push({
        insightId: insight.id,
        severity: 'high',
        category: 'methodology',
        field: 'calculation_methodology',
        issue: 'Missing calculation methodology',
        expected: 'Detailed methodology explaining calculations',
        actual: null,
        recommendation: 'Add calculation_methodology documenting how baseline and savings were calculated'
      });
      return;
    }

    const methodology = typeof insight.calculation_methodology === 'string'
      ? insight.calculation_methodology
      : JSON.stringify(insight.calculation_methodology);

    const baseline = this.parseNumber(insight.annualized_baseline);
    const savingsAmount = this.parseNumber(insight.savings_amount);

    if (baseline !== null) {
      const baselineInMethodology = [...methodology.matchAll(/\$?(\d{1,3}(?:,?\d{3})*(?:\.\d+)?)\s*([KMB])?/g)]
        .map(match => {
          let amount = parseFloat(match[1].replace(/,/g, ''));
          const multiplier = match[2];
          if (multiplier === 'K') amount *= 1000;
          else if (multiplier === 'M') amount *= 1000000;
          else if (multiplier === 'B') amount *= 1000000000;
          return amount;
        })
        .find(amount => Math.abs(amount - baseline) / baseline < 0.1);

      if (!baselineInMethodology) {
        issues.push({
          insightId: insight.id,
          severity: 'medium',
          category: 'methodology',
          field: 'calculation_methodology',
          issue: 'Methodology does not reference the baseline amount',
          expected: `Reference to $${this.formatCurrency(baseline)}`,
          actual: 'No matching amount found',
          recommendation: 'Update methodology to clearly reference the baseline spend amount'
        });
      }
    }

    if (savingsAmount !== null) {
      const savingsInMethodology = [...methodology.matchAll(/\$?(\d{1,3}(?:,?\d{3})*(?:\.\d+)?)\s*([KMB])?/g)]
        .map(match => {
          let amount = parseFloat(match[1].replace(/,/g, ''));
          const multiplier = match[2];
          if (multiplier === 'K') amount *= 1000;
          else if (multiplier === 'M') amount *= 1000000;
          else if (multiplier === 'B') amount *= 1000000000;
          return amount;
        })
        .find(amount => Math.abs(amount - savingsAmount) / savingsAmount < 0.1);

      if (!savingsInMethodology) {
        issues.push({
          insightId: insight.id,
          severity: 'medium',
          category: 'methodology',
          field: 'calculation_methodology',
          issue: 'Methodology does not reference the savings amount',
          expected: `Reference to $${this.formatCurrency(savingsAmount)}`,
          actual: 'No matching amount found',
          recommendation: 'Update methodology to clearly reference the calculated savings amount'
        });
      }
    }
  }

  private static parseNumber(value: any): number | null {
    if (value === null || value === undefined) return null;
    
    if (typeof value === 'number') return value;
    
    if (typeof value === 'string') {
      const cleaned = value.replace(/[$,]/g, '');
      const parsed = parseFloat(cleaned);
      return isNaN(parsed) ? null : parsed;
    }
    
    return null;
  }

  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `${(amount / 1000).toFixed(1)}K`;
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }

  private static generateSummary(issues: ValidationIssue[], passed: boolean): string {
    if (passed) {
      return 'All validation checks passed. Insight meets CFO-grade accuracy standards.';
    }

    const criticalCount = issues.filter(i => i.severity === 'critical').length;
    const highCount = issues.filter(i => i.severity === 'high').length;
    const mediumCount = issues.filter(i => i.severity === 'medium').length;
    const lowCount = issues.filter(i => i.severity === 'low').length;

    const parts = [];
    if (criticalCount > 0) parts.push(`${criticalCount} critical`);
    if (highCount > 0) parts.push(`${highCount} high`);
    if (mediumCount > 0) parts.push(`${mediumCount} medium`);
    if (lowCount > 0) parts.push(`${lowCount} low`);

    const issuesByCategory = issues.reduce((acc, issue) => {
      acc[issue.category] = (acc[issue.category] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const categoryParts = Object.entries(issuesByCategory)
      .map(([cat, count]) => `${count} ${cat}`)
      .join(', ');

    return `Validation failed with ${parts.join(', ')} severity issues across ${categoryParts}. Review and address issues before approval.`;
  }
}

export async function validateInsight(insightId: number): Promise<ValidationReport> {
  return InsightValidator.validateInsight(insightId);
}

export async function validateAllInsights(): Promise<ValidationReport[]> {
  return InsightValidator.validateAllInsights();
}
