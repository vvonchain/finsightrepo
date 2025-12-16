import { Pool } from 'pg';
import { generateText } from 'ai';
import { openai } from '@ai-sdk/openai';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

function formatCurrency(amount: number): string {
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(1)}M`;
  } else if (amount >= 1000) {
    return `$${Math.round(amount / 1000)}K`;
  }
  return `$${Math.round(amount)}`;
}

function extractSection(fullText: string, sectionHeader: string): string {
  const patterns = [
    new RegExp(`\\*\\*${sectionHeader}:\\*\\*\\s*([\\s\\S]*?)(?=\\n\\s*\\*\\*|$)`, 'i'),
    new RegExp(`##\\s*${sectionHeader}\\s*([\\s\\S]*?)(?=\\n\\s*##|$)`, 'i'),
    new RegExp(`${sectionHeader}:\\s*([\\s\\S]*?)(?=\\n\\s*(?:Business Context|Key Findings|Recommendations):|$)`, 'i'),
  ];

  for (const pattern of patterns) {
    const match = fullText.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return '';
}

async function generateInsight10Summary() {
  const client = await pool.connect();

  try {
    // Fetch updated insight data
    const result = await client.query(
      `SELECT id, title, description, category, savings_amount, annualized_baseline
       FROM ai_insights 
       WHERE id = 10`
    );

    if (result.rows.length === 0) {
      throw new Error('Insight #10 not found');
    }

    const insight = result.rows[0];
    const savings = formatCurrency(insight.savings_amount || 0);
    const baseline = formatCurrency(insight.annualized_baseline || 0);

    console.log(`\n🔄 Generating Executive Summary for Insight #10`);
    console.log(`   Title: ${insight.title}`);
    console.log(`   Savings: ${savings}`);
    console.log(`   Baseline: ${baseline}`);
    console.log(`   Category: ${insight.category}\n`);

    const prompt = `Generate a CFO-grade executive summary for this procurement insight about early payment discount capture. Use exactly three sections with these headings:

**Business Context:**
- Provide 2-3 bullet points explaining why capturing early payment discounts matters
- Include the spend context and current state
- Explain the opportunity (2/10 net 30 terms means 2% discount if paid in 10 days instead of 30)

**Key Findings:**
- Provide 3-5 bullet points summarizing the analysis
- Include specific numbers: ${baseline} in eligible spend, ${savings} potential savings (1.5% capture rate)
- Note current discount capture rate is minimal
- Explain that common terms are 2/10 net 30 (2% discount for payment within 10 days)
- Be concise and data-driven

**Recommendations:**
- Provide 3-5 actionable bullet points for implementing early payment discount capture
- Be specific about process improvements (AP workflow, payment prioritization, supplier negotiation)
- Include expected outcomes
- Focus on cash management and working capital optimization

Insight Details:
Title: ${insight.title}
Category: ${insight.category}
Savings: ${savings}
Baseline: ${baseline}
Description: ${insight.description}

Format: Use markdown with section headings (**Section:**) and bullet points (-). Keep each bullet to 1-2 sentences maximum.

Output the three sections in order, separated by blank lines. Do not include any preamble or additional text.`;

    console.log('   📡 Calling GPT-4o API...');

    const { text: fullSummary } = await generateText({
      model: openai('gpt-4o'),
      prompt: prompt,
      temperature: 0.4,
    });

    console.log(`   ✓ Generated summary (${fullSummary.length} chars)\n`);

    // Extract the three sections
    const businessContext = extractSection(fullSummary, 'Business Context');
    const keyFindings = extractSection(fullSummary, 'Key Findings');
    const recommendations = extractSection(fullSummary, 'Recommendations');

    // Validate extraction
    if (!businessContext || !keyFindings || !recommendations) {
      console.warn('   ⚠️  Warning: Some sections were not properly extracted');
      console.warn(`      Business Context: ${businessContext ? '✓' : '✗'}`);
      console.warn(`      Key Findings: ${keyFindings ? '✓' : '✗'}`);
      console.warn(`      Recommendations: ${recommendations ? '✓' : '✗'}\n`);
    }

    // Update database
    console.log('   💾 Updating database...');
    await client.query(
      `UPDATE ai_insights
       SET business_context = $1,
           key_findings = $2,
           recommendations = $3,
           executive_summary = $4,
           updated_at = NOW()
       WHERE id = 10`,
      [businessContext, keyFindings, recommendations, fullSummary]
    );

    console.log('   ✅ Database updated successfully\n');

    // Display results
    console.log('═══════════════════════════════════════════════════════════════════');
    console.log('  GENERATED EXECUTIVE SUMMARY - INSIGHT #10');
    console.log('═══════════════════════════════════════════════════════════════════\n');
    
    console.log('**Business Context:**');
    console.log(businessContext);
    console.log('\n**Key Findings:**');
    console.log(keyFindings);
    console.log('\n**Recommendations:**');
    console.log(recommendations);
    console.log('\n═══════════════════════════════════════════════════════════════════');
    console.log('  ✅ COMPLETE');
    console.log('═══════════════════════════════════════════════════════════════════\n');

    return {
      success: true,
      businessContext,
      keyFindings,
      recommendations,
      fullSummary,
    };
  } catch (error: any) {
    console.error(`   ❌ Error: ${error.message}`);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

// Main execution
generateInsight10Summary()
  .then(() => {
    console.log('🎉 Insight #10 executive summary generation complete!');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Fatal error:', error.message);
    process.exit(1);
  });
