/**
 * Phase 3 Quality Gate System
 * 
 * Validates insights before they're saved to prevent regression.
 * All insights must pass CFO-grade standards before being persisted.
 */

export interface QualityGateResult {
  passed: boolean;
  score: number;
  issues: QualityIssue[];
  warnings: string[];
}

export interface QualityIssue {
  field: string;
  issue: string;
  severity: 'critical' | 'major' | 'minor';
  details?: string;
}

export class InsightQualityGate {
  /**
   * Validates an insight against all CFO-grade standards
   */
  static validate(insight: {
    impact?: string;
    savings_amount?: number | string;
    evidence_tables?: any[];
    calculation_methodology?: string;
  }): QualityGateResult {
    const issues: QualityIssue[] = [];
    const warnings: string[] = [];
    let score = 100;

    // 1. Range Compliance Check
    const impactText = insight.impact || '';
    const hasRange = /\$(\d+(?:\.\d+)?)\s*([KMB])?[-–to]+\s*\$(\d+(?:\.\d+)?)\s*([KMB])?/i.test(impactText);
    
    if (!hasRange && insight.savings_amount) {
      issues.push({
        field: 'impact',
        issue: 'Missing savings range - must use $X-$Y format instead of single number',
        severity: 'critical',
        details: 'CFO-grade insights require ranges to reflect estimation uncertainty'
      });
      score -= 25;
    }

    // 2. Executive Summary Structure Check
    const summarySection = this.extractSection(impactText, 'Executive Summary');
    if (summarySection) {
      const hasBullets = /^[\s]*[-•]\s+/m.test(summarySection);
      if (!hasBullets) {
        issues.push({
          field: 'impact',
          issue: 'Executive Summary must use bullet points',
          severity: 'major',
          details: 'Summary should start with bullets, not paragraphs'
        });
        score -= 15;
      }

      // Financial impact should NOT be in summary bullets
      const summaryHasDollar = /\$\d+/.test(summarySection.split('\n').slice(0, 5).join('\n'));
      if (summaryHasDollar) {
        warnings.push('Executive Summary contains dollar amounts - should be moved to Financial Impact section');
        score -= 5;
      }
    } else {
      issues.push({
        field: 'impact',
        issue: 'Missing Executive Summary section',
        severity: 'critical'
      });
      score -= 25;
    }

    // 3. Evidence Justification Check
    const methodologyText = insight.calculation_methodology || '';
    const hasWhy = /\b(why|justification|selected because|included to|represents)\b/i.test(methodologyText);
    
    if (!hasWhy) {
      issues.push({
        field: 'calculation_methodology',
        issue: 'Missing WHY justification for evidence selection',
        severity: 'major',
        details: 'Must explain WHY specific records are needed for calculation'
      });
      score -= 15;
    }

    // 4. Evidence Table Presence Check
    if (!insight.evidence_tables || insight.evidence_tables.length === 0) {
      issues.push({
        field: 'evidence_tables',
        issue: 'No evidence tables provided',
        severity: 'critical',
        details: 'All savings claims must be backed by data'
      });
      score -= 25;
    }

    // 5. Calculation Methodology Check
    if (!insight.calculation_methodology || insight.calculation_methodology.length < 50) {
      issues.push({
        field: 'calculation_methodology',
        issue: 'Calculation methodology too brief or missing',
        severity: 'major',
        details: 'Must provide detailed step-by-step calculation explanation'
      });
      score -= 15;
    }

    // 6. Temporal Accuracy Check
    const has2025Language = /through\s+(Q[1-4]\s+)?2025/i.test(impactText);
    const currentYear = new Date().getFullYear();
    
    if (currentYear === 2025 && !has2025Language) {
      warnings.push('2025 data should include "Through Q2 2025" or similar temporal qualifier');
      score -= 5;
    }

    // 7. Neutral Language Check
    const assumptiveLanguage = /(will save|guaranteed|definitely|certainly|must|should)\s+\$/i.test(impactText);
    if (assumptiveLanguage) {
      issues.push({
        field: 'impact',
        issue: 'Contains assumptive language instead of neutral estimates',
        severity: 'major',
        details: 'Use "estimated", "potential", "projected" instead of "will", "guaranteed", etc.'
      });
      score -= 15;
    }

    const passed = issues.filter(i => i.severity === 'critical').length === 0;

    return {
      passed,
      score: Math.max(0, score),
      issues,
      warnings
    };
  }

  /**
   * Validates savings amount matches narrative range
   */
  static validateSavingsAmount(
    savingsAmount: number,
    impactText: string
  ): { valid: boolean; reason?: string } {
    const rangeMatch = impactText.match(/\$(\d+(?:\.\d+)?)\s*([KMB])?[-–to]+\s*\$(\d+(?:\.\d+)?)\s*([KMB])?/i);
    
    if (!rangeMatch) {
      return { valid: false, reason: 'No savings range found in narrative' };
    }

    let lowAmount = parseFloat(rangeMatch[1]);
    const lowUnit = rangeMatch[2]?.toUpperCase();
    let highAmount = parseFloat(rangeMatch[3]);
    const highUnit = rangeMatch[4]?.toUpperCase();
    
    if (lowUnit === 'K') lowAmount *= 1000;
    else if (lowUnit === 'M') lowAmount *= 1000000;
    else if (lowUnit === 'B') lowAmount *= 1000000000;
    
    if (highUnit === 'K') highAmount *= 1000;
    else if (highUnit === 'M') highAmount *= 1000000;
    else if (highUnit === 'B') highAmount *= 1000000000;
    
    const midpoint = (lowAmount + highAmount) / 2;
    const tolerance = (highAmount - lowAmount) / 2 * 1.2;
    
    if (Math.abs(savingsAmount - midpoint) > tolerance) {
      return {
        valid: false,
        reason: `Database amount $${savingsAmount} not within range $${lowAmount}-$${highAmount}`
      };
    }

    return { valid: true };
  }

  /**
   * Extract a specific section from markdown text
   */
  private static extractSection(text: string, sectionName: string): string | null {
    const regex = new RegExp(`##\\s*${sectionName}\\s*\n([^#]+)`, 'i');
    const match = text.match(regex);
    return match ? match[1].trim() : null;
  }

  /**
   * Generate human-readable quality report
   */
  static generateReport(result: QualityGateResult): string {
    let report = `Quality Score: ${result.score}/100 ${result.passed ? '✅' : '🔴'}\n\n`;
    
    if (result.issues.length > 0) {
      report += 'Issues:\n';
      result.issues.forEach((issue, i) => {
        const icon = issue.severity === 'critical' ? '🔴' : issue.severity === 'major' ? '🟡' : '🟢';
        report += `${i + 1}. ${icon} [${issue.field}] ${issue.issue}\n`;
        if (issue.details) {
          report += `   ${issue.details}\n`;
        }
      });
      report += '\n';
    }

    if (result.warnings.length > 0) {
      report += 'Warnings:\n';
      result.warnings.forEach((warning, i) => {
        report += `${i + 1}. ⚠️  ${warning}\n`;
      });
    }

    return report;
  }
}
