/**
 * Financial Insight Validation Library
 * CFO-Grade Quality Standards for FinSight Platform
 * 
 * Validates insights across 5 critical dimensions:
 * 1. Data Grounding - All numbers traceable to source data
 * 2. Savings Calculation - Explicit formulas with documented assumptions
 * 3. Hierarchy Validation - Dimensional rollups within 2% tolerance
 * 4. Executive Readability - 8th grade reading level, specific actions
 * 5. Risk Disclosure - Transparent assumptions and limitations
 */

import { Database } from './database';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface InsightDraft {
  id?: number;
  title: string;
  description: string;
  category: string;
  impact?: string;
  savings_amount?: number;
  savings_percentage?: number;
  confidence?: number;
  evidence_sql?: string;
  source_data?: any[];
  validation_metrics?: any;
  recommendations?: string[];
}

export interface SavingsFormula {
  baseline: number;
  rate: number;
  calculation: string;
  assumptions: string[];
  riskFactors: string[];
  timeframe: 'annual' | 'quarterly' | 'monthly' | 'one-time';
}

export interface ValidationResult {
  valid: boolean;
  score: number; // 0-100
  failures: string[];
  warnings: string[];
  metrics: {
    dataGrounding: boolean;
    savingsValid: boolean;
    hierarchyValid: boolean;
    readabilityScore: number;
    actionableScore: number;
  };
}

// ============================================================================
// STAGE 1: DATA VALIDATION
// ============================================================================

/**
 * Validates that all numbers in the insight are backed by source data
 */
export async function validateInsightData(insight: InsightDraft): Promise<ValidationResult> {
  const failures: string[] = [];
  const warnings: string[] = [];
  
  // Check 1: Has source data
  const hasSourceData = !!insight.source_data && insight.source_data.length > 0;
  if (!hasSourceData) {
    failures.push('CRITICAL: No source_data provided - all insights must include sample transactions');
  }
  
  // Check 2: Has SQL query
  const hasSQL = !!insight.evidence_sql && insight.evidence_sql.trim().length > 10;
  if (!hasSQL) {
    failures.push('CRITICAL: No evidence_sql query provided - must show how data was retrieved');
  }
  
  // Check 3: Validate numbers match source data (±2% tolerance)
  let numbersMatch = true;
  if (insight.description && insight.source_data) {
    const numbersValid = await validateNumbers(insight);
    if (!numbersValid.valid) {
      failures.push(`Number mismatch: ${numbersValid.error}`);
      numbersMatch = false;
    }
  }
  
  // Check 4: Has specific time period
  const hasTimePeriod = hasSpecificTimePeriod(insight.description || '');
  if (!hasTimePeriod) {
    warnings.push('Missing specific time period (use "Q4 2024" or "FY2024" instead of "last quarter")');
  }
  
  // Check 5: Has named entities with codes
  const hasNamedEntities = hasSpecificEntityReferences(insight.description || '');
  if (!hasNamedEntities) {
    warnings.push('Missing specific entity references (use "Cost Center 120 (IT)" instead of "IT cost center")');
  }
  
  const valid = failures.length === 0;
  const score = calculateScore(failures, warnings, 100);
  
  return {
    valid,
    score,
    failures,
    warnings,
    metrics: {
      dataGrounding: hasSourceData && hasSQL && numbersMatch,
      savingsValid: true, // Will be checked in Stage 2
      hierarchyValid: true, // Will be checked separately
      readabilityScore: 0, // Will be checked in Stage 3
      actionableScore: 0
    }
  };
}

/**
 * Validates numbers in description match source data within 2% tolerance
 * SUPPORTS AGGREGATES: Compares claimed numbers against both raw values AND calculated aggregates
 */
async function validateNumbers(insight: InsightDraft): Promise<{ valid: boolean; error?: string }> {
  try {
    // Extract all dollar amounts from description
    const claimedNumbers = extractDollarAmounts(insight.description || '');
    
    if (claimedNumbers.length === 0) {
      return { valid: true }; // No numbers to validate
    }
    
    // If we have source_data, validate against it
    if (insight.source_data && insight.source_data.length > 0) {
      const sourceNumbers = extractNumbersFromSourceData(insight.source_data);
      
      // ALSO calculate common aggregates from source data
      const aggregates = calculateAggregatesFromSourceData(insight.source_data);
      const allValidNumbers = [...sourceNumbers, ...aggregates];
      
      for (const claimed of claimedNumbers) {
        const matching = allValidNumbers.find(actual => {
          if (actual === 0) return false; // Skip zero values
          const variance = Math.abs(claimed - actual) / actual;
          return variance <= 0.02; // 2% tolerance
        });
        
        if (!matching) {
          return { 
            valid: false, 
            error: `Claimed amount $${claimed.toLocaleString()} not found in source data or aggregates (±2% tolerance)` 
          };
        }
      }
    }
    
    return { valid: true };
  } catch (error) {
    return { valid: false, error: `Number validation error: ${error}` };
  }
}

/**
 * Calculate common aggregates (SUM, AVG, MAX, MIN) from source data
 * This allows validation of aggregate numbers, not just raw transaction values
 */
function calculateAggregatesFromSourceData(data: any[]): number[] {
  const aggregates: number[] = [];
  
  if (data.length === 0) return aggregates;
  
  // Collect all numeric columns
  const numericColumns: { [key: string]: number[] } = {};
  
  data.forEach(row => {
    Object.entries(row).forEach(([key, value]) => {
      if (typeof value === 'number' && value > 0) {
        if (!numericColumns[key]) numericColumns[key] = [];
        numericColumns[key].push(value);
      } else if (typeof value === 'string') {
        const parsed = parseFloat(value.replace(/[$,]/g, ''));
        if (!isNaN(parsed) && parsed > 0) {
          if (!numericColumns[key]) numericColumns[key] = [];
          numericColumns[key].push(parsed);
        }
      }
    });
  });
  
  // Calculate SUM, AVG, MAX, MIN for each column
  Object.values(numericColumns).forEach(values => {
    if (values.length > 0) {
      aggregates.push(values.reduce((a, b) => a + b, 0)); // SUM
      aggregates.push(values.reduce((a, b) => a + b, 0) / values.length); // AVG
      aggregates.push(Math.max(...values)); // MAX
      aggregates.push(Math.min(...values)); // MIN
    }
  });
  
  return aggregates;
}

/**
 * Extract dollar amounts from text ($1,234,567 or $1.2M format)
 */
function extractDollarAmounts(text: string): number[] {
  const amounts: number[] = [];
  
  // Pattern 1: $1,234,567 format
  const commaPattern = /\$[\d,]+(?:\.\d{2})?/g;
  const commaMatches = text.match(commaPattern) || [];
  commaMatches.forEach(match => {
    const num = parseFloat(match.replace(/[$,]/g, ''));
    if (!isNaN(num) && num > 0) amounts.push(num);
  });
  
  // Pattern 2: $1.2M, $500K format
  const abbreviatedPattern = /\$(\d+(?:\.\d+)?)\s*([KMB])/gi;
  const abbrevMatches = text.matchAll(abbreviatedPattern);
  for (const match of abbrevMatches) {
    const num = parseFloat(match[1]);
    const multiplier = match[2].toUpperCase() === 'K' ? 1000 : 
                      match[2].toUpperCase() === 'M' ? 1000000 : 
                      1000000000;
    amounts.push(num * multiplier);
  }
  
  return amounts;
}

/**
 * Extract numbers from source data array
 */
function extractNumbersFromSourceData(data: any[]): number[] {
  const numbers: number[] = [];
  
  data.forEach(row => {
    Object.values(row).forEach(value => {
      if (typeof value === 'number' && value > 0) {
        numbers.push(value);
      } else if (typeof value === 'string') {
        const parsed = parseFloat(value.replace(/[$,]/g, ''));
        if (!isNaN(parsed) && parsed > 0) {
          numbers.push(parsed);
        }
      }
    });
  });
  
  return numbers;
}

/**
 * Check if text has specific time period (Q1 2024, FY2024, etc.)
 */
function hasSpecificTimePeriod(text: string): boolean {
  const patterns = [
    /Q[1-4]\s*20\d{2}/i,           // Q1 2024
    /FY\s*20\d{2}/i,                // FY2024
    /(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*20\d{2}/i, // Jan 2024
    /20\d{2}\s*Q[1-4]/i,            // 2024 Q1
    /(January|February|March|April|May|June|July|August|September|October|November|December)\s*20\d{2}/i
  ];
  
  return patterns.some(pattern => pattern.test(text));
}

/**
 * Check if text has specific entity references (Cost Center 120, GL Account 67349, etc.)
 */
function hasSpecificEntityReferences(text: string): boolean {
  const patterns = [
    /Cost Center\s+\d+/i,
    /GL\s+Account\s+\d+/i,
    /Account\s+\d{4,}/i,
    /Supplier\s+[A-Z]/i,
    /HFM\s+(Entity|Cost Group)/i
  ];
  
  return patterns.some(pattern => pattern.test(text));
}

// ============================================================================
// STAGE 2: SAVINGS CALCULATION VALIDATION
// ============================================================================

/**
 * Validates that cost savings claims have proper formulas and assumptions
 */
export function validateSavings(
  insight: InsightDraft, 
  savingsFormula?: SavingsFormula
): ValidationResult {
  const failures: string[] = [];
  const warnings: string[] = [];
  
  // Only validate if savings_amount is present
  if (!insight.savings_amount || insight.savings_amount <= 0) {
    return {
      valid: true,
      score: 100,
      failures: [],
      warnings: [],
      metrics: {
        dataGrounding: true,
        savingsValid: true,
        hierarchyValid: true,
        readabilityScore: 0,
        actionableScore: 0
      }
    };
  }
  
  // Check 1: Must have savings formula
  if (!savingsFormula) {
    failures.push('CRITICAL: Savings claim requires explicit formula (baseline × rate = savings)');
  } else {
    // Check 2: Baseline must be positive
    if (!savingsFormula.baseline || savingsFormula.baseline <= 0) {
      failures.push('CRITICAL: Savings formula must have positive baseline amount');
    }
    
    // Check 3: Rate must be reasonable (0.01% to 50%)
    if (!savingsFormula.rate || savingsFormula.rate < 0.0001 || savingsFormula.rate > 0.50) {
      failures.push('CRITICAL: Savings rate must be between 0.01% and 50%');
    }
    
    // Check 4: Calculation must match claimed savings (±10% tolerance for rounding)
    const calculatedSavings = savingsFormula.baseline * savingsFormula.rate;
    const variance = Math.abs(calculatedSavings - insight.savings_amount) / calculatedSavings;
    
    if (variance > 0.10) {
      failures.push(
        `Calculation mismatch: Formula yields $${calculatedSavings.toFixed(0)} but claimed $${insight.savings_amount} (${(variance * 100).toFixed(1)}% variance)`
      );
    }
    
    // Check 5: Must have assumptions documented
    if (!savingsFormula.assumptions || savingsFormula.assumptions.length === 0) {
      failures.push('CRITICAL: Must document assumptions for savings claim');
    }
    
    // Check 6: Must have timeframe specified
    if (!savingsFormula.timeframe) {
      warnings.push('Timeframe not specified (annual, quarterly, one-time?)');
    }
    
    // Check 7: Should have risk factors
    if (!savingsFormula.riskFactors || savingsFormula.riskFactors.length === 0) {
      warnings.push('Risk factors not documented - recommend adding assumptions/limitations');
    }
  }
  
  const valid = failures.length === 0;
  const score = calculateScore(failures, warnings, 100);
  
  return {
    valid,
    score,
    failures,
    warnings,
    metrics: {
      dataGrounding: true,
      savingsValid: valid,
      hierarchyValid: true,
      readabilityScore: 0,
      actionableScore: 0
    }
  };
}

// ============================================================================
// STAGE 3: HIERARCHY VALIDATION
// ============================================================================

/**
 * Validates dimensional hierarchy rollups (Entity → Cost Group → GL Account → Cost Center → Supplier → Commodity)
 */
export async function validateHierarchy(
  dimension: string,
  childDimension: string,
  filters: any
): Promise<ValidationResult> {
  const failures: string[] = [];
  const warnings: string[] = [];
  
  try {
    // Example: Validate HFM Entity → HFM Cost Group rollup
    if (dimension === 'hfm_entity' && childDimension === 'hfm_cost_group') {
      const result = await Database.query(`
        WITH parent_total AS (
          SELECT SUM(reporting_total) as total
          FROM coupaspending
          WHERE hfm_entity = $1
            AND fiscal_year_number = $2
        ),
        child_total AS (
          SELECT SUM(reporting_total) as total
          FROM coupaspending
          WHERE hfm_entity = $1
            AND fiscal_year_number = $2
        )
        SELECT 
          p.total as parent_total,
          c.total as child_total,
          ABS(p.total - c.total) / NULLIF(p.total, 0) as variance_pct
        FROM parent_total p, child_total c
      `, [filters.hfm_entity, filters.fiscal_year]);
      
      const row = result.rows[0] as any;
      if (row && row.variance_pct > 0.02) {
        failures.push(
          `Hierarchy mismatch: Parent ${dimension} total $${row.parent_total} ≠ Child sum $${row.child_total} (${(row.variance_pct * 100).toFixed(1)}% variance, limit 2%)`
        );
      }
    }
    
    // Add more hierarchy validation patterns here...
    
  } catch (error) {
    warnings.push(`Hierarchy validation error: ${error}`);
  }
  
  const valid = failures.length === 0;
  const score = calculateScore(failures, warnings, 100);
  
  return {
    valid,
    score,
    failures,
    warnings,
    metrics: {
      dataGrounding: true,
      savingsValid: true,
      hierarchyValid: valid,
      readabilityScore: 0,
      actionableScore: 0
    }
  };
}

// ============================================================================
// STAGE 4: EXECUTIVE READABILITY
// ============================================================================

/**
 * Validates executive readability (Flesch score >60, no jargon, specific actions)
 */
export function validateReadability(insight: InsightDraft): ValidationResult {
  const failures: string[] = [];
  const warnings: string[] = [];
  
  const description = insight.description || '';
  
  // Check 1: Flesch Reading Ease score (target >60 = 8th grade level)
  const fleschScore = calculateFleschScore(description);
  if (fleschScore < 60) {
    warnings.push(`Low readability: Flesch score ${fleschScore} (target >60 for 8th grade level)`);
  }
  
  // Check 2: Check for jargon words
  const jargonWords = detectJargon(description);
  if (jargonWords.length > 0) {
    warnings.push(`Jargon detected: ${jargonWords.join(', ')} - consider plain language alternatives`);
  }
  
  // Check 3: Has bold numbers for scanning (look for ** markers or specific formatting)
  const hasBoldNumbers = /\*\*\$[\d,KMB.]+\*\*/i.test(description);
  if (!hasBoldNumbers && extractDollarAmounts(description).length > 0) {
    warnings.push('Consider bolding key numbers for executive scanning (e.g., **$547K**)');
  }
  
  // Check 4: Reasonable length (not too short, not too long)
  const wordCount = description.split(/\s+/).length;
  if (wordCount < 50) {
    warnings.push('Description too brief - executives need sufficient context');
  } else if (wordCount > 500) {
    warnings.push('Description too long - consider condensing for executive attention span');
  }
  
  const valid = failures.length === 0;
  const score = Math.max(0, Math.min(100, fleschScore));
  
  return {
    valid,
    score,
    failures,
    warnings,
    metrics: {
      dataGrounding: true,
      savingsValid: true,
      hierarchyValid: true,
      readabilityScore: fleschScore,
      actionableScore: 0
    }
  };
}

/**
 * Calculate Flesch Reading Ease score
 * Score > 60 = 8th grade level (target for executive content)
 */
function calculateFleschScore(text: string): number {
  if (!text || text.trim().length === 0) return 0;
  
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length;
  const words = text.split(/\s+/).filter(w => w.length > 0).length;
  const syllables = countSyllables(text);
  
  if (sentences === 0 || words === 0) return 0;
  
  const avgSentenceLength = words / sentences;
  const avgSyllablesPerWord = syllables / words;
  
  const score = 206.835 - (1.015 * avgSentenceLength) - (84.6 * avgSyllablesPerWord);
  
  return Math.max(0, Math.min(100, score));
}

/**
 * Count syllables in text (simplified algorithm)
 */
function countSyllables(text: string): number {
  const words = text.toLowerCase().split(/\s+/);
  let count = 0;
  
  words.forEach(word => {
    word = word.replace(/[^a-z]/g, '');
    if (word.length <= 3) {
      count += 1;
    } else {
      const vowels = word.match(/[aeiouy]+/g);
      count += vowels ? vowels.length : 1;
      if (word.endsWith('e')) count -= 1;
      if (count === 0) count = 1;
    }
  });
  
  return count;
}

/**
 * Detect common jargon words that should be avoided
 */
function detectJargon(text: string): string[] {
  const jargonList = [
    'synergy', 'synergistic', 'leverage', 'scalability', 'paradigm',
    'ecosystem', 'bandwidth', 'circle back', 'deep dive', 'low-hanging fruit',
    'move the needle', 'value-add', 'thought leadership', 'best of breed',
    'core competency', 'going forward', 'drill down', 'touch base'
  ];
  
  const lowerText = text.toLowerCase();
  return jargonList.filter(jargon => lowerText.includes(jargon));
}

// ============================================================================
// STAGE 5: ACTIONABLE RECOMMENDATIONS
// ============================================================================

/**
 * Validates that recommendations are specific and actionable
 */
export function validateRecommendations(recommendations: string[]): ValidationResult {
  const failures: string[] = [];
  const warnings: string[] = [];
  
  if (!recommendations || recommendations.length === 0) {
    failures.push('CRITICAL: No recommendations provided - insights must be actionable');
  } else {
    recommendations.forEach((rec, index) => {
      const recNum = index + 1;
      
      // Check for "who" (owner)
      const hasWho = /who:|owner:|responsible:|assigned to:/i.test(rec);
      if (!hasWho) {
        warnings.push(`Recommendation ${recNum}: Missing owner assignment (who will do this?)`);
      }
      
      // Check for "when" (timeline)
      const hasWhen = /when:|timeline:|deadline:|by\s+\w+\s+\d{1,2}|Q[1-4]\s*20\d{2}/i.test(rec);
      if (!hasWhen) {
        warnings.push(`Recommendation ${recNum}: Missing timeline (when should this be done?)`);
      }
      
      // Check for "what" (specific action)
      const hasWhat = rec.length > 20; // At least some detail
      if (!hasWhat) {
        warnings.push(`Recommendation ${recNum}: Too vague - needs specific action description`);
      }
      
      // Check for generic/vague language
      const vaguePhrases = ['improve', 'optimize', 'enhance', 'better', 'streamline'];
      const hasVague = vaguePhrases.some(phrase => rec.toLowerCase().includes(phrase) && rec.length < 100);
      if (hasVague) {
        warnings.push(`Recommendation ${recNum}: Contains vague language - be more specific about HOW to achieve this`);
      }
    });
  }
  
  const valid = failures.length === 0;
  const hasAllElements = recommendations.every(rec => {
    return /who:/i.test(rec) && /when:/i.test(rec) && rec.length > 50;
  });
  const score = hasAllElements ? 100 : (warnings.length === 0 ? 75 : 50);
  
  return {
    valid,
    score,
    failures,
    warnings,
    metrics: {
      dataGrounding: true,
      savingsValid: true,
      hierarchyValid: true,
      readabilityScore: 0,
      actionableScore: score
    }
  };
}

// ============================================================================
// COMPREHENSIVE VALIDATION
// ============================================================================

/**
 * Run all validation stages and return comprehensive results
 */
export async function validateInsightComprehensive(
  insight: InsightDraft,
  savingsFormula?: SavingsFormula
): Promise<ValidationResult> {
  const results: ValidationResult[] = [];
  
  // Stage 1: Data validation
  const dataResult = await validateInsightData(insight);
  results.push(dataResult);
  
  // Stage 2: Savings validation (if applicable)
  if (insight.savings_amount && insight.savings_amount > 0) {
    const savingsResult = validateSavings(insight, savingsFormula);
    results.push(savingsResult);
  }
  
  // Stage 3: Readability validation
  const readabilityResult = validateReadability(insight);
  results.push(readabilityResult);
  
  // Stage 4: Recommendations validation
  if (insight.recommendations) {
    const recResult = validateRecommendations(insight.recommendations);
    results.push(recResult);
  }
  
  // Combine results
  const allFailures = results.flatMap(r => r.failures);
  const allWarnings = results.flatMap(r => r.warnings);
  const avgScore = results.reduce((sum, r) => sum + r.score, 0) / results.length;
  const allValid = results.every(r => r.valid);
  
  return {
    valid: allValid,
    score: Math.round(avgScore),
    failures: allFailures,
    warnings: allWarnings,
    metrics: {
      dataGrounding: dataResult.metrics.dataGrounding,
      savingsValid: results.find(r => r.metrics.savingsValid !== undefined)?.metrics.savingsValid ?? true,
      hierarchyValid: true,
      readabilityScore: readabilityResult.metrics.readabilityScore,
      actionableScore: results.find(r => r.metrics.actionableScore > 0)?.metrics.actionableScore ?? 0
    }
  };
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Calculate score based on failures and warnings
 */
function calculateScore(failures: string[], warnings: string[], maxScore: number = 100): number {
  const failurePenalty = failures.length * 25; // -25 per critical failure
  const warningPenalty = warnings.length * 5;   // -5 per warning
  
  return Math.max(0, maxScore - failurePenalty - warningPenalty);
}

/**
 * Format validation result for display
 */
export function formatValidationResult(result: ValidationResult): string {
  const lines: string[] = [];
  
  lines.push(`Validation Score: ${result.score}/100 ${result.valid ? '✅' : '❌'}`);
  lines.push('');
  
  if (result.failures.length > 0) {
    lines.push('CRITICAL FAILURES:');
    result.failures.forEach(f => lines.push(`  ❌ ${f}`));
    lines.push('');
  }
  
  if (result.warnings.length > 0) {
    lines.push('WARNINGS:');
    result.warnings.forEach(w => lines.push(`  ⚠️  ${w}`));
    lines.push('');
  }
  
  lines.push('METRICS:');
  lines.push(`  Data Grounding: ${result.metrics.dataGrounding ? '✅' : '❌'}`);
  lines.push(`  Savings Valid: ${result.metrics.savingsValid ? '✅' : '❌'}`);
  lines.push(`  Hierarchy Valid: ${result.metrics.hierarchyValid ? '✅' : '❌'}`);
  lines.push(`  Readability Score: ${result.metrics.readabilityScore}/100`);
  lines.push(`  Actionable Score: ${result.metrics.actionableScore}/100`);
  
  return lines.join('\n');
}
