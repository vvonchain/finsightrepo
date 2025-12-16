/**
 * Fix Doubled Baselines - Phase 3
 * 
 * Root Cause: 6 insights have evidence_sql that queries BOTH 2023 AND 2024:
 *   WHERE ... COALESCE(coupa_fiscal_year_number, baan_year) IN (2023, 2024)
 * 
 * This creates a 2-year sum, which was then halved to get an "average annual baseline"
 * But for annualized baselines, we should use the most recent year (2024) only.
 * 
 * Fix: Update evidence_sql to query only 2024, which will give us the correct
 * single-year annualized baseline.
 * 
 * Affected Insights:
 * - #2: Manufacturing Services ($6.2M → $12.3M)
 * - #5: Marketing Agency ($1.3M → $2.6M)
 * - #7: Technology Stack ($56K → $112K)
 * - #11: Equipment Rental ($804K → $1.6M)
 * - #17: Janitorial Services ($412K → $825K)
 * - #20: Production Equipment ($99K → $198K)
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

const AFFECTED_INSIGHT_IDS = [2, 5, 7, 11, 17, 20]

async function fixDoubledBaselines() {
  const client = await pool.connect()
  
  try {
    await client.query('BEGIN')
    
    console.log('🔍 PHASE 3: Fixing Doubled Baselines\n')
    console.log('=' .repeat(80))
    console.log('\nRoot Cause: Insights query both 2023 AND 2024, creating 2-year sum')
    console.log('Fix: Update evidence_sql to query only 2024 for single-year baseline\n')
    console.log('=' .repeat(80))
    
    const results = []
    
    for (const insightId of AFFECTED_INSIGHT_IDS) {
      console.log(`\n🔎 Insight #${insightId}`)
      console.log('-'.repeat(80))
      
      // Get current insight data
      const insightResult = await client.query(`
        SELECT 
          id,
          title,
          evidence_sql,
          annualized_baseline,
          filtered_transaction_count,
          savings_percentage,
          savings_amount
        FROM ai_insights
        WHERE id = $1
      `, [insightId])
      
      if (insightResult.rows.length === 0) {
        console.log(`   ⚠️  Insight not found - skipping`)
        continue
      }
      
      const insight = insightResult.rows[0]
      console.log(`   Title: ${insight.title}`)
      
      // Check if evidence_sql queries both years
      if (!insight.evidence_sql.includes('IN (2023, 2024)')) {
        console.log(`   ⚠️  Does not query both 2023 and 2024 - skipping`)
        continue
      }
      
      console.log(`   Current baseline: $${parseFloat(insight.annualized_baseline).toLocaleString('en-US', { minimumFractionDigits: 2 })} (${insight.filtered_transaction_count} tx)`)
      
      // Fix: Replace "IN (2023, 2024)" with "IN (2024)"
      const fixedEvidenceSql = insight.evidence_sql.replace(
        /IN\s*\(\s*2023\s*,\s*2024\s*\)/gi,
        'IN (2024)'
      )
      
      console.log(`   ✅ Updated evidence_sql to query only 2024`)
      
      // Execute the fixed SQL to get correct baseline
      const testResult = await client.query(fixedEvidenceSql)
      
      let correctBaseline = 0
      let correctCount = 0
      
      for (const row of testResult.rows) {
        if (row.total_spend !== undefined && row.total_spend !== null) {
          correctBaseline += parseFloat(row.total_spend.toString())
        }
        if (row.transaction_count !== undefined && row.transaction_count !== null) {
          correctCount += parseInt(row.transaction_count.toString(), 10)
        }
      }
      
      // Recalculate savings
      const savingsPercentage = parseFloat(insight.savings_percentage)
      const recalculatedSavings = (correctBaseline * savingsPercentage) / 100
      
      console.log(`   Corrected baseline: $${correctBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${correctCount} tx)`)
      console.log(`   Corrected savings: $${recalculatedSavings.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
      
      const baselineDiff = correctBaseline - parseFloat(insight.annualized_baseline)
      const baselineDiffPct = (baselineDiff / parseFloat(insight.annualized_baseline)) * 100
      
      console.log(`   Change: +$${baselineDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })} (+${baselineDiffPct.toFixed(1)}%)`)
      
      // Update database
      console.log(`   🔄 Updating database...`)
      await client.query(`
        UPDATE ai_insights
        SET 
          evidence_sql = $1,
          annualized_baseline = $2,
          filtered_transaction_count = $3,
          savings_amount = $4,
          baseline_calculation_date = NOW(),
          updated_at = NOW()
        WHERE id = $5
      `, [fixedEvidenceSql, correctBaseline, correctCount, recalculatedSavings, insightId])
      
      console.log(`   ✅ Updated successfully`)
      
      results.push({
        insight_id: insightId,
        title: insight.title,
        old_baseline: parseFloat(insight.annualized_baseline),
        new_baseline: correctBaseline,
        old_count: insight.filtered_transaction_count,
        new_count: correctCount,
        old_savings: parseFloat(insight.savings_amount),
        new_savings: recalculatedSavings,
        change_pct: baselineDiffPct
      })
    }
    
    await client.query('COMMIT')
    
    // Print summary
    console.log('\n' + '='.repeat(80))
    console.log('📋 PHASE 3 SUMMARY')
    console.log('='.repeat(80))
    
    console.log(`\nFixed ${results.length} insights with doubled baselines:\n`)
    
    results.forEach(result => {
      console.log(`Insight #${result.insight_id}: ${result.title}`)
      console.log(`   Baseline: $${result.old_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} → $${result.new_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} (+${result.change_pct.toFixed(1)}%)`)
      console.log(`   Savings: $${result.old_savings.toLocaleString('en-US', { minimumFractionDigits: 2 })} → $${result.new_savings.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
      console.log()
    })
    
    console.log('=' .repeat(80))
    console.log('✅ PHASE 3 COMPLETE\n')
    
  } catch (error: any) {
    await client.query('ROLLBACK')
    console.error('❌ Error fixing doubled baselines:', error.message)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run the fix
fixDoubledBaselines().catch(console.error)
