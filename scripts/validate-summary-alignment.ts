/**
 * Deep Dive Summary Validation Script
 * 
 * Validates that all 20 insights have deep_dive_summary narratives that match:
 * - Recalculated annualized_baseline
 * - Correct filtered_transaction_count
 * - Accurate savings_amount (baseline × savings_percentage)
 * - Correct HFM entities and cost groups
 * - Correct time periods
 */

import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

interface Insight {
  id: number;
  title: string;
  deep_dive_summary: string | null;
  annualized_baseline: number | null;
  savings_amount: number | null;
  savings_percentage: number | null;
  filtered_transaction_count: number | null;
  hfm_entity: string | null;
  hfm_cost_groups: string[] | null;
  hfm_entities: any;
  time_period_years: any;
  baseline_time_period: string | null;
  use_average_baseline: boolean | null;
}

interface ValidationIssue {
  type: 'baseline_mismatch' | 'savings_mismatch' | 'transaction_count_mismatch' | 'hfm_mismatch' | 'time_period_mismatch' | 'missing_summary';
  severity: 'critical' | 'high' | 'medium' | 'low';
  message: string;
  expected: any;
  found: any;
}

interface NumericalComparison {
  extractedValue: number;
  databaseValue: number;
  difference: number;
  percentageDifference: number;
  passed: boolean;
  fieldName: string;
  contextSnippet?: string;
  semanticKeyword?: string;
}

interface SemanticExtraction {
  value: number | null;
  contextSnippet: string | null;
  matchedKeyword: string | null;
  position: number;
}

interface ValidationResult {
  insightId: number;
  title: string;
  passed: boolean;
  issues: ValidationIssue[];
  summary: {
    baseline: number | null;
    savings: number | null;
    savingsPercentage: number | null;
    transactionCount: number | null;
  };
  extracted: {
    dollarAmounts: number[];
    transactionCounts: number[];
    mentionsHFM: boolean;
    mentionsTimePeriod: boolean;
  };
  semanticExtractions: {
    baseline: SemanticExtraction | null;
    savings: SemanticExtraction | null;
    transactionCount: SemanticExtraction | null;
  };
  numericalComparisons: NumericalComparison[];
  distinctValueCheck: {
    passed: boolean;
    duplicateValues: number[];
  };
}

/**
 * Extract dollar amounts from text
 * Supports formats: $1.23M, $1,234,567, $1.2K, $123K, $1.2 million
 */
function extractDollarAmounts(text: string): number[] {
  if (!text) return [];
  
  const amounts: number[] = [];
  const seen = new Set<number>(); // Deduplicate amounts
  
  // Match $X.XX million / $X million format
  const millionWordMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*million/gi);
  for (const match of millionWordMatches) {
    const amount = parseFloat(match[1]) * 1000000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  // Match $X.XXM format
  const millionMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*M(?!illion)/gi);
  for (const match of millionMatches) {
    const amount = parseFloat(match[1]) * 1000000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  // Match $X.XX thousand / $X thousand format
  const thousandWordMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*thousand/gi);
  for (const match of thousandWordMatches) {
    const amount = parseFloat(match[1]) * 1000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  // Match $XXXK format
  const thousandMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*K(?!illion)/gi);
  for (const match of thousandMatches) {
    const amount = parseFloat(match[1]) * 1000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  // Match $X,XXX,XXX format
  const commaMatches = text.matchAll(/\$(\d{1,3}(?:,\d{3})+)/g);
  for (const match of commaMatches) {
    const amount = parseFloat(match[1].replace(/,/g, ''));
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  // Match $XXXX format (no commas, no suffix, at least 4 digits)
  const plainMatches = text.matchAll(/\$(\d{4,})(?![,\d])/g);
  for (const match of plainMatches) {
    const amount = parseFloat(match[1]);
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  return amounts;
}

/**
 * Extract transaction counts from text
 * Matches patterns like "489 transactions", "10,175 transactions", etc.
 */
function extractTransactionCounts(text: string): number[] {
  if (!text) return [];
  
  const counts: number[] = [];
  
  // Match "X,XXX transactions" or "X transactions"
  const matches = text.matchAll(/(\d{1,3}(?:,\d{3})*)\s+(?:transaction|record|invoice|line item|PO)/gi);
  for (const match of matches) {
    counts.push(parseInt(match[1].replace(/,/g, '')));
  }
  
  return counts;
}

/**
 * SEMANTIC EXTRACTION: Find dollar amount near "baseline" keywords
 * Returns null if not found near keyword (no fallback to best match)
 */
function extractBaselineWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const baselineKeywords = [
    'baseline spend',
    'baseline',
    'total spend',
    'annual spend',
    'fy2024 spend',
    'fy2023 spend',
    'fy 2024 spend',
    'fy 2023 spend'
  ];
  
  const CONTEXT_WINDOW = 25; // SMALLER window (±25 chars) to prevent overlaps
  
  for (const keyword of baselineKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      // Extract context window around keyword (smaller to prevent overlaps)
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + CONTEXT_WINDOW);
      const contextSnippet = text.substring(start, end);
      
      // Look for dollar amounts in this context
      const dollarAmounts = extractDollarAmounts(contextSnippet);
      
      if (dollarAmounts.length > 0) {
        // Return first (closest) match
        return {
          value: dollarAmounts[0],
          contextSnippet,
          matchedKeyword: keyword,
          position: keywordIndex
        };
      }
    }
  }
  
  return null;
}

/**
 * SEMANTIC EXTRACTION: Find dollar amount near "savings" keywords
 * Returns null if not found near keyword (no fallback to best match)
 */
function extractSavingsWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const savingsKeywords = [
    'potential savings',
    'annual savings',
    'savings opportunity',
    'savings',
    'cost reduction',
    'opportunity',
    'save'
  ];
  
  const CONTEXT_WINDOW = 25; // SMALLER window (±25 chars) to prevent overlaps
  
  for (const keyword of savingsKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      // Extract context window around keyword (smaller to prevent overlaps)
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + CONTEXT_WINDOW);
      const contextSnippet = text.substring(start, end);
      
      // Look for dollar amounts in this context
      const dollarAmounts = extractDollarAmounts(contextSnippet);
      
      if (dollarAmounts.length > 0) {
        // Return first (closest) match
        return {
          value: dollarAmounts[0],
          contextSnippet,
          matchedKeyword: keyword,
          position: keywordIndex
        };
      }
    }
  }
  
  return null;
}

/**
 * SEMANTIC EXTRACTION: Find transaction count near "transaction" keywords
 * Returns null if not found near keyword (no fallback to best match)
 */
function extractTransactionCountWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const transactionKeywords = [
    'transactions',
    'transaction',
    'records',
    'invoices'
  ];
  
  const CONTEXT_WINDOW = 30; // characters before keyword (number usually comes before)
  
  for (const keyword of transactionKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      // Extract context window before keyword (where number usually appears)
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + 10);
      const contextSnippet = text.substring(start, end);
      
      // Look for transaction counts in this context
      const transactionCounts = extractTransactionCounts(contextSnippet);
      
      if (transactionCounts.length > 0) {
        // Return first (closest) match
        return {
          value: transactionCounts[0],
          contextSnippet,
          matchedKeyword: keyword,
          position: keywordIndex
        };
      }
    }
  }
  
  return null;
}

/**
 * Check for distinct values (no reuse of same number for different fields)
 */
function checkDistinctValues(
  baseline: SemanticExtraction | null,
  savings: SemanticExtraction | null,
  transactionCount: SemanticExtraction | null
): { passed: boolean; duplicateValues: number[] } {
  const values: number[] = [];
  const duplicates: number[] = [];
  
  if (baseline?.value !== null && baseline?.value !== undefined) {
    values.push(baseline.value);
  }
  
  if (savings?.value !== null && savings?.value !== undefined) {
    if (values.includes(savings.value)) {
      duplicates.push(savings.value);
    }
    values.push(savings.value);
  }
  
  if (transactionCount?.value !== null && transactionCount?.value !== undefined) {
    if (values.includes(transactionCount.value)) {
      duplicates.push(transactionCount.value);
    }
    values.push(transactionCount.value);
  }
  
  return {
    passed: duplicates.length === 0,
    duplicateValues: duplicates
  };
}

/**
 * Check if text mentions HFM entities or cost groups
 */
function mentionsHFM(text: string, hfmEntity: string | null, hfmEntities: any, hfmCostGroups: string[] | null): boolean {
  if (!text) return false;
  
  const lowerText = text.toLowerCase();
  
  // Check for HFM entity mentions
  if (hfmEntity && lowerText.includes(hfmEntity.toLowerCase())) {
    return true;
  }
  
  // Check for HFM entities array
  let parsedEntities = hfmEntities;
  if (typeof hfmEntities === 'string') {
    try {
      parsedEntities = JSON.parse(hfmEntities);
    } catch (e) {
      parsedEntities = [];
    }
  }
  
  if (Array.isArray(parsedEntities)) {
    for (const entity of parsedEntities) {
      if (lowerText.includes(entity.toLowerCase())) {
        return true;
      }
    }
  }
  
  // Check for cost group mentions
  if (hfmCostGroups && Array.isArray(hfmCostGroups)) {
    for (const costGroup of hfmCostGroups) {
      if (lowerText.includes(costGroup.toLowerCase())) {
        return true;
      }
    }
  }
  
  return false;
}

/**
 * Check if text mentions time periods
 */
function mentionsTimePeriod(text: string, timePeriodYears: any, baselineTimePeriod: string | null): boolean {
  if (!text) return false;
  
  const lowerText = text.toLowerCase();
  
  // Parse time period years
  let years: number[] = [];
  if (typeof timePeriodYears === 'string') {
    try {
      years = JSON.parse(timePeriodYears);
    } catch (e) {
      years = [];
    }
  } else if (Array.isArray(timePeriodYears)) {
    years = timePeriodYears;
  }
  
  // Check for year mentions
  for (const year of years) {
    if (lowerText.includes(String(year)) || lowerText.includes(`fy${year}`) || lowerText.includes(`fy ${year}`)) {
      return true;
    }
  }
  
  // Check for baseline time period mentions
  if (baselineTimePeriod && lowerText.includes(baselineTimePeriod.toLowerCase())) {
    return true;
  }
  
  // Check for common time period phrases
  if (lowerText.includes('2023') || lowerText.includes('2024') || 
      lowerText.includes('fiscal year') || lowerText.includes('fy')) {
    return true;
  }
  
  return false;
}

/**
 * Compare two numbers and calculate percentage difference
 */
function compareNumbers(
  extracted: number,
  database: number,
  fieldName: string,
  tolerance: number
): NumericalComparison {
  const difference = Math.abs(extracted - database);
  const percentageDifference = database !== 0 ? (difference / database) * 100 : (extracted === 0 ? 0 : 100);
  const passed = percentageDifference <= tolerance;
  
  return {
    extractedValue: extracted,
    databaseValue: database,
    difference,
    percentageDifference,
    passed,
    fieldName
  };
}

/**
 * Find best matching value from extracted amounts
 */
function findBestMatch(
  extractedValues: number[],
  targetValue: number,
  tolerance: number
): NumericalComparison | null {
  if (extractedValues.length === 0) return null;
  
  let bestMatch: NumericalComparison | null = null;
  let bestDifference = Infinity;
  
  for (const extracted of extractedValues) {
    const difference = Math.abs(extracted - targetValue);
    if (difference < bestDifference) {
      bestDifference = difference;
      const percentageDifference = targetValue !== 0 ? (difference / targetValue) * 100 : (extracted === 0 ? 0 : 100);
      bestMatch = {
        extractedValue: extracted,
        databaseValue: targetValue,
        difference,
        percentageDifference,
        passed: percentageDifference <= tolerance,
        fieldName: ''
      };
    }
  }
  
  return bestMatch;
}

/**
 * Validate a single insight with SEMANTIC CONTEXT validation
 */
async function validateInsight(insight: Insight): Promise<ValidationResult> {
  const issues: ValidationIssue[] = [];
  const numericalComparisons: NumericalComparison[] = [];
  
  // Check if summary exists
  if (!insight.deep_dive_summary || insight.deep_dive_summary.trim() === '') {
    issues.push({
      type: 'missing_summary',
      severity: 'critical',
      message: 'No deep_dive_summary found',
      expected: 'CFO-grade executive summary',
      found: null
    });
    
    return {
      insightId: insight.id,
      title: insight.title,
      passed: false,
      issues,
      summary: {
        baseline: insight.annualized_baseline,
        savings: insight.savings_amount,
        savingsPercentage: insight.savings_percentage,
        transactionCount: insight.filtered_transaction_count
      },
      extracted: {
        dollarAmounts: [],
        transactionCounts: [],
        mentionsHFM: false,
        mentionsTimePeriod: false
      },
      semanticExtractions: {
        baseline: null,
        savings: null,
        transactionCount: null
      },
      numericalComparisons: [],
      distinctValueCheck: {
        passed: true,
        duplicateValues: []
      }
    };
  }
  
  const summary = insight.deep_dive_summary;
  
  // Extract information from summary (legacy for backward compatibility)
  const dollarAmounts = extractDollarAmounts(summary);
  const transactionCounts = extractTransactionCounts(summary);
  const hasHFM = mentionsHFM(summary, insight.hfm_entity, insight.hfm_entities, insight.hfm_cost_groups);
  const hasTimePeriod = mentionsTimePeriod(summary, insight.time_period_years, insight.baseline_time_period);
  
  // SEMANTIC EXTRACTION: Extract values with context
  const baselineExtraction = extractBaselineWithContext(summary);
  const savingsExtraction = extractSavingsWithContext(summary);
  const transactionCountExtraction = extractTransactionCountWithContext(summary);
  
  // Check for distinct values (no reuse)
  const distinctValueCheck = checkDistinctValues(baselineExtraction, savingsExtraction, transactionCountExtraction);
  
  if (!distinctValueCheck.passed) {
    issues.push({
      type: 'baseline_mismatch',
      severity: 'critical',
      message: `Duplicate values detected: ${distinctValueCheck.duplicateValues.map(v => formatCurrency(v)).join(', ')} - same number used for multiple fields`,
      expected: 'Distinct values for baseline, savings, and transaction count',
      found: distinctValueCheck.duplicateValues
    });
  }
  
  // Calculate expected savings
  const expectedSavings = insight.annualized_baseline && insight.savings_percentage
    ? (insight.annualized_baseline * insight.savings_percentage) / 100
    : null;
  
  // STRICT VALIDATION: ±1% tolerance for dollar amounts
  const DOLLAR_TOLERANCE = 1.0; // 1% tolerance
  const TRANSACTION_TOLERANCE = 0; // Exact match required
  
  // SEMANTIC VALIDATION: Baseline amount must be near "baseline" keyword
  if (insight.annualized_baseline && insight.annualized_baseline > 0) {
    const baseline = insight.annualized_baseline;
    
    if (!baselineExtraction || baselineExtraction.value === null) {
      issues.push({
        type: 'baseline_mismatch',
        severity: 'critical',
        message: 'No baseline amount found near "baseline" keyword (within 50 chars)',
        expected: baseline,
        found: null
      });
    } else {
      const comparison = compareNumbers(baselineExtraction.value, baseline, 'annualized_baseline', DOLLAR_TOLERANCE);
      comparison.contextSnippet = baselineExtraction.contextSnippet || undefined;
      comparison.semanticKeyword = baselineExtraction.matchedKeyword || undefined;
      numericalComparisons.push(comparison);
      
      if (!comparison.passed) {
        issues.push({
          type: 'baseline_mismatch',
          severity: 'critical',
          message: `Baseline mismatch: Found $${comparison.extractedValue.toLocaleString()} near "${baselineExtraction.matchedKeyword}" but database has $${baseline.toLocaleString()} (${comparison.percentageDifference.toFixed(2)}% difference, exceeds ±${DOLLAR_TOLERANCE}% tolerance)`,
          expected: baseline,
          found: comparison.extractedValue
        });
      }
    }
  }
  
  // SEMANTIC VALIDATION: Savings amount must be near "savings" keyword
  if (expectedSavings && expectedSavings > 0) {
    if (!savingsExtraction || savingsExtraction.value === null) {
      issues.push({
        type: 'savings_mismatch',
        severity: 'critical',
        message: 'No savings amount found near "savings" keyword (within 50 chars)',
        expected: expectedSavings,
        found: null
      });
    } else {
      const comparison = compareNumbers(savingsExtraction.value, expectedSavings, 'savings_amount', DOLLAR_TOLERANCE);
      comparison.contextSnippet = savingsExtraction.contextSnippet || undefined;
      comparison.semanticKeyword = savingsExtraction.matchedKeyword || undefined;
      numericalComparisons.push(comparison);
      
      if (!comparison.passed) {
        issues.push({
          type: 'savings_mismatch',
          severity: 'critical',
          message: `Savings mismatch: Found $${comparison.extractedValue.toLocaleString()} near "${savingsExtraction.matchedKeyword}" but expected $${expectedSavings.toLocaleString()} (${comparison.percentageDifference.toFixed(2)}% difference, exceeds ±${DOLLAR_TOLERANCE}% tolerance)`,
          expected: expectedSavings,
          found: comparison.extractedValue
        });
      }
    }
  }
  
  // SEMANTIC VALIDATION: Transaction count must be near "transaction" keyword
  if (insight.filtered_transaction_count && insight.filtered_transaction_count > 0) {
    const txCount = insight.filtered_transaction_count;
    
    if (!transactionCountExtraction || transactionCountExtraction.value === null) {
      issues.push({
        type: 'transaction_count_mismatch',
        severity: 'critical',
        message: 'No transaction count found near "transaction" keyword (within 30 chars)',
        expected: txCount,
        found: null
      });
    } else {
      const comparison = compareNumbers(transactionCountExtraction.value, txCount, 'filtered_transaction_count', TRANSACTION_TOLERANCE);
      comparison.contextSnippet = transactionCountExtraction.contextSnippet || undefined;
      comparison.semanticKeyword = transactionCountExtraction.matchedKeyword || undefined;
      numericalComparisons.push(comparison);
      
      if (!comparison.passed) {
        issues.push({
          type: 'transaction_count_mismatch',
          severity: 'critical',
          message: `Transaction count mismatch: Found ${comparison.extractedValue.toLocaleString()} near "${transactionCountExtraction.matchedKeyword}" but database has ${txCount.toLocaleString()} (EXACT match required)`,
          expected: txCount,
          found: comparison.extractedValue
        });
      }
    }
  }
  
  // Validate HFM mentions (medium severity, not critical)
  if (!hasHFM && (insight.hfm_entity || insight.hfm_entities || insight.hfm_cost_groups)) {
    issues.push({
      type: 'hfm_mismatch',
      severity: 'medium',
      message: 'Summary does not mention HFM entity or cost group',
      expected: { hfm_entity: insight.hfm_entity, hfm_cost_groups: insight.hfm_cost_groups },
      found: null
    });
  }
  
  // Validate time period mentions (low severity)
  if (!hasTimePeriod && insight.time_period_years) {
    issues.push({
      type: 'time_period_mismatch',
      severity: 'low',
      message: 'Summary does not mention time period',
      expected: insight.time_period_years,
      found: null
    });
  }
  
  // STRICT: All critical issues must be resolved to pass
  const criticalIssues = issues.filter(i => i.severity === 'critical');
  
  return {
    insightId: insight.id,
    title: insight.title,
    passed: criticalIssues.length === 0,
    issues,
    summary: {
      baseline: insight.annualized_baseline,
      savings: expectedSavings,
      savingsPercentage: insight.savings_percentage,
      transactionCount: insight.filtered_transaction_count
    },
    extracted: {
      dollarAmounts,
      transactionCounts,
      mentionsHFM: hasHFM,
      mentionsTimePeriod: hasTimePeriod
    },
    semanticExtractions: {
      baseline: baselineExtraction,
      savings: savingsExtraction,
      transactionCount: transactionCountExtraction
    },
    numericalComparisons,
    distinctValueCheck
  };
}

/**
 * Format currency
 */
function formatCurrency(amount: number): string {
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(2)}M`;
  } else if (amount >= 1000) {
    return `$${(amount / 1000).toFixed(0)}K`;
  }
  return `$${amount.toLocaleString()}`;
}

/**
 * Generate validation report
 */
function generateReport(results: ValidationResult[]): string {
  const totalInsights = results.length;
  const passedInsights = results.filter(r => r.passed).length;
  const failedInsights = totalInsights - passedInsights;
  
  const criticalIssues = results.reduce((sum, r) => 
    sum + r.issues.filter(i => i.severity === 'critical').length, 0);
  const highIssues = results.reduce((sum, r) => 
    sum + r.issues.filter(i => i.severity === 'high').length, 0);
  const mediumIssues = results.reduce((sum, r) => 
    sum + r.issues.filter(i => i.severity === 'medium').length, 0);
  const lowIssues = results.reduce((sum, r) => 
    sum + r.issues.filter(i => i.severity === 'low').length, 0);
  
  let report = '\n';
  report += '═══════════════════════════════════════════════════════════════════\n';
  report += '     DEEP DIVE SUMMARY VALIDATION REPORT                         \n';
  report += '═══════════════════════════════════════════════════════════════════\n\n';
  
  report += '📊 SUMMARY\n';
  report += '─────────────────────────────────────────────────────────────────\n';
  report += `Total Insights:           ${totalInsights}\n`;
  report += `Passed Validation:        ${passedInsights} (${((passedInsights/totalInsights)*100).toFixed(1)}%)\n`;
  report += `Failed Validation:        ${failedInsights} (${((failedInsights/totalInsights)*100).toFixed(1)}%)\n\n`;
  
  report += `Critical Issues:          ${criticalIssues}\n`;
  report += `High Issues:              ${highIssues}\n`;
  report += `Medium Issues:            ${mediumIssues}\n`;
  report += `Low Issues:               ${lowIssues}\n`;
  report += `Total Issues:             ${criticalIssues + highIssues + mediumIssues + lowIssues}\n\n`;
  
  // Failed insights
  if (failedInsights > 0) {
    report += '❌ FAILED INSIGHTS (Critical Issues)\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    
    results.filter(r => !r.passed).forEach(result => {
      report += `\nInsight #${result.insightId}: ${result.title}\n`;
      
      // Show numerical comparisons
      if (result.numericalComparisons.length > 0) {
        report += `  Numerical Comparisons:\n`;
        result.numericalComparisons.forEach(comp => {
          const status = comp.passed ? '✅' : '❌';
          const extractedStr = comp.fieldName === 'filtered_transaction_count' 
            ? comp.extractedValue.toLocaleString() 
            : formatCurrency(comp.extractedValue);
          const databaseStr = comp.fieldName === 'filtered_transaction_count' 
            ? comp.databaseValue.toLocaleString() 
            : formatCurrency(comp.databaseValue);
          
          report += `    ${status} ${comp.fieldName}:\n`;
          report += `       Narrative: ${extractedStr}\n`;
          report += `       Database:  ${databaseStr}\n`;
          report += `       Diff:      ${comp.percentageDifference.toFixed(4)}%`;
          report += comp.fieldName === 'filtered_transaction_count' 
            ? ' (must be EXACT)\n' 
            : ' (±1% tolerance)\n';
        });
      }
      
      report += `  Database Values:\n`;
      report += `    Baseline: ${result.summary.baseline ? formatCurrency(result.summary.baseline) : 'N/A'}\n`;
      report += `    Savings: ${result.summary.savings ? formatCurrency(result.summary.savings) : 'N/A'} (${result.summary.savingsPercentage}%)\n`;
      report += `    Transactions: ${result.summary.transactionCount?.toLocaleString() || 'N/A'}\n`;
      
      report += `  Extracted from Narrative:\n`;
      report += `    Dollar Amounts: ${result.extracted.dollarAmounts.map(formatCurrency).join(', ') || 'None'}\n`;
      report += `    Transaction Counts: ${result.extracted.transactionCounts.map(c => c.toLocaleString()).join(', ') || 'None'}\n`;
      
      const criticalIssues = result.issues.filter(i => i.severity === 'critical');
      if (criticalIssues.length > 0) {
        report += `  Critical Issues:\n`;
        criticalIssues.forEach(issue => {
          report += `    🔴 ${issue.message}\n`;
        });
      }
    });
    report += '\n';
  }
  
  // Passed insights
  const passedInsightsList = results.filter(r => r.passed);
  if (passedInsightsList.length > 0) {
    report += '✅ PASSED INSIGHTS\n';
    report += '─────────────────────────────────────────────────────────────────\n';
    
    passedInsightsList.forEach(result => {
      const warnings = result.issues.filter(i => i.severity === 'medium' || i.severity === 'low');
      const warningText = warnings.length > 0 ? ` (${warnings.length} warnings)` : '';
      report += `  ✅ Insight #${result.insightId}: ${result.title}${warningText}\n`;
      
      // Show numerical comparisons for passed insights too
      if (result.numericalComparisons.length > 0) {
        result.numericalComparisons.forEach(comp => {
          const extractedStr = comp.fieldName === 'filtered_transaction_count' 
            ? comp.extractedValue.toLocaleString() 
            : formatCurrency(comp.extractedValue);
          const databaseStr = comp.fieldName === 'filtered_transaction_count' 
            ? comp.databaseValue.toLocaleString() 
            : formatCurrency(comp.databaseValue);
          
          report += `     ${comp.fieldName}: ${extractedStr} vs ${databaseStr} (${comp.percentageDifference.toFixed(4)}% diff)\n`;
        });
      }
      
      if (warnings.length > 0) {
        warnings.forEach(issue => {
          report += `     ⚠️  ${issue.message}\n`;
        });
      }
    });
    report += '\n';
  }
  
  // Recommendations
  report += '📋 RECOMMENDATIONS\n';
  report += '─────────────────────────────────────────────────────────────────\n';
  
  if (failedInsights > 0) {
    report += `1. Regenerate deep_dive_summary for ${failedInsights} failed insights\n`;
    report += `2. Ensure summaries reference correct baseline amounts\n`;
    report += `3. Include savings amounts calculated from baseline × percentage\n`;
    report += `4. Mention transaction counts in narrative context\n`;
    report += `5. Reference HFM entities and cost groups\n`;
    report += `6. Specify time periods (FY2024 or FY2023-2024 Avg)\n\n`;
  } else {
    report += `✅ All insights passed validation! No regeneration needed.\n\n`;
  }
  
  report += '═══════════════════════════════════════════════════════════════════\n';
  report += '                        END OF REPORT                              \n';
  report += '═══════════════════════════════════════════════════════════════════\n';
  
  return report;
}

/**
 * Main validation function
 */
async function validateAllInsights(): Promise<void> {
  const client = await pool.connect();
  
  try {
    console.log('🔍 Fetching all insights...\n');
    
    const result = await client.query(`
      SELECT 
        id,
        title,
        deep_dive_summary,
        annualized_baseline,
        savings_amount,
        savings_percentage,
        filtered_transaction_count,
        hfm_entity,
        hfm_cost_groups,
        hfm_entities,
        time_period_years,
        baseline_time_period,
        use_average_baseline
      FROM ai_insights
      ORDER BY id
    `);
    
    console.log(`📊 Validating ${result.rows.length} insights...\n`);
    
    const results: ValidationResult[] = [];
    
    for (const row of result.rows) {
      const validationResult = await validateInsight(row as Insight);
      results.push(validationResult);
      
      const status = validationResult.passed ? '✅' : '❌';
      const issueCount = validationResult.issues.length;
      console.log(`${status} Insight #${row.id}: ${row.title} (${issueCount} issues)`);
    }
    
    // Generate and print report
    const report = generateReport(results);
    console.log(report);
    
    // Save results to JSON file with semantic extraction data
    const jsonResults = {
      timestamp: new Date().toISOString(),
      validationType: 'semantic_context',
      description: 'Validates numbers are near correct semantic keywords (baseline, savings, transactions)',
      tolerances: {
        dollarAmounts: '±1%',
        transactionCounts: 'exact match',
        contextWindow: '50 chars for dollar amounts, 30 chars for transactions'
      },
      totalInsights: results.length,
      passed: results.filter(r => r.passed).length,
      failed: results.filter(r => !r.passed).length,
      results: results.map(r => ({
        insightId: r.insightId,
        title: r.title,
        passed: r.passed,
        issueCount: r.issues.length,
        criticalIssues: r.issues.filter(i => i.severity === 'critical').length,
        issues: r.issues,
        summary: r.summary,
        extracted: r.extracted,
        semanticExtractions: {
          baseline: r.semanticExtractions.baseline ? {
            value: r.semanticExtractions.baseline.value,
            matchedKeyword: r.semanticExtractions.baseline.matchedKeyword,
            contextSnippet: r.semanticExtractions.baseline.contextSnippet
          } : null,
          savings: r.semanticExtractions.savings ? {
            value: r.semanticExtractions.savings.value,
            matchedKeyword: r.semanticExtractions.savings.matchedKeyword,
            contextSnippet: r.semanticExtractions.savings.contextSnippet
          } : null,
          transactionCount: r.semanticExtractions.transactionCount ? {
            value: r.semanticExtractions.transactionCount.value,
            matchedKeyword: r.semanticExtractions.transactionCount.matchedKeyword,
            contextSnippet: r.semanticExtractions.transactionCount.contextSnippet
          } : null
        },
        distinctValueCheck: r.distinctValueCheck,
        numericalComparisons: r.numericalComparisons.map(comp => ({
          field: comp.fieldName,
          narrativeValue: comp.extractedValue,
          databaseValue: comp.databaseValue,
          absoluteDifference: comp.difference,
          percentageDifference: comp.percentageDifference,
          passed: comp.passed,
          tolerance: comp.fieldName === 'filtered_transaction_count' ? 'exact' : '±1%',
          semanticKeyword: comp.semanticKeyword || null,
          contextSnippet: comp.contextSnippet || null
        }))
      }))
    };
    
    const fs = require('fs');
    fs.writeFileSync(
      'semantic-validation-results.json',
      JSON.stringify(jsonResults, null, 2)
    );
    
    console.log('\n📄 Semantic validation results saved to: semantic-validation-results.json\n');
    
  } finally {
    client.release();
    await pool.end();
  }
}

// Run validation
validateAllInsights().catch(error => {
  console.error('❌ Validation failed:', error);
  process.exit(1);
});
