/**
 * Fix Insight #3 Evidence SQL - Phase 1
 * 
 * Problem: Insight #3 uses overly restrictive filters that only capture
 * $18K (8 transactions) instead of $4.7M (350 transactions)
 * 
 * Root Cause:
 * - Uses IN ('LEAsheville') instead of LIKE 'LEAsheville%'
 * - Includes non-existent commodities ('Consulting', 'Advisory Services')
 * - Overly restrictive cost_group filter ('G&A')
 * 
 * Solution:
 * - Change to LIKE 'LEAsheville%' to capture all LEAsheville entities
 * - Remove non-existent commodities, keep only 'Professional Services'
 * - Remove cost_group filter to capture all cost groups
 * - Recalculate baseline and savings
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

const CORRECTED_EVIDENCE_SQL = `SELECT 
      COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
      coupa_hfm_entity as hfm_entity,
      coupa_hfm_cost_group as hfm_cost_group,
      COUNT(*) as transaction_count,
      SUM(
        CASE 
          WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
          ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
        END
      ) as total_spend
    FROM procurement_to_pay
    WHERE coupa_hfm_entity LIKE 'LEAsheville%'
      AND baan_commodity IN ('Professional Services')
      AND COALESCE(coupa_fiscal_year_number, baan_year) IN (2024)
    GROUP BY COALESCE(coupa_fiscal_year_number, baan_year), coupa_hfm_entity, coupa_hfm_cost_group
    ORDER BY fiscal_year DESC, total_spend DESC`

async function fixInsight3() {
  const client = await pool.connect()
  
  try {
    await client.query('BEGIN')
    
    console.log('🔍 PHASE 1: Fixing Insight #3 Evidence SQL\n')
    console.log('=' .repeat(80))
    
    // Step 1: Get current state
    console.log('\n📊 Step 1: Fetching current state of Insight #3...')
    const currentResult = await client.query(`
      SELECT 
        id,
        title,
        evidence_sql,
        annualized_baseline,
        filtered_transaction_count,
        savings_percentage,
        savings_amount
      FROM ai_insights
      WHERE id = 3
    `)
    
    if (currentResult.rows.length === 0) {
      console.error('❌ Insight #3 not found!')
      return
    }
    
    const insight = currentResult.rows[0]
    console.log(`\n📝 Current State:`)
    console.log(`   Title: ${insight.title}`)
    console.log(`   Baseline: $${parseFloat(insight.annualized_baseline).toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    console.log(`   Transactions: ${insight.filtered_transaction_count}`)
    console.log(`   Savings %: ${insight.savings_percentage}%`)
    console.log(`   Savings $: $${parseFloat(insight.savings_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    
    // Step 2: Test the corrected SQL
    console.log('\n🧪 Step 2: Testing corrected evidence_sql...')
    const testResult = await client.query(CORRECTED_EVIDENCE_SQL)
    
    // Sum up the results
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
    
    console.log(`\n✅ Corrected Results:`)
    console.log(`   Baseline: $${correctBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    console.log(`   Transactions: ${correctCount}`)
    
    // Show breakdown by entity and cost group
    console.log(`\n📋 Breakdown by HFM Entity and Cost Group:`)
    for (const row of testResult.rows) {
      console.log(`   ${row.hfm_entity} / ${row.hfm_cost_group}: $${parseFloat(row.total_spend).toLocaleString('en-US', { minimumFractionDigits: 2 })} (${row.transaction_count} tx)`)
    }
    
    // Step 3: Recalculate savings
    const savingsPercentage = parseFloat(insight.savings_percentage)
    const recalculatedSavings = (correctBaseline * savingsPercentage) / 100
    
    console.log(`\n💰 Recalculated Savings:`)
    console.log(`   $${correctBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} × ${savingsPercentage}% = $${recalculatedSavings.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    
    // Step 4: Show comparison
    const baselineDiff = correctBaseline - parseFloat(insight.annualized_baseline)
    const baselineDiffPct = (baselineDiff / parseFloat(insight.annualized_baseline)) * 100
    const savingsDiff = recalculatedSavings - parseFloat(insight.savings_amount)
    
    console.log(`\n📊 Impact Summary:`)
    console.log(`   Baseline change: +$${baselineDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })} (+${baselineDiffPct.toFixed(1)}%)`)
    console.log(`   Transaction change: +${correctCount - insight.filtered_transaction_count} transactions`)
    console.log(`   Savings change: +$${savingsDiff.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    
    // Step 5: Update the database
    console.log(`\n🔄 Step 3: Updating database...`)
    await client.query(`
      UPDATE ai_insights
      SET 
        evidence_sql = $1,
        annualized_baseline = $2,
        filtered_transaction_count = $3,
        savings_amount = $4,
        baseline_calculation_date = NOW(),
        updated_at = NOW()
      WHERE id = 3
    `, [CORRECTED_EVIDENCE_SQL, correctBaseline, correctCount, recalculatedSavings])
    
    await client.query('COMMIT')
    
    console.log(`\n✅ SUCCESS! Insight #3 has been updated.`)
    console.log(`\n📋 Final State:`)
    console.log(`   Baseline: $${correctBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} (was $${parseFloat(insight.annualized_baseline).toLocaleString('en-US', { minimumFractionDigits: 2 })})`)
    console.log(`   Transactions: ${correctCount} (was ${insight.filtered_transaction_count})`)
    console.log(`   Savings: $${recalculatedSavings.toLocaleString('en-US', { minimumFractionDigits: 2 })} (was $${parseFloat(insight.savings_amount).toLocaleString('en-US', { minimumFractionDigits: 2 })})`)
    
    console.log('\n' + '='.repeat(80))
    console.log('✅ PHASE 1 COMPLETE\n')
    
  } catch (error: any) {
    await client.query('ROLLBACK')
    console.error('❌ Error fixing Insight #3:', error.message)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run the fix
fixInsight3().catch(console.error)
