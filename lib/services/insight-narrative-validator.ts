/**
 * Validates that narrative claims match actual evidence data
 * Returns validation result with details about any discrepancies
 */

export interface ValidationResult {
  valid: boolean;
  discrepancies: string[];
  warnings: string[];
  evidenceTotal: number;
  narrativeTotals: number[];
  baseline: number;
  tolerancePct: number;
}

export class InsightNarrativeValidator {
  private readonly TOLERANCE_PCT = 1; // 1% tolerance for rounding
  
  /**
   * Extract all dollar amounts from text
   * Matches patterns: $2.18M, $13.6M, $407K, $1,234,567
   */
  private extractDollarAmounts(text: string): number[] {
    const amounts: number[] = [];
    
    // Match $X.XXM format
    const millionPattern = /\$(\d+\.?\d*)[Mm]/g;
    for (const match of text.matchAll(millionPattern)) {
      amounts.push(parseFloat(match[1]) * 1_000_000);
    }
    
    // Match $XXXK format
    const thousandPattern = /\$(\d+\.?\d*)[Kk]/g;
    for (const match of text.matchAll(thousandPattern)) {
      amounts.push(parseFloat(match[1]) * 1_000);
    }
    
    // Match $X,XXX,XXX format
    const commaPattern = /\$(\d{1,3}(?:,\d{3})+)/g;
    for (const match of text.matchAll(commaPattern)) {
      amounts.push(parseFloat(match[1].replace(/,/g, '')));
    }
    
    return amounts;
  }
  
  /**
   * Calculate total evidence spend from evidence data
   */
  private calculateEvidenceTotal(evidenceData: any[]): number {
    return evidenceData
      .filter((row: any) => row.fiscal_year !== 2025 && !row._summary_row)
      .reduce((sum: number, row: any) => {
        const amount = row.reporting_total || row.amount || row.total_spend || 0;
        return sum + Number(amount);
      }, 0);
  }
  
  /**
   * Validate an insight's narrative against its evidence
   */
  public validate(insight: {
    executive_summary: string;
    evidence_data_json: any;
    annualized_baseline: number;
  }): ValidationResult {
    const discrepancies: string[] = [];
    const warnings: string[] = [];
    
    // Parse evidence data
    let evidenceData = [];
    if (typeof insight.evidence_data_json === 'string') {
      try {
        evidenceData = JSON.parse(insight.evidence_data_json);
      } catch (e) {
        evidenceData = [];
      }
    } else if (Array.isArray(insight.evidence_data_json)) {
      evidenceData = insight.evidence_data_json;
    }
    
    // Calculate actual evidence total
    const evidenceTotal = this.calculateEvidenceTotal(evidenceData);
    
    // Extract narrative claims
    const narrativeTotals = this.extractDollarAmounts(insight.executive_summary || '');
    
    // Calculate fiscal years
    const fiscalYears = new Set(
      evidenceData
        .filter((row: any) => row.fiscal_year && row.fiscal_year !== 2025)
        .map((row: any) => row.fiscal_year)
    );
    const yearCount = fiscalYears.size || 1;
    
    // Expected values
    const expectedAnnualized = evidenceTotal / yearCount;
    const baseline = Number(insight.annualized_baseline) || 0;
    
    // Note: We don't validate baseline calculation here because:
    // 1. Baseline can be calculated using different methodologies (average, median, etc.)
    // 2. Some insights may use FY2024-only baseline vs multi-year average
    // 3. The critical validation is narrative totals vs evidence totals
    // We focus on narrative-evidence consistency instead
    
    // Validate narrative totals
    if (narrativeTotals.length === 0) {
      warnings.push('No dollar amounts found in narrative');
    } else if (evidenceTotal > 0 && baseline > 0) {
      // Check if narrative cites either total evidence OR annualized baseline
      const citesTotalEvidence = narrativeTotals.some(amt => {
        const diff = Math.abs(amt - evidenceTotal);
        return (diff / evidenceTotal) * 100 <= this.TOLERANCE_PCT;
      });
      
      const citesAnnualized = narrativeTotals.some(amt => {
        const diff = Math.abs(amt - baseline);
        return (diff / baseline) * 100 <= this.TOLERANCE_PCT;
      });
      
      if (!citesTotalEvidence && !citesAnnualized) {
        discrepancies.push(
          `Narrative totals ${narrativeTotals.map(n => `$${(n/1000000).toFixed(2)}M`).join(', ')} ` +
          `don't match evidence total ($${(evidenceTotal/1000000).toFixed(2)}M) or ` +
          `annualized baseline ($${(baseline/1000000).toFixed(2)}M)`
        );
      }
      
      // Verify narrative provides context (should include "FY20XX" and "annualized" or "across")
      const hasYearContext = /FY\d{4}/i.test(insight.executive_summary);
      const hasAnnualizedContext = /annualized/i.test(insight.executive_summary);
      const hasRangeContext = /across|over|spanning/i.test(insight.executive_summary);
      
      if (!hasYearContext) {
        warnings.push('Narrative missing fiscal year context');
      }
      
      if (citesTotalEvidence && !hasAnnualizedContext && yearCount > 1) {
        warnings.push('Narrative cites total spend but missing annualized context for multi-year data');
      }
    }
    
    return {
      valid: discrepancies.length === 0,
      discrepancies,
      warnings,
      evidenceTotal,
      narrativeTotals,
      baseline,
      tolerancePct: this.TOLERANCE_PCT
    };
  }
}
