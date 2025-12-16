/**
 * Update all baseline and savings numbers in insights
 * 
 * This script updates numbers in:
 * - Executive Summary
 * - Business Context
 * - Key Findings
 * - Recommendations
 * 
 * Numbers are formatted consistently and bolded
 */

import Database from '../lib/database';

interface InsightUpdate {
  id: number;
  title: string;
  baseline: number;
  savings: number;
}

async function updateInsightNumbers() {
  const client = await Database.getClient();
  
  try {
    console.log('\n📊 Updating baseline and savings numbers in all insights...\n');
    
    // Fetch all insights with their current baseline and savings
    const result = await client.query(`
      SELECT 
        id,
        title,
        annualized_baseline,
        savings_amount,
        executive_summary,
        business_context,
        key_findings_json,
        recommendations_json
      FROM ai_insights
      ORDER BY id
    `);
    
    let updateCount = 0;
    
    for (const insight of result.rows) {
      const baseline = insight.annualized_baseline || 0;
      const savings = insight.savings_amount || 0;
      const baselineFormatted = `$${(baseline / 1000000).toFixed(1)}M`;
      const savingsFormatted = `$${(savings / 1000000).toFixed(1)}M`;
      const percentSavings = baseline > 0 ? ((savings / baseline) * 100).toFixed(1) : '0';
      
      console.log(`\nInsight #${insight.id}: ${insight.title}`);
      console.log(`  Current baseline: ${baselineFormatted}`);
      console.log(`  Current savings: ${savingsFormatted} (${percentSavings}%)`);
      
      // Update executive summary
      let executiveSummary = insight.executive_summary || '';
      executiveSummary = updateNumbersInText(executiveSummary, baseline, savings);
      
      // Update business context
      let businessContext = insight.business_context || '';
      businessContext = updateNumbersInText(businessContext, baseline, savings);
      
      // Update key findings
      let keyFindings = insight.key_findings_json || [];
      if (typeof keyFindings === 'string') {
        keyFindings = JSON.parse(keyFindings);
      }
      keyFindings = keyFindings.map((finding: any) => ({
        ...finding,
        finding: updateNumbersInText(finding.finding || '', baseline, savings)
      }));
      
      // Update recommendations
      let recommendations = insight.recommendations_json || [];
      if (typeof recommendations === 'string') {
        recommendations = JSON.parse(recommendations);
      }
      recommendations = recommendations.map((rec: any) => ({
        ...rec,
        recommendation: updateNumbersInText(rec.recommendation || '', baseline, savings),
        expected_impact: updateNumbersInText(rec.expected_impact || '', baseline, savings)
      }));
      
      // Save updates
      await client.query(`
        UPDATE ai_insights SET
          executive_summary = $2,
          business_context = $3,
          key_findings_json = $4,
          recommendations_json = $5,
          updated_at = NOW()
        WHERE id = $1
      `, [
        insight.id,
        executiveSummary,
        businessContext,
        JSON.stringify(keyFindings),
        JSON.stringify(recommendations)
      ]);
      
      updateCount++;
      console.log(`  ✓ Updated all sections`);
    }
    
    console.log(`\n✅ Successfully updated ${updateCount} insights\n`);
    
  } finally {
    client.release();
    await Database.close();
  }
}

/**
 * Update numbers in text with proper formatting and bolding
 */
function updateNumbersInText(text: string, baseline: number, savings: number): string {
  if (!text) return text;
  
  const baselineM = (baseline / 1000000).toFixed(1);
  const savingsM = (savings / 1000000).toFixed(1);
  const percentSavings = baseline > 0 ? ((savings / baseline) * 100).toFixed(1) : '0';
  
  // Replace various number formats with bolded versions
  // Baseline references
  text = text.replace(/\$[\d,]+\.?\d*M?\s*baseline/gi, `**$${baselineM}M** baseline`);
  text = text.replace(/baseline.*?\$[\d,]+\.?\d*M?/gi, `baseline of **$${baselineM}M**`);
  text = text.replace(/annual spend.*?\$[\d,]+\.?\d*M?/gi, `annual spend of **$${baselineM}M**`);
  
  // Savings references
  text = text.replace(/\$[\d,]+\.?\d*M?\s*savings/gi, `**$${savingsM}M** savings`);
  text = text.replace(/\$[\d,]+\.?\d*M?\s*in savings/gi, `**$${savingsM}M** in savings`);
  text = text.replace(/save\s+\$[\d,]+\.?\d*M?/gi, `save **$${savingsM}M**`);
  text = text.replace(/savings.*?\$[\d,]+\.?\d*M?/gi, `savings of **$${savingsM}M**`);
  
  // Percentage references
  text = text.replace(/\d+\.?\d*%\s*reduction/gi, `**${percentSavings}%** reduction`);
  text = text.replace(/\d+\.?\d*%\s*savings/gi, `**${percentSavings}%** savings`);
  text = text.replace(/reduce.*?by\s+\d+\.?\d*%/gi, `reduce by **${percentSavings}%**`);
  
  return text;
}

updateInsightNumbers()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('❌ Update failed:', error);
    process.exit(1);
  });
