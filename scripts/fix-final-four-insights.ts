#!/usr/bin/env tsx

import { Pool } from 'pg';
import OpenAI from 'openai';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || '',
});

// Insights that failed semantic validation
const failedInsights = [2, 3, 5, 18];

interface Insight {
  id: number;
  title: string;
  category: string | null;
  annualized_baseline: number | null;
  savings_percentage: number | null;
  savings_amount: number | null;
  filtered_transaction_count: number | null;
  hfm_entity: string | null;
  hfm_entities: any;
  hfm_cost_groups: string[] | null;
  baseline_time_period: string | null;
}

async function regenerateFinalFour() {
  console.log('\n🔧 Final Targeted Regeneration for 4 Failed Insights\n');
  console.log('='.repeat(80));

  for (const insightId of failedInsights) {
    const result = await pool.query(
      `SELECT id, title, category, annualized_baseline, savings_percentage, 
              savings_amount, filtered_transaction_count, hfm_entity,
              hfm_entities, hfm_cost_groups, baseline_time_period
       FROM ai_insights WHERE id = $1`,
      [insightId]
    );

    if (result.rows.length === 0) {
      console.log(`❌ Insight #${insightId} not found`);
      continue;
    }

    const insight: Insight = result.rows[0];

    console.log(`\n📊 Regenerating Insight #${insightId}: ${insight.title}`);
    console.log(`   Baseline: $${insight.annualized_baseline?.toLocaleString()}`);
    console.log(`   Savings: $${insight.savings_amount?.toLocaleString()}`);
    console.log(`   Transactions: ${insight.filtered_transaction_count}`);

    const baselineFormatted = formatDollarAmount(insight.annualized_baseline || 0);
    const savingsFormatted = formatDollarAmount(insight.savings_amount || 0);

    const hfmEntities = Array.isArray(insight.hfm_entities) 
      ? insight.hfm_entities.join(', ') 
      : (insight.hfm_entity || 'Multiple');

    const prompt = `You are a CFO writing an executive summary for a procurement savings insight.

CRITICAL STRUCTURAL REQUIREMENTS:
1. MUST place amounts in SEPARATE sentences (not same sentence with parentheses)

2. MUST use this EXACT format:
   - First sentence: "Our analysis revealed a baseline spend of ${baselineFormatted}"
   - Second sentence: "This presents an annual savings opportunity of ${savingsFormatted}"
   - Mention "${insight.filtered_transaction_count} transactions" somewhere

3. Use these EXACT dollar formats (do NOT round):
   - Baseline: ${baselineFormatted}
   - Savings: ${savingsFormatted}

4. Keywords placement:
   - Word "baseline" must come BEFORE the baseline amount
   - Word "savings" must come BEFORE the savings amount
   - Number must come BEFORE word "transactions"

INSIGHT DETAILS:
- Title: ${insight.title}
- HFM Entity: ${hfmEntities}
- Cost Group: ${insight.hfm_cost_groups?.join(', ') || 'Multiple'}
- Time Period: ${insight.baseline_time_period}
- Baseline: ${baselineFormatted} (MUST be in sentence with word "baseline")
- Savings: ${savingsFormatted} (MUST be in sentence with word "savings")
- Transactions: ${insight.filtered_transaction_count}
- Savings %: ${insight.savings_percentage}%

Write a 2-3 sentence executive summary that:
1. States "baseline spend of ${baselineFormatted}" (keyword before amount)
2. States "savings opportunity of ${savingsFormatted}" (keyword before amount)
3. Mentions the ${insight.filtered_transaction_count} transactions
4. Uses professional CFO-grade language
5. Places baseline and savings in SEPARATE sentences

EXAMPLE GOOD FORMAT:
"Our analysis of [X] transactions in [HFM context] revealed a baseline spend of [amount]. This presents an annual savings opportunity of [amount] through [strategy]."

DO NOT use: "$X in savings (Y% of $Z baseline)" - this causes validation failure.`;

    try {
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
          {
            role: 'system',
            content: 'You are a CFO writing executive summaries with precise financial reporting. Follow all structural requirements exactly.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 300,
      });

      const newSummary = completion.choices[0].message.content?.trim() || '';

      if (!newSummary) {
        console.log(`   ❌ Failed to generate summary`);
        continue;
      }

      // Update database
      await pool.query(
        'UPDATE ai_insights SET deep_dive_summary = $1, updated_at = NOW() WHERE id = $2',
        [newSummary, insightId]
      );

      console.log(`   ✅ Updated summary:`);
      console.log(`   "${newSummary}"`);
    } catch (error) {
      console.log(`   ❌ Error: ${error}`);
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log('✅ Final regeneration complete');
  await pool.end();
}

function formatDollarAmount(amount: number): string {
  if (amount >= 1_000_000) {
    const millions = amount / 1_000_000;
    return `$${millions.toFixed(2)}M`;
  } else if (amount >= 100_000) {
    const hundredK = amount / 1_000;
    return `$${hundredK.toFixed(1)}K`;
  } else if (amount >= 10_000) {
    const tenK = amount / 1_000;
    return `$${tenK.toFixed(1)}K`;
  } else {
    return `$${amount.toLocaleString()}`;
  }
}

regenerateFinalFour().catch(console.error);
