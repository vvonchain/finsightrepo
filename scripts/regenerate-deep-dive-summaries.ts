/**
 * Deep Dive Summary Regeneration Script
 * 
 * Regenerates deep_dive_summary for all 20 insights using correct:
 * - Annualized baselines ($18K to $6.5M)
 * - Savings percentages and amounts
 * - Transaction counts
 * - HFM entities and cost groups
 * - Time periods
 */

import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

interface Insight {
  id: number;
  title: string;
  category: string | null;
  description: string | null;
  annualized_baseline: number | null;
  savings_percentage: number | null;
  savings_amount: number | null;
  filtered_transaction_count: number | null;
  hfm_entity: string | null;
  hfm_cost_groups: string[] | null;
  hfm_entities: any;
  time_period_years: any;
  baseline_time_period: string | null;
  use_average_baseline: boolean | null;
  filter_metadata: any;
  deep_dive_summary: string | null;
}

interface ValidationResult {
  passed: boolean;
  issues: string[];
  numericalComparisons: {
    field: string;
    narrativeValue: number;
    databaseValue: number;
    percentageDifference: number;
    passed: boolean;
  }[];
}

interface RegenerationResult {
  insightId: number;
  title: string;
  oldSummary: string;
  newSummary: string;
  success: boolean;
  error?: string;
  changes: string[];
  attempts: number;
  validationPassed: boolean;
  validationDetails?: ValidationResult;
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
  return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

/**
 * Parse JSON safely
 */
function parseJSON(value: any): any {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch (e) {
      return null;
    }
  }
  return value;
}

/**
 * Parse number from database (handles Decimal type)
 */
function parseNumber(value: any): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  // Handle Decimal type from pg
  return parseFloat(String(value)) || 0;
}

/**
 * Extract dollar amounts from text
 */
function extractDollarAmounts(text: string): number[] {
  if (!text) return [];
  
  const amounts: number[] = [];
  const seen = new Set<number>();
  
  const millionWordMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*million/gi);
  for (const match of millionWordMatches) {
    const amount = parseFloat(match[1]) * 1000000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  const millionMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*M(?!illion)/gi);
  for (const match of millionMatches) {
    const amount = parseFloat(match[1]) * 1000000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  const thousandWordMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*thousand/gi);
  for (const match of thousandWordMatches) {
    const amount = parseFloat(match[1]) * 1000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  const thousandMatches = text.matchAll(/\$(\d+(?:\.\d+)?)\s*K(?!illion)/gi);
  for (const match of thousandMatches) {
    const amount = parseFloat(match[1]) * 1000;
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
  const commaMatches = text.matchAll(/\$(\d{1,3}(?:,\d{3})+)/g);
  for (const match of commaMatches) {
    const amount = parseFloat(match[1].replace(/,/g, ''));
    if (!seen.has(amount)) {
      amounts.push(amount);
      seen.add(amount);
    }
  }
  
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
 */
function extractTransactionCounts(text: string): number[] {
  if (!text) return [];
  
  const counts: number[] = [];
  const matches = text.matchAll(/(\d{1,3}(?:,\d{3})*)\s+(?:transaction|record|invoice|line item|PO)/gi);
  for (const match of matches) {
    counts.push(parseInt(match[1].replace(/,/g, '')));
  }
  
  return counts;
}

/**
 * Find best matching value from extracted amounts
 */
function findBestMatch(
  extractedValues: number[],
  targetValue: number,
  tolerance: number
): { extractedValue: number; percentageDifference: number; passed: boolean } | null {
  if (extractedValues.length === 0) return null;
  
  let bestMatch = null;
  let bestDifference = Infinity;
  
  for (const extracted of extractedValues) {
    const difference = Math.abs(extracted - targetValue);
    if (difference < bestDifference) {
      bestDifference = difference;
      const percentageDifference = targetValue !== 0 ? (difference / targetValue) * 100 : (extracted === 0 ? 0 : 100);
      bestMatch = {
        extractedValue: extracted,
        percentageDifference,
        passed: percentageDifference <= tolerance
      };
    }
  }
  
  return bestMatch;
}

/**
 * Validate a generated summary against database values
 */
function validateGeneratedSummary(summary: string, insight: Insight): ValidationResult {
  const issues: string[] = [];
  const numericalComparisons: ValidationResult['numericalComparisons'] = [];
  
  const dollarAmounts = extractDollarAmounts(summary);
  const transactionCounts = extractTransactionCounts(summary);
  
  const baseline = parseNumber(insight.annualized_baseline);
  const savingsPercentage = parseNumber(insight.savings_percentage);
  const expectedSavings = (baseline * savingsPercentage) / 100;
  const txCount = insight.filtered_transaction_count || 0;
  
  const DOLLAR_TOLERANCE = 1.0; // ±1%
  const TRANSACTION_TOLERANCE = 0; // Exact match
  
  // Validate baseline
  if (baseline > 0) {
    if (dollarAmounts.length === 0) {
      issues.push('No dollar amounts found in summary');
    } else {
      const match = findBestMatch(dollarAmounts, baseline, DOLLAR_TOLERANCE);
      if (match) {
        numericalComparisons.push({
          field: 'annualized_baseline',
          narrativeValue: match.extractedValue,
          databaseValue: baseline,
          percentageDifference: match.percentageDifference,
          passed: match.passed
        });
        if (!match.passed) {
          issues.push(`Baseline mismatch: ${formatCurrency(match.extractedValue)} vs ${formatCurrency(baseline)} (${match.percentageDifference.toFixed(2)}% diff)`);
        }
      }
    }
  }
  
  // Validate savings
  if (expectedSavings > 0) {
    const match = findBestMatch(dollarAmounts, expectedSavings, DOLLAR_TOLERANCE);
    if (match) {
      numericalComparisons.push({
        field: 'savings_amount',
        narrativeValue: match.extractedValue,
        databaseValue: expectedSavings,
        percentageDifference: match.percentageDifference,
        passed: match.passed
      });
      if (!match.passed) {
        issues.push(`Savings mismatch: ${formatCurrency(match.extractedValue)} vs ${formatCurrency(expectedSavings)} (${match.percentageDifference.toFixed(2)}% diff)`);
      }
    }
  }
  
  // Validate transaction count
  if (txCount > 0) {
    if (transactionCounts.length === 0) {
      issues.push('No transaction count found in summary');
    } else {
      const match = findBestMatch(transactionCounts, txCount, TRANSACTION_TOLERANCE);
      if (match) {
        numericalComparisons.push({
          field: 'filtered_transaction_count',
          narrativeValue: match.extractedValue,
          databaseValue: txCount,
          percentageDifference: match.percentageDifference,
          passed: match.passed
        });
        if (!match.passed) {
          issues.push(`Transaction count mismatch: ${match.extractedValue.toLocaleString()} vs ${txCount.toLocaleString()} (must be exact)`);
        }
      }
    }
  }
  
  return {
    passed: issues.length === 0,
    issues,
    numericalComparisons
  };
}

/**
 * Generate CFO-grade deep dive summary using AI
 */
async function generateDeepDiveSummary(insight: Insight): Promise<string> {
  // Calculate expected savings - parse all numbers properly
  const baseline = parseNumber(insight.annualized_baseline);
  const savingsPercentage = parseNumber(insight.savings_percentage);
  const expectedSavings = (baseline * savingsPercentage) / 100;
  
  // Parse arrays
  const timePeriodYears = parseJSON(insight.time_period_years) || [2024];
  const hfmEntities = parseJSON(insight.hfm_entities) || [];
  const hfmCostGroups = insight.hfm_cost_groups || [];
  const filterMetadata = parseJSON(insight.filter_metadata) || {};
  
  // Build time period description
  let timePeriodDesc = '';
  if (insight.use_average_baseline && timePeriodYears.length > 1) {
    timePeriodDesc = `FY${timePeriodYears[0]}-${timePeriodYears[timePeriodYears.length - 1]} Average`;
  } else if (timePeriodYears.length === 1) {
    timePeriodDesc = `FY${timePeriodYears[0]}`;
  } else {
    timePeriodDesc = insight.baseline_time_period || 'FY2024';
  }
  
  // Build HFM context
  let hfmContext = '';
  if (hfmEntities.length > 0) {
    hfmContext = hfmEntities.join(', ');
  } else if (insight.hfm_entity) {
    hfmContext = insight.hfm_entity;
  }
  
  if (hfmCostGroups.length > 0) {
    hfmContext += ` (${hfmCostGroups.join(', ')})`;
  }
  
  // Build filter context
  const suppliers = filterMetadata.suppliers || [];
  const commodities = filterMetadata.commodities || [];
  const accounts = filterMetadata.accounts || [];
  
  let filterContext = '';
  if (suppliers.length > 0) {
    filterContext += `Suppliers: ${suppliers.join(', ')}. `;
  }
  if (commodities.length > 0) {
    filterContext += `Commodities: ${commodities.join(', ')}. `;
  }
  if (accounts.length > 0) {
    filterContext += `Accounts: ${accounts.join(', ')}. `;
  }
  
  const prompt = `Generate a concise CFO-grade deep dive summary (3-4 sentences, ~400 characters) for this procurement insight:

**INSIGHT DETAILS:**
Title: ${insight.title}
Category: ${insight.category || 'Cost Reduction'}
Description: ${insight.description || 'N/A'}

**FINANCIAL DATA (USE THESE EXACT NUMBERS):**
- Annualized Baseline: ${formatCurrency(baseline)}
- Savings Percentage: ${savingsPercentage.toFixed(1)}%
- Expected Savings: ${formatCurrency(expectedSavings)}
- Transaction Count: ${insight.filtered_transaction_count?.toLocaleString() || 'N/A'}
- Time Period: ${timePeriodDesc}
- HFM Context: ${hfmContext || 'N/A'}

**FILTERS APPLIED:**
${filterContext || 'None'}

**REQUIREMENTS:**
1. Start with opportunity/impact statement
2. Reference the EXACT baseline amount: ${formatCurrency(baseline)}
3. Reference the EXACT savings amount: ${formatCurrency(expectedSavings)} (${savingsPercentage.toFixed(1)}%)
4. Mention transaction count: ${insight.filtered_transaction_count?.toLocaleString()} transactions
5. Include time period: ${timePeriodDesc}
6. If HFM context exists, mention it: ${hfmContext || 'skip this'}
7. Keep professional, concise tone suitable for CFO
8. Total length: ~400 characters (3-4 sentences)

**EXAMPLE FORMAT:**
"Analysis of [category] spending across ${hfmContext || 'multiple entities'} reveals ${formatCurrency(baseline)} in ${timePeriodDesc} baseline spend across ${insight.filtered_transaction_count || 'XXX'} transactions. We identified ${formatCurrency(expectedSavings)} in potential savings (${savingsPercentage.toFixed(1)}%) through [method/approach]. This represents a [high/medium/low] impact opportunity with [quick/medium/long-term] implementation timeline."

**CRITICAL:** Use ONLY the exact dollar amounts and percentages provided above. Do not make up numbers.

Generate the summary now (plain text, no markdown):`;

  try {
    const { text } = await generateText({
      model: openai('gpt-4o'),
      messages: [
        {
          role: 'system',
          content: 'You are a CFO-grade financial analyst. Generate concise, data-driven procurement insights with exact numbers from source data. Never hallucinate or make up dollar amounts.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.3 // Low temperature for factual accuracy
    });

    return text.trim();
  } catch (error: any) {
    console.error('❌ AI generation error:', error);
    throw new Error(`Failed to generate summary: ${error.message}`);
  }
}

/**
 * Regenerate summary for a single insight with VALIDATION and RETRY logic
 */
async function regenerateInsightSummary(
  insight: Insight,
  dryRun: boolean = false
): Promise<RegenerationResult> {
  console.log(`\n📊 Processing Insight #${insight.id}: ${insight.title}`);
  
  const oldSummary = insight.deep_dive_summary || '';
  const MAX_ATTEMPTS = 3;
  let attempts = 0;
  let newSummary = '';
  let validationResult: ValidationResult | null = null;
  
  // Try generating and validating up to MAX_ATTEMPTS times
  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    
    try {
      console.log(`  Attempt ${attempts}/${MAX_ATTEMPTS}: Generating summary...`);
      
      // Generate new summary
      newSummary = await generateDeepDiveSummary(insight);
      
      console.log(`  Generated Summary (${newSummary.length} chars):`);
      console.log(`  "${newSummary}"`);
      
      // Validate the generated summary
      validationResult = validateGeneratedSummary(newSummary, insight);
      
      console.log(`  Validation: ${validationResult.passed ? '✅ PASSED' : '❌ FAILED'}`);
      
      if (validationResult.numericalComparisons.length > 0) {
        console.log(`  Numerical Comparisons:`);
        validationResult.numericalComparisons.forEach(comp => {
          const status = comp.passed ? '✅' : '❌';
          const narStr = comp.field === 'filtered_transaction_count' 
            ? comp.narrativeValue.toLocaleString() 
            : formatCurrency(comp.narrativeValue);
          const dbStr = comp.field === 'filtered_transaction_count' 
            ? comp.databaseValue.toLocaleString() 
            : formatCurrency(comp.databaseValue);
          console.log(`    ${status} ${comp.field}: ${narStr} vs ${dbStr} (${comp.percentageDifference.toFixed(4)}%)`);
        });
      }
      
      if (validationResult.issues.length > 0) {
        console.log(`  Issues:`);
        validationResult.issues.forEach(issue => {
          console.log(`    🔴 ${issue}`);
        });
      }
      
      // If validation passed, break out of retry loop
      if (validationResult.passed) {
        console.log(`  ✅ Validation passed on attempt ${attempts}`);
        break;
      } else if (attempts < MAX_ATTEMPTS) {
        console.log(`  ⚠️  Validation failed, retrying... (${MAX_ATTEMPTS - attempts} attempts remaining)`);
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, 2000));
      } else {
        console.log(`  ❌ Validation failed after ${MAX_ATTEMPTS} attempts`);
      }
      
    } catch (error: any) {
      console.error(`  ❌ Error on attempt ${attempts}: ${error.message}`);
      
      if (attempts === MAX_ATTEMPTS) {
        return {
          insightId: insight.id,
          title: insight.title,
          oldSummary,
          newSummary: '',
          success: false,
          error: error.message,
          changes: [],
          attempts,
          validationPassed: false
        };
      }
    }
  }
  
  // Identify changes
  const changes: string[] = [];
  
  if (oldSummary !== newSummary) {
    changes.push(`Regenerated with strict numerical validation (${attempts} attempts)`);
    changes.push('Baseline amount validated within ±1%');
    changes.push('Savings amount validated within ±1%');
    changes.push('Transaction count exact match validated');
    
    if (insight.hfm_entity || insight.hfm_entities) {
      changes.push('HFM entity/cost group context included');
    }
    
    if (insight.time_period_years) {
      changes.push('Time period specification included');
    }
  }
  
  // Only update database if validation passed and not dry run
  if (!dryRun && validationResult && validationResult.passed && changes.length > 0) {
    const client = await pool.connect();
    try {
      await client.query(
        `UPDATE ai_insights
         SET deep_dive_summary = $1,
             updated_at = NOW()
         WHERE id = $2`,
        [newSummary, insight.id]
      );
      console.log(`  ✅ Updated in database`);
    } finally {
      client.release();
    }
  } else if (dryRun) {
    console.log(`  🔍 DRY RUN - Changes not saved`);
  } else if (!validationResult || !validationResult.passed) {
    console.log(`  ❌ VALIDATION FAILED - Not saving to database`);
  } else {
    console.log(`  ℹ️  No changes needed`);
  }
  
  return {
    insightId: insight.id,
    title: insight.title,
    oldSummary,
    newSummary,
    success: validationResult?.passed || false,
    changes,
    attempts,
    validationPassed: validationResult?.passed || false,
    validationDetails: validationResult || undefined
  };
}

/**
 * Regenerate all insights
 */
async function regenerateAllSummaries(dryRun: boolean = false): Promise<void> {
  const client = await pool.connect();
  
  try {
    console.log('🔍 Fetching all insights...\n');
    
    const result = await client.query(`
      SELECT 
        id,
        title,
        category,
        description,
        annualized_baseline,
        savings_percentage,
        savings_amount,
        filtered_transaction_count,
        hfm_entity,
        hfm_cost_groups,
        hfm_entities,
        time_period_years,
        baseline_time_period,
        use_average_baseline,
        filter_metadata,
        deep_dive_summary
      FROM ai_insights
      ORDER BY id
    `);
    
    console.log(`📊 Processing ${result.rows.length} insights...`);
    console.log(`Mode: ${dryRun ? '🔍 DRY RUN' : '💾 LIVE UPDATE'}\n`);
    
    const results: RegenerationResult[] = [];
    
    for (let i = 0; i < result.rows.length; i++) {
      const row = result.rows[i];
      console.log(`\n[${ i + 1}/${result.rows.length}]`);
      
      const regenerationResult = await regenerateInsightSummary(row as Insight, dryRun);
      results.push(regenerationResult);
      
      // Rate limiting - pause between API calls
      if (i < result.rows.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
    
    // Generate summary report
    console.log('\n' + '═'.repeat(70));
    console.log('     REGENERATION SUMMARY REPORT (WITH STRICT VALIDATION)');
    console.log('═'.repeat(70) + '\n');
    
    const totalInsights = results.length;
    const successfulRegenerations = results.filter(r => r.validationPassed && r.changes.length > 0).length;
    const failedValidation = results.filter(r => !r.validationPassed).length;
    const noChangesNeeded = results.filter(r => r.validationPassed && r.changes.length === 0).length;
    const totalAttempts = results.reduce((sum, r) => sum + r.attempts, 0);
    const avgAttempts = (totalAttempts / results.length).toFixed(2);
    
    console.log(`Total Insights:              ${totalInsights}`);
    console.log(`Passed Validation:           ${successfulRegenerations + noChangesNeeded}`);
    console.log(`Successfully Regenerated:    ${successfulRegenerations}`);
    console.log(`Failed Validation:           ${failedValidation}`);
    console.log(`No Changes Needed:           ${noChangesNeeded}`);
    console.log(`Total Generation Attempts:   ${totalAttempts}`);
    console.log(`Average Attempts per Insight: ${avgAttempts}`);
    console.log();
    
    if (failedValidation > 0) {
      console.log('❌ FAILED VALIDATION (Not Saved):');
      results.filter(r => !r.validationPassed).forEach(r => {
        console.log(`  Insight #${r.insightId}: ${r.title}`);
        console.log(`    Attempts: ${r.attempts}`);
        if (r.error) {
          console.log(`    Error: ${r.error}`);
        }
        if (r.validationDetails && r.validationDetails.issues.length > 0) {
          console.log(`    Validation Issues:`);
          r.validationDetails.issues.forEach(issue => {
            console.log(`      • ${issue}`);
          });
        }
      });
      console.log();
    }
    
    if (successfulRegenerations > 0) {
      console.log('✅ SUCCESSFUL REGENERATIONS (Validated & Saved):');
      results.filter(r => r.validationPassed && r.changes.length > 0).forEach(r => {
        console.log(`  ✅ Insight #${r.insightId}: ${r.title} (${r.attempts} attempts)`);
        if (r.validationDetails) {
          r.validationDetails.numericalComparisons.forEach(comp => {
            console.log(`      ✓ ${comp.field}: ${comp.percentageDifference.toFixed(4)}% difference`);
          });
        }
      });
      console.log();
    }
    
    if (noChangesNeeded > 0) {
      console.log('ℹ️  ALREADY VALID (No Regeneration Needed):');
      results.filter(r => r.validationPassed && r.changes.length === 0).forEach(r => {
        console.log(`  ✓ Insight #${r.insightId}: ${r.title}`);
      });
      console.log();
    }
    
    console.log('═'.repeat(70));
    console.log(`Mode: ${dryRun ? '🔍 DRY RUN - No changes saved' : '💾 Validated summaries saved to database'}`);
    console.log('═'.repeat(70) + '\n');
    
    // Save results to JSON
    const fs = require('fs');
    fs.writeFileSync(
      'regeneration-results.json',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        validationType: 'strict_numerical',
        tolerances: {
          dollarAmounts: '±1%',
          transactionCounts: 'exact match'
        },
        dryRun,
        totalInsights,
        passedValidation: successfulRegenerations + noChangesNeeded,
        successfulRegenerations,
        failedValidation,
        noChangesNeeded,
        totalAttempts,
        avgAttempts,
        results: results.map(r => ({
          insightId: r.insightId,
          title: r.title,
          success: r.success,
          validationPassed: r.validationPassed,
          attempts: r.attempts,
          error: r.error,
          changes: r.changes,
          oldSummaryLength: r.oldSummary.length,
          newSummaryLength: r.newSummary.length,
          validationDetails: r.validationDetails ? {
            passed: r.validationDetails.passed,
            issues: r.validationDetails.issues,
            numericalComparisons: r.validationDetails.numericalComparisons
          } : null
        }))
      }, null, 2)
    );
    
    console.log('📄 Detailed results saved to: regeneration-results.json\n');
    
  } finally {
    client.release();
    await pool.end();
  }
}

// Main execution
const dryRun = process.argv.includes('--dry-run');

console.log('\n🚀 Deep Dive Summary Regeneration Script');
console.log('═'.repeat(70) + '\n');

regenerateAllSummaries(dryRun).catch(error => {
  console.error('❌ Regeneration failed:', error);
  process.exit(1);
});
