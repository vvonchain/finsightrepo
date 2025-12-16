import { Database } from '../database';

export interface RecalculationResult {
  insightId: number;
  title: string;
  oldBaseline: number;
  newBaseline: number;
  oldSavings: number;
  newSavings: number;
  oldSavingsPercentage: number;
  newSavingsPercentage: number;
  evidenceTotal: number;
  evidenceCount: number;
  yearsSpanned: number[];
  recalculationMethod: string;
  baselineDiscrepancy: number;
  baselineDiscrepancyPercent: number;
  executiveSummaryUpdated: boolean;
  changes: string[];
  warnings: string[];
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

export class InsightRecalculator {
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
    if (amount >= 1000000000) {
      return `${(amount / 1000000000).toFixed(1)}B`;
    } else if (amount >= 1000000) {
      return `${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `${(amount / 1000).toFixed(1)}K`;
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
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

  private static calculateBaselineFromEvidence(
    evidenceRecords: EvidenceRecord[]
  ): { baseline: number; method: string; yearsSpanned: number[] } {
    if (evidenceRecords.length === 0) {
      return { baseline: 0, method: 'no_evidence', yearsSpanned: [] };
    }

    const sumReportingTotal = evidenceRecords.reduce((sum, record) => {
      const amount = this.parseNumber(record.reporting_total);
      return sum + (amount || 0);
    }, 0);

    const years = evidenceRecords
      .map(r => r.year)
      .filter((y): y is number => typeof y === 'number' && y > 0)
      .filter((y, i, arr) => arr.indexOf(y) === i)
      .sort();

    if (years.length === 0) {
      return {
        baseline: Math.round(sumReportingTotal * 100) / 100,
        method: 'sum_total_no_year_info',
        yearsSpanned: []
      };
    }

    const uniqueYearsCount = years.length;
    const annualizedBaseline = Math.round((sumReportingTotal / uniqueYearsCount) * 100) / 100;

    if (years.length === 1) {
      return {
        baseline: annualizedBaseline,
        method: `single_year_${years[0]}_total`,
        yearsSpanned: years
      };
    }

    const yearRange = `${years[0]}-${years[years.length - 1]}`;
    return {
      baseline: annualizedBaseline,
      method: `annualized_average_across_${uniqueYearsCount}_years_${yearRange}`,
      yearsSpanned: years
    };
  }

  private static updateExecutiveSummary(
    executiveSummary: string,
    oldBaseline: number,
    newBaseline: number,
    oldSavings: number,
    newSavings: number
  ): { updatedSummary: string; changes: string[] } {
    let updatedSummary = executiveSummary;
    const changes: string[] = [];

    const dollarRegex = /\$(\d{1,3}(?:,?\d{3})*(?:\.\d+)?)\s*([KMB])?/g;
    let match;
    const replacements: { old: string; new: string; position: number }[] = [];

    while ((match = dollarRegex.exec(executiveSummary)) !== null) {
      let amount = parseFloat(match[1].replace(/,/g, ''));
      const multiplier = match[2];
      
      if (multiplier === 'K') amount *= 1000;
      else if (multiplier === 'M') amount *= 1000000;
      else if (multiplier === 'B') amount *= 1000000000;

      const baselineDiscrepancy = Math.abs(amount - oldBaseline) / Math.max(oldBaseline, 1);
      if (baselineDiscrepancy < 0.15 && Math.abs(amount - oldBaseline) > oldBaseline * 0.02) {
        const newFormatted = this.formatCurrency(newBaseline);
        replacements.push({
          old: match[0],
          new: `$${newFormatted}`,
          position: match.index
        });
        changes.push(`Baseline: ${match[0]} → $${newFormatted}`);
      }

      const savingsDiscrepancy = Math.abs(amount - oldSavings) / Math.max(oldSavings, 1);
      if (savingsDiscrepancy < 0.15 && Math.abs(amount - oldSavings) > oldSavings * 0.02) {
        const newFormatted = this.formatCurrency(newSavings);
        replacements.push({
          old: match[0],
          new: `$${newFormatted}`,
          position: match.index
        });
        changes.push(`Savings: ${match[0]} → $${newFormatted}`);
      }
    }

    replacements.sort((a, b) => b.position - a.position);
    for (const replacement of replacements) {
      const before = updatedSummary.substring(0, replacement.position);
      const after = updatedSummary.substring(replacement.position + replacement.old.length);
      updatedSummary = before + replacement.new + after;
    }

    return { updatedSummary, changes };
  }

  static async recalculateInsightBaseline(
    insightId: number,
    dryRun: boolean = false
  ): Promise<RecalculationResult> {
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
        throw new Error(`Insight ${insightId} not found`);
      }

      const insight = result.rows[0] as InsightData;
      const evidenceRecords = this.parseEvidenceData(insight.evidence_data_json);

      const oldBaseline = this.parseNumber(insight.annualized_baseline) || 0;
      const oldSavings = this.parseNumber(insight.savings_amount) || 0;
      const oldSavingsPercentage = this.parseNumber(insight.savings_percentage) || 0;

      const { baseline: newBaseline, method, yearsSpanned } = 
        this.calculateBaselineFromEvidence(evidenceRecords);

      const evidenceTotal = evidenceRecords.reduce((sum, record) => {
        return sum + (this.parseNumber(record.reporting_total) || 0);
      }, 0);

      let newSavings = oldSavings;
      let newSavingsPercentage = oldSavingsPercentage;
      const warnings: string[] = [];

      if (oldSavingsPercentage > 0 && oldSavingsPercentage <= 100) {
        newSavings = Math.round(newBaseline * (oldSavingsPercentage / 100) * 100) / 100;
      } else if (oldSavings > 0 && newBaseline > 0) {
        newSavingsPercentage = Math.round((oldSavings / newBaseline) * 10000) / 100;
        
        if (newSavingsPercentage > 100) {
          warnings.push(`Recalculated savings percentage (${newSavingsPercentage.toFixed(2)}%) exceeds 100%. Using old savings amount.`);
          newSavingsPercentage = oldSavingsPercentage;
          newSavings = oldSavings;
        } else {
          newSavings = Math.round(newBaseline * (newSavingsPercentage / 100) * 100) / 100;
        }
      }

      const { updatedSummary, changes: summaryChanges } = this.updateExecutiveSummary(
        insight.executive_summary,
        oldBaseline,
        newBaseline,
        oldSavings,
        newSavings
      );

      const baselineDiscrepancy = Math.abs(newBaseline - oldBaseline);
      const baselineDiscrepancyPercent = oldBaseline > 0 
        ? (baselineDiscrepancy / oldBaseline) * 100 
        : 0;

      const changes: string[] = [];
      
      if (Math.abs(newBaseline - oldBaseline) > 0.01) {
        changes.push(`Baseline: $${this.formatCurrency(oldBaseline)} → $${this.formatCurrency(newBaseline)}`);
      }
      
      if (Math.abs(newSavings - oldSavings) > 0.01) {
        changes.push(`Savings: $${this.formatCurrency(oldSavings)} → $${this.formatCurrency(newSavings)}`);
      }
      
      if (Math.abs(newSavingsPercentage - oldSavingsPercentage) > 0.01) {
        changes.push(`Savings %: ${oldSavingsPercentage.toFixed(2)}% → ${newSavingsPercentage.toFixed(2)}%`);
      }

      changes.push(...summaryChanges);

      if (!dryRun && (changes.length > 0 || summaryChanges.length > 0)) {
        await client.query(
          `UPDATE ai_insights
           SET annualized_baseline = $1,
               savings_amount = $2,
               savings_percentage = $3,
               executive_summary = $4,
               updated_at = NOW()
           WHERE id = $5`,
          [newBaseline, newSavings, newSavingsPercentage, updatedSummary, insightId]
        );
      }

      return {
        insightId: insight.id,
        title: insight.title,
        oldBaseline,
        newBaseline,
        oldSavings,
        newSavings,
        oldSavingsPercentage,
        newSavingsPercentage,
        evidenceTotal,
        evidenceCount: evidenceRecords.length,
        yearsSpanned,
        recalculationMethod: method,
        baselineDiscrepancy,
        baselineDiscrepancyPercent,
        executiveSummaryUpdated: summaryChanges.length > 0,
        changes,
        warnings
      };

    } finally {
      client.release();
    }
  }

  static async recalculateAllInsights(
    dryRun: boolean = false
  ): Promise<RecalculationResult[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id FROM ai_insights ORDER BY id`
      );

      const results: RecalculationResult[] = [];
      
      for (const row of result.rows) {
        try {
          const recalcResult = await this.recalculateInsightBaseline(row.id, dryRun);
          results.push(recalcResult);
        } catch (error: any) {
          console.error(`Error recalculating insight ${row.id}:`, error.message);
          results.push({
            insightId: row.id,
            title: 'ERROR',
            oldBaseline: 0,
            newBaseline: 0,
            oldSavings: 0,
            newSavings: 0,
            oldSavingsPercentage: 0,
            newSavingsPercentage: 0,
            evidenceTotal: 0,
            evidenceCount: 0,
            yearsSpanned: [],
            recalculationMethod: 'error',
            baselineDiscrepancy: 0,
            baselineDiscrepancyPercent: 0,
            executiveSummaryUpdated: false,
            changes: [],
            warnings: [`Error: ${error.message}`]
          });
        }
      }

      return results;
      
    } finally {
      client.release();
    }
  }

  static generateReport(results: RecalculationResult[]): string {
    const totalInsights = results.length;
    const insightsWithChanges = results.filter(r => r.changes.length > 0).length;
    const insightsWithErrors = results.filter(r => r.warnings.some(w => w.startsWith('Error:'))).length;
    
    const totalOldBaseline = results.reduce((sum, r) => sum + r.oldBaseline, 0);
    const totalNewBaseline = results.reduce((sum, r) => sum + r.newBaseline, 0);
    const totalOldSavings = results.reduce((sum, r) => sum + r.oldSavings, 0);
    const totalNewSavings = results.reduce((sum, r) => sum + r.newSavings, 0);

    const largestDiscrepancies = [...results]
      .filter(r => r.baselineDiscrepancyPercent > 0)
      .sort((a, b) => b.baselineDiscrepancyPercent - a.baselineDiscrepancyPercent)
      .slice(0, 10);

    let report = '\n';
    report += '═══════════════════════════════════════════════════════════════════\n';
    report += '                 INSIGHT RECALCULATION REPORT                      \n';
    report += '═══════════════════════════════════════════════════════════════════\n\n';

    report += '📊 SUMMARY\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    report += `Total Insights Processed:    ${totalInsights}\n`;
    report += `Insights with Changes:       ${insightsWithChanges} (${((insightsWithChanges/totalInsights)*100).toFixed(1)}%)\n`;
    report += `Insights with Errors:        ${insightsWithErrors}\n\n`;

    report += '💰 FINANCIAL IMPACT\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    report += `Old Total Baseline:          $${this.formatCurrency(totalOldBaseline)}\n`;
    report += `New Total Baseline:          $${this.formatCurrency(totalNewBaseline)}\n`;
    report += `Baseline Adjustment:         $${this.formatCurrency(totalNewBaseline - totalOldBaseline)} (${((totalNewBaseline - totalOldBaseline)/totalOldBaseline * 100).toFixed(2)}%)\n\n`;
    report += `Old Total Savings:           $${this.formatCurrency(totalOldSavings)}\n`;
    report += `New Total Savings:           $${this.formatCurrency(totalNewSavings)}\n`;
    report += `Savings Adjustment:          $${this.formatCurrency(totalNewSavings - totalOldSavings)} (${((totalNewSavings - totalOldSavings)/totalOldSavings * 100).toFixed(2)}%)\n\n`;

    if (largestDiscrepancies.length > 0) {
      report += '⚠️  TOP 10 LARGEST BASELINE DISCREPANCIES\n';
      report += '─────────────────────────────────────────────────────────────────\n';
      largestDiscrepancies.forEach((r, i) => {
        report += `${i + 1}. Insight #${r.insightId}: ${r.title.substring(0, 50)}...\n`;
        report += `   Old: $${this.formatCurrency(r.oldBaseline)} → New: $${this.formatCurrency(r.newBaseline)}\n`;
        report += `   Discrepancy: ${r.baselineDiscrepancyPercent.toFixed(2)}% | Method: ${r.recalculationMethod}\n`;
        report += `   Evidence: ${r.evidenceCount} records, Years: ${r.yearsSpanned.join(', ')}\n\n`;
      });
    }

    report += '📋 DETAILED CHANGES\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    
    results.forEach(r => {
      if (r.changes.length > 0 || r.warnings.length > 0) {
        report += `\nInsight #${r.insightId}: ${r.title}\n`;
        
        if (r.changes.length > 0) {
          report += `  Changes:\n`;
          r.changes.forEach(change => {
            report += `    • ${change}\n`;
          });
        }
        
        if (r.warnings.length > 0) {
          report += `  Warnings:\n`;
          r.warnings.forEach(warning => {
            report += `    ⚠️  ${warning}\n`;
          });
        }
        
        report += `  Method: ${r.recalculationMethod}\n`;
        report += `  Evidence: ${r.evidenceCount} records spanning years: ${r.yearsSpanned.join(', ') || 'N/A'}\n`;
      }
    });

    report += '\n═══════════════════════════════════════════════════════════════════\n';
    report += '                        END OF REPORT                              \n';
    report += '═══════════════════════════════════════════════════════════════════\n';

    return report;
  }
}

export async function recalculateInsightBaseline(
  insightId: number,
  dryRun: boolean = false
): Promise<RecalculationResult> {
  return InsightRecalculator.recalculateInsightBaseline(insightId, dryRun);
}

export async function recalculateAllInsights(
  dryRun: boolean = false
): Promise<RecalculationResult[]> {
  return InsightRecalculator.recalculateAllInsights(dryRun);
}
