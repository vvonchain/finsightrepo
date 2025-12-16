/**
 * Regenerate ONLY failed summaries from semantic validation
 * 
 * This script:
 * 1. Reads semantic-validation-results.json to identify failed insights
 * 2. Regenerates only those insights with enhanced prompting for semantic structure
 * 3. Validates each regenerated summary with retry logic (max 3 attempts)
 * 4. Only saves if validation passes with semantic context binding
 */

import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';
import { Pool } from 'pg';
import * as fs from 'fs';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Get failed insight IDs from validation results
const validationResults = JSON.parse(
  fs.readFileSync('semantic-validation-results.json', 'utf-8')
);

const failedInsightIds = validationResults.results
  .filter((r: any) => !r.passed)
  .map((r: any) => r.insightId);

console.log('\n🚀 Regenerating Failed Summaries with Semantic Validation');
console.log('═'.repeat(70));
console.log(`\nFailed insights to regenerate: ${failedInsightIds.join(', ')}\n`);

interface Insight {
  id: number;
  title: string;
  category: string | null;
  description: string | null;
  annualized_baseline: number | null;
  savings_percentage: number | null;
  filtered_transaction_count: number | null;
  hfm_entities: any;
  hfm_cost_groups: string[] | null;
  time_period_years: any;
  baseline_time_period: string | null;
  use_average_baseline: boolean | null;
  filter_metadata: any;
  deep_dive_summary: string | null;
}

// Helper functions
function parseNumber(value: any): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  return parseFloat(String(value)) || 0;
}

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

function formatCurrencyPrecise(amount: number): string {
  // Use more precise formatting to stay within ±1% tolerance
  if (amount >= 1000000) {
    const millions = amount / 1000000;
    // Round to 2 decimal places for better precision
    return `$${millions.toFixed(2)}M`;
  } else if (amount >= 10000) {
    const thousands = amount / 1000;
    // Round to 1 decimal place for thousands
    return `$${thousands.toFixed(1)}K`;
  } else if (amount >= 1000) {
    const thousands = amount / 1000;
    return `$${thousands.toFixed(0)}K`;
  }
  return `$${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

// Validation functions (same as in regeneration script)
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
  
  return amounts;
}

function extractTransactionCounts(text: string): number[] {
  if (!text) return [];
  
  const counts: number[] = [];
  const matches = text.matchAll(/(\d{1,3}(?:,\d{3})*)\s+(?:transaction|record|invoice)/gi);
  for (const match of matches) {
    counts.push(parseInt(match[1].replace(/,/g, '')));
  }
  
  return counts;
}

// SEMANTIC EXTRACTION FUNCTIONS
interface SemanticExtraction {
  value: number | null;
  contextSnippet: string | null;
  matchedKeyword: string | null;
}

function extractBaselineWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const baselineKeywords = ['baseline spend', 'baseline', 'total spend', 'annual spend', 'fy2024 spend', 'fy2023 spend'];
  const CONTEXT_WINDOW = 25; // SMALLER window to prevent overlaps
  
  for (const keyword of baselineKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + CONTEXT_WINDOW);
      const contextSnippet = text.substring(start, end);
      
      const dollarAmounts = extractDollarAmounts(contextSnippet);
      
      if (dollarAmounts.length > 0) {
        return {
          value: dollarAmounts[0],
          contextSnippet,
          matchedKeyword: keyword
        };
      }
    }
  }
  
  return null;
}

function extractSavingsWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const savingsKeywords = ['potential savings', 'annual savings', 'savings opportunity', 'savings', 'cost reduction', 'opportunity', 'save'];
  const CONTEXT_WINDOW = 25; // SMALLER window to prevent overlaps
  
  for (const keyword of savingsKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + CONTEXT_WINDOW);
      const contextSnippet = text.substring(start, end);
      
      const dollarAmounts = extractDollarAmounts(contextSnippet);
      
      if (dollarAmounts.length > 0) {
        return {
          value: dollarAmounts[0],
          contextSnippet,
          matchedKeyword: keyword
        };
      }
    }
  }
  
  return null;
}

function extractTransactionCountWithContext(text: string): SemanticExtraction | null {
  if (!text) return null;
  
  const transactionKeywords = ['transactions', 'transaction', 'records', 'invoices'];
  const CONTEXT_WINDOW = 30;
  
  for (const keyword of transactionKeywords) {
    const lowerText = text.toLowerCase();
    const keywordIndex = lowerText.indexOf(keyword);
    
    if (keywordIndex !== -1) {
      const start = Math.max(0, keywordIndex - CONTEXT_WINDOW);
      const end = Math.min(text.length, keywordIndex + keyword.length + 10);
      const contextSnippet = text.substring(start, end);
      
      const transactionCounts = extractTransactionCounts(contextSnippet);
      
      if (transactionCounts.length > 0) {
        return {
          value: transactionCounts[0],
          contextSnippet,
          matchedKeyword: keyword
        };
      }
    }
  }
  
  return null;
}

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
      const percentageDifference = targetValue !== 0 ? (difference / targetValue) * 100 : 0;
      bestMatch = {
        extractedValue: extracted,
        percentageDifference,
        passed: percentageDifference <= tolerance
      };
    }
  }
  
  return bestMatch;
}

function validateGeneratedSummary(summary: string, insight: Insight) {
  const issues: string[] = [];
  const numericalComparisons: any[] = [];
  
  const baseline = parseNumber(insight.annualized_baseline);
  const savingsPercentage = parseNumber(insight.savings_percentage);
  const expectedSavings = (baseline * savingsPercentage) / 100;
  const txCount = insight.filtered_transaction_count || 0;
  
  const DOLLAR_TOLERANCE = 1.0;
  const TRANSACTION_TOLERANCE = 0;
  
  // SEMANTIC EXTRACTION: Extract values with context
  const baselineExtraction = extractBaselineWithContext(summary);
  const savingsExtraction = extractSavingsWithContext(summary);
  const transactionCountExtraction = extractTransactionCountWithContext(summary);
  
  // Check for distinct values (no reuse)
  const distinctValueCheck = checkDistinctValues(baselineExtraction, savingsExtraction, transactionCountExtraction);
  
  if (!distinctValueCheck.passed) {
    issues.push(`Duplicate values detected: ${distinctValueCheck.duplicateValues.map(v => formatCurrencyPrecise(v)).join(', ')} - same number used for multiple fields`);
  }
  
  // SEMANTIC VALIDATION: Baseline must be near "baseline" keyword
  if (baseline > 0) {
    if (!baselineExtraction || baselineExtraction.value === null) {
      issues.push('No baseline amount found near "baseline" keyword (within 50 chars)');
    } else {
      const percentDiff = baseline !== 0 ? (Math.abs(baselineExtraction.value - baseline) / baseline) * 100 : 0;
      const passed = percentDiff <= DOLLAR_TOLERANCE;
      
      numericalComparisons.push({
        field: 'annualized_baseline',
        narrativeValue: baselineExtraction.value,
        databaseValue: baseline,
        percentageDifference: percentDiff,
        passed,
        semanticKeyword: baselineExtraction.matchedKeyword
      });
      
      if (!passed) {
        issues.push(`Baseline: ${formatCurrencyPrecise(baselineExtraction.value)} near "${baselineExtraction.matchedKeyword}" vs ${formatCurrencyPrecise(baseline)} (${percentDiff.toFixed(2)}%)`);
      }
    }
  }
  
  // SEMANTIC VALIDATION: Savings must be near "savings" keyword
  if (expectedSavings > 0) {
    if (!savingsExtraction || savingsExtraction.value === null) {
      issues.push('No savings amount found near "savings" keyword (within 50 chars)');
    } else {
      const percentDiff = expectedSavings !== 0 ? (Math.abs(savingsExtraction.value - expectedSavings) / expectedSavings) * 100 : 0;
      const passed = percentDiff <= DOLLAR_TOLERANCE;
      
      numericalComparisons.push({
        field: 'savings_amount',
        narrativeValue: savingsExtraction.value,
        databaseValue: expectedSavings,
        percentageDifference: percentDiff,
        passed,
        semanticKeyword: savingsExtraction.matchedKeyword
      });
      
      if (!passed) {
        issues.push(`Savings: ${formatCurrencyPrecise(savingsExtraction.value)} near "${savingsExtraction.matchedKeyword}" vs ${formatCurrencyPrecise(expectedSavings)} (${percentDiff.toFixed(2)}%)`);
      }
    }
  }
  
  // SEMANTIC VALIDATION: Transaction count must be near "transaction" keyword
  if (txCount > 0) {
    if (!transactionCountExtraction || transactionCountExtraction.value === null) {
      issues.push('No transaction count found near "transaction" keyword (within 30 chars)');
    } else {
      const percentDiff = txCount !== 0 ? (Math.abs(transactionCountExtraction.value - txCount) / txCount) * 100 : 0;
      const passed = percentDiff <= TRANSACTION_TOLERANCE;
      
      numericalComparisons.push({
        field: 'filtered_transaction_count',
        narrativeValue: transactionCountExtraction.value,
        databaseValue: txCount,
        percentageDifference: percentDiff,
        passed,
        semanticKeyword: transactionCountExtraction.matchedKeyword
      });
      
      if (!passed) {
        issues.push(`Transaction count: ${transactionCountExtraction.value} near "${transactionCountExtraction.matchedKeyword}" vs ${txCount} (must be exact)`);
      }
    }
  }
  
  return {
    passed: issues.length === 0,
    issues,
    numericalComparisons
  };
}

async function generatePreciseSummary(insight: Insight): Promise<string> {
  const baseline = parseNumber(insight.annualized_baseline);
  const savingsPercentage = parseNumber(insight.savings_percentage);
  const expectedSavings = (baseline * savingsPercentage) / 100;
  
  const timePeriodYears = parseJSON(insight.time_period_years) || [2024];
  const hfmEntities = parseJSON(insight.hfm_entities) || [];
  const hfmCostGroups = insight.hfm_cost_groups || [];
  
  let timePeriodDesc = '';
  if (insight.use_average_baseline && timePeriodYears.length > 1) {
    timePeriodDesc = `FY${timePeriodYears[0]}-${timePeriodYears[timePeriodYears.length - 1]} Average`;
  } else if (timePeriodYears.length === 1) {
    timePeriodDesc = `FY${timePeriodYears[0]}`;
  } else {
    timePeriodDesc = insight.baseline_time_period || 'FY2024';
  }
  
  let hfmContext = '';
  if (hfmEntities.length > 0) {
    hfmContext = hfmEntities.join(', ');
  }
  if (hfmCostGroups.length > 0) {
    hfmContext += hfmContext ? ` (${hfmCostGroups.join(', ')})` : hfmCostGroups.join(', ');
  }
  
  const prompt = `Generate a CFO-grade deep dive summary (3-4 sentences, ~400 characters) for this procurement insight.

**INSIGHT:**
Title: ${insight.title}
Category: ${insight.category || 'Cost Reduction'}

**FINANCIAL DATA - USE EXACT PRECISION:**
- Annualized Baseline: ${formatCurrencyPrecise(baseline)} (exact: $${baseline.toLocaleString()})
- Savings Percentage: ${savingsPercentage.toFixed(1)}%
- Expected Savings: ${formatCurrencyPrecise(expectedSavings)} (exact: $${expectedSavings.toLocaleString()})
- Transaction Count: ${insight.filtered_transaction_count?.toLocaleString()}
- Time Period: ${timePeriodDesc}
${hfmContext ? `- HFM Context: ${hfmContext}` : ''}

**CRITICAL SEMANTIC STRUCTURE REQUIREMENTS:**
1. SAVINGS AMOUNT MUST appear immediately after the word "savings":
   ✅ CORRECT: "${formatCurrencyPrecise(expectedSavings)} in savings" or "savings of ${formatCurrencyPrecise(expectedSavings)}"
   ❌ WRONG: "${savingsPercentage}% savings on baseline of ${formatCurrencyPrecise(baseline)}"
   
2. BASELINE AMOUNT MUST appear immediately after the word "baseline":
   ✅ CORRECT: "${formatCurrencyPrecise(baseline)} baseline" or "baseline of ${formatCurrencyPrecise(baseline)}"
   
3. Use DISTINCT values - never reuse the same dollar amount for both baseline and savings
   
4. Recommended pattern: "${formatCurrencyPrecise(expectedSavings)} in annual savings (${savingsPercentage}% of the ${formatCurrencyPrecise(baseline)} baseline)"

**PRECISE FORMATTING:**
1. Use PRECISE dollar formatting (stay within ±1% tolerance):
   - For amounts >$1M: Use X.XX decimal precision (e.g., "${baseline >= 1000000 ? (baseline/1000000).toFixed(2) + 'M' : ''}")
   - For amounts >$10K: Use X.X decimal precision (e.g., "${baseline >= 10000 && baseline < 1000000 ? (baseline/1000).toFixed(1) + 'K' : ''}")
2. Include EXACT transaction count: ${insight.filtered_transaction_count?.toLocaleString()} transactions
3. Reference time period: ${timePeriodDesc}
${hfmContext ? `4. Mention HFM context: ${hfmContext}` : ''}

**SEMANTIC VALIDATION TEST:**
Your summary will be validated using semantic extraction:
- Parser will search for dollar amount within 50 chars AFTER the word "baseline"
- Parser will search for dollar amount within 50 chars AFTER the word "savings"
- Parser will search for number within 30 chars AFTER the word "transaction"
- Each field must extract DISTINCT values (no reuse)
- Extracted baseline must be within ±1% of $${baseline.toLocaleString()}
- Extracted savings must be within ±1% of $${expectedSavings.toLocaleString()}
- Extracted transaction count must exactly match ${insight.filtered_transaction_count}

Generate a concise, professional summary (plain text, no markdown) that PASSES semantic validation:`;

  const { text } = await generateText({
    model: openai('gpt-4o'),
    messages: [
      {
        role: 'system',
        content: 'You are a CFO-grade financial analyst. Generate precise, data-driven summaries with exact numbers that match source data within ±1% tolerance. Use appropriate decimal precision to stay within tolerance.'
      },
      {
        role: 'user',
        content: prompt
      }
    ],
    temperature: 0.2
  });

  return text.trim();
}

async function regenerateFailedInsight(insight: Insight): Promise<any> {
  console.log(`\n📊 Regenerating Insight #${insight.id}: ${insight.title}`);
  
  const MAX_ATTEMPTS = 3;
  let attempts = 0;
  let newSummary = '';
  let validationResult: any = null;
  
  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    console.log(`  Attempt ${attempts}/${MAX_ATTEMPTS}...`);
    
    try {
      newSummary = await generatePreciseSummary(insight);
      validationResult = validateGeneratedSummary(newSummary, insight);
      
      console.log(`  Generated: "${newSummary}"`);
      console.log(`  Validation: ${validationResult.passed ? '✅ PASSED' : '❌ FAILED'}`);
      
      if (validationResult.numericalComparisons.length > 0) {
        validationResult.numericalComparisons.forEach((comp: any) => {
          const status = comp.passed ? '✅' : '❌';
          console.log(`    ${status} ${comp.field}: ${comp.percentageDifference.toFixed(4)}%`);
        });
      }
      
      if (validationResult.issues.length > 0) {
        console.log(`  Issues: ${validationResult.issues.join('; ')}`);
      }
      
      if (validationResult.passed) {
        console.log(`  ✅ Validation passed!`);
        break;
      } else if (attempts < MAX_ATTEMPTS) {
        console.log(`  ⚠️  Retrying...`);
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error: any) {
      console.error(`  ❌ Error: ${error.message}`);
      if (attempts === MAX_ATTEMPTS) throw error;
    }
  }
  
  // Save to database if validation passed
  if (validationResult && validationResult.passed) {
    const client = await pool.connect();
    try {
      await client.query(
        'UPDATE ai_insights SET deep_dive_summary = $1, updated_at = NOW() WHERE id = $2',
        [newSummary, insight.id]
      );
      console.log(`  ✅ Saved to database`);
    } finally {
      client.release();
    }
  } else {
    console.log(`  ❌ NOT saved (validation failed)`);
  }
  
  return {
    insightId: insight.id,
    title: insight.title,
    attempts,
    validationPassed: validationResult?.passed || false,
    newSummary,
    validationDetails: validationResult
  };
}

async function main() {
  const client = await pool.connect();
  
  try {
    console.log(`Fetching ${failedInsightIds.length} failed insights...\n`);
    
    const result = await client.query(`
      SELECT 
        id, title, category, description,
        annualized_baseline, savings_percentage,
        filtered_transaction_count,
        hfm_entities, hfm_cost_groups,
        time_period_years, baseline_time_period, use_average_baseline,
        filter_metadata, deep_dive_summary
      FROM ai_insights
      WHERE id = ANY($1)
      ORDER BY id
    `, [failedInsightIds]);
    
    const results = [];
    
    for (let i = 0; i < result.rows.length; i++) {
      const row = result.rows[i];
      console.log(`\n[${i + 1}/${result.rows.length}]`);
      
      const regenerationResult = await regenerateFailedInsight(row as Insight);
      results.push(regenerationResult);
      
      if (i < result.rows.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
    
    // Summary
    console.log('\n' + '═'.repeat(70));
    console.log('     REGENERATION SUMMARY');
    console.log('═'.repeat(70));
    console.log(`\nTotal insights regenerated: ${results.length}`);
    console.log(`Passed validation: ${results.filter(r => r.validationPassed).length}`);
    console.log(`Failed validation: ${results.filter(r => !r.validationPassed).length}`);
    console.log();
    
    results.forEach(r => {
      const status = r.validationPassed ? '✅' : '❌';
      console.log(`${status} Insight #${r.insightId}: ${r.title} (${r.attempts} attempts)`);
    });
    
    // Save results
    fs.writeFileSync('failed-regeneration-results.json', JSON.stringify({
      timestamp: new Date().toISOString(),
      totalRegenerated: results.length,
      passedValidation: results.filter(r => r.validationPassed).length,
      results
    }, null, 2));
    
    console.log('\n📄 Results saved to: failed-regeneration-results.json\n');
    
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(error => {
  console.error('❌ Regeneration failed:', error);
  process.exit(1);
});
