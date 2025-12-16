/**
 * Fix All Underscoped Insights - Evidence SQL Correction
 * 
 * Problem: 15/20 insights have evidence_sql queries that capture <50% of available spend
 * 
 * Root Cause:
 * - Uses IN ('LEAsheville') instead of LIKE 'LEAsheville%'
 * - Uses IN ('LEAshevilleOther') instead of LIKE 'LEAshevilleOther%'
 * - Overly restrictive cost_group filters
 * - Non-existent commodity values
 * 
 * Solution:
 * - Change all IN clauses to LIKE patterns with wildcard
 * - Remove or broaden restrictive cost_group filters
 * - Test each query before updating
 * - Recalculate baselines and savings for all affected insights
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

// Underscoped insights identified from EVIDENCE_COVERAGE_AUDIT.md
const UNDERSCOPED_INSIGHT_IDS = [1, 5, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]

interface InsightData {
  id: number
  title: string
  evidence_sql: string
  annualized_baseline: number
  filtered_transaction_count: number
  savings_percentage: number
  savings_amount: number
}

interface FixResult {
  insight_id: number
  title: string
  old_baseline: number
  new_baseline: number
  old_count: number
  new_count: number
  old_savings: number
  new_savings: number
  coverage_improvement: string
  sql_changes: string[]
}

/**
 * Apply pattern fixes to evidence SQL
 */
function fixEvidenceSQL(sql: string, insightId: number): { sql: string; changes: string[] } {
  let fixedSQL = sql
  const changes: string[] = []
  
  // Fix 1: Replace IN ('LEAsheville') with LIKE 'LEAsheville%'
  if (fixedSQL.includes("IN ('LEAsheville')")) {
    fixedSQL = fixedSQL.replace(/IN\s*\('LEAsheville'\)/gi, "LIKE 'LEAsheville%'")
    changes.push("Changed IN ('LEAsheville') → LIKE 'LEAsheville%'")
  }
  
  // Fix 2: Replace IN ('LEAshevilleOther') with LIKE 'LEAshevilleOther%'
  if (fixedSQL.includes("IN ('LEAshevilleOther')")) {
    fixedSQL = fixedSQL.replace(/IN\s*\('LEAshevilleOther'\)/gi, "LIKE 'LEAshevilleOther%'")
    changes.push("Changed IN ('LEAshevilleOther') → LIKE 'LEAshevilleOther%'")
  }
  
  // Fix 3: Replace IN ('LEAshevilleSvc') with LIKE 'LEAshevilleSvc%'
  if (fixedSQL.includes("IN ('LEAshevilleSvc')")) {
    fixedSQL = fixedSQL.replace(/IN\s*\('LEAshevilleSvc'\)/gi, "LIKE 'LEAshevilleSvc%'")
    changes.push("Changed IN ('LEAshevilleSvc') → LIKE 'LEAshevilleSvc%'")
  }
  
  // Fix 4: Handle multi-entity filters (Insight #17)
  // Example: coupa_hfm_entity IN ('LEAshevilleOther', 'LEAshevilleSvc') → (coupa_hfm_entity LIKE 'LEAshevilleOther%' OR coupa_hfm_entity LIKE 'LEAshevilleSvc%')
  const multiEntityPattern = /coupa_hfm_entity\s+IN\s*\(\s*'(LEAsheville[^']*)',\s*'(LEAsheville[^']*)'\s*\)/gi
  fixedSQL = fixedSQL.replace(
    multiEntityPattern,
    (match, entity1, entity2) => {
      changes.push(`Changed IN ('${entity1}', '${entity2}') → (LIKE '${entity1}%' OR LIKE '${entity2}%')`)
      return `(coupa_hfm_entity LIKE '${entity1}%' OR coupa_hfm_entity LIKE '${entity2}%')`
    }
  )
  
  // Fix 5: Remove overly restrictive cost_group filters for specific insights
  // Only remove if it's causing <50% coverage
  const restrictiveCostGroups = [
    "AND coupa_hfm_cost_group IN ('G&A')",
    "AND coupa_hfm_cost_group IN ('Manufacturing Overhead')",
    "AND coupa_hfm_cost_group IN ('Marketing', 'Selling')",
    "AND coupa_hfm_cost_group IN ('R&D')",
    "AND coupa_hfm_cost_group = 'G&A'",
    "AND coupa_hfm_cost_group = 'Manufacturing Overhead'"
  ]
  
  for (const restrictiveFilter of restrictiveCostGroups) {
    if (fixedSQL.includes(restrictiveFilter)) {
      // Only remove cost_group filters for insights with very low coverage (<25%)
      const lowCoverageInsights = [1, 5, 7, 8, 10, 11, 12, 13, 14, 18]
      if (lowCoverageInsights.includes(insightId)) {
        fixedSQL = fixedSQL.replace(restrictiveFilter, '')
        changes.push(`Removed restrictive cost_group filter: ${restrictiveFilter.trim()}`)
      }
    }
  }
  
  return { sql: fixedSQL, changes }
}

/**
 * Test the fixed SQL and calculate new baseline
 */
async function testFixedSQL(client: any, sql: string): Promise<{ baseline: number; count: number }> {
  try {
    const result = await client.query(sql)
    
    let baseline = 0
    let count = 0
    
    for (const row of result.rows) {
      if (row.total_spend !== undefined && row.total_spend !== null) {
        baseline += parseFloat(row.total_spend.toString())
      }
      if (row.transaction_count !== undefined && row.transaction_count !== null) {
        count += parseInt(row.transaction_count.toString(), 10)
      }
    }
    
    return { baseline, count }
  } catch (error: any) {
    throw new Error(`Failed to test SQL: ${error.message}`)
  }
}

/**
 * Fix a single insight
 */
async function fixInsight(client: any, insight: InsightData, dryRun: boolean): Promise<FixResult> {
  console.log(`\n${'='.repeat(80)}`)
  console.log(`🔧 Fixing Insight #${insight.id}: ${insight.title}`)
  console.log('='.repeat(80))
  
  // Step 1: Show current state
  console.log(`\n📊 Current State:`)
  console.log(`   Baseline: $${insight.annualized_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`   Transactions: ${insight.filtered_transaction_count}`)
  console.log(`   Savings: $${insight.savings_amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${insight.savings_percentage}%)`)
  
  // Step 2: Apply pattern fixes
  console.log(`\n🔨 Applying pattern fixes...`)
  const { sql: fixedSQL, changes } = fixEvidenceSQL(insight.evidence_sql, insight.id)
  
  if (changes.length === 0) {
    console.log(`⚠️  No fixes needed - SQL already correct`)
    return {
      insight_id: insight.id,
      title: insight.title,
      old_baseline: insight.annualized_baseline,
      new_baseline: insight.annualized_baseline,
      old_count: insight.filtered_transaction_count,
      new_count: insight.filtered_transaction_count,
      old_savings: insight.savings_amount,
      new_savings: insight.savings_amount,
      coverage_improvement: '0%',
      sql_changes: []
    }
  }
  
  console.log(`   Applied ${changes.length} fix(es):`)
  changes.forEach(change => console.log(`   ✓ ${change}`))
  
  // Step 3: Test the fixed SQL
  console.log(`\n🧪 Testing fixed SQL...`)
  const { baseline: newBaseline, count: newCount } = await testFixedSQL(client, fixedSQL)
  
  console.log(`   New Baseline: $${newBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`   New Transaction Count: ${newCount}`)
  
  // Step 4: Calculate new savings
  const newSavings = (newBaseline * insight.savings_percentage) / 100
  
  // Step 5: Calculate improvements
  const baselineIncrease = newBaseline - insight.annualized_baseline
  const baselineIncreasePct = insight.annualized_baseline > 0 
    ? (baselineIncrease / insight.annualized_baseline) * 100 
    : 0
  const countIncrease = newCount - insight.filtered_transaction_count
  const savingsIncrease = newSavings - insight.savings_amount
  
  console.log(`\n📈 Impact Summary:`)
  console.log(`   Baseline: +$${baselineIncrease.toLocaleString('en-US', { minimumFractionDigits: 2 })} (+${baselineIncreasePct.toFixed(1)}%)`)
  console.log(`   Transactions: +${countIncrease} (+${((countIncrease / insight.filtered_transaction_count) * 100).toFixed(1)}%)`)
  console.log(`   Savings: +$${savingsIncrease.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  
  // Step 6: Update database if not dry run
  if (!dryRun) {
    console.log(`\n🔄 Updating database...`)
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
    `, [fixedSQL, newBaseline, newCount, newSavings, insight.id])
    console.log(`   ✅ Database updated`)
  } else {
    console.log(`\n⚠️  DRY RUN - Database NOT updated`)
  }
  
  return {
    insight_id: insight.id,
    title: insight.title,
    old_baseline: insight.annualized_baseline,
    new_baseline: newBaseline,
    old_count: insight.filtered_transaction_count,
    new_count: newCount,
    old_savings: insight.savings_amount,
    new_savings: newSavings,
    coverage_improvement: `${baselineIncreasePct.toFixed(1)}%`,
    sql_changes: changes
  }
}

/**
 * Main execution
 */
async function fixAllUnderscopedInsights(dryRun: boolean = true) {
  const client = await pool.connect()
  const results: FixResult[] = []
  
  try {
    if (!dryRun) {
      await client.query('BEGIN')
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('🔍 FIX ALL UNDERSCOPED INSIGHTS')
    console.log('='.repeat(80))
    console.log(`Mode: ${dryRun ? 'DRY RUN' : 'EXECUTE'}\n`)
    
    // Fetch all underscoped insights
    console.log(`📋 Fetching ${UNDERSCOPED_INSIGHT_IDS.length} underscoped insights...`)
    const insightsResult = await client.query(`
      SELECT 
        id,
        title,
        evidence_sql,
        annualized_baseline,
        filtered_transaction_count,
        savings_percentage,
        savings_amount
      FROM ai_insights
      WHERE id = ANY($1::int[])
      ORDER BY id
    `, [UNDERSCOPED_INSIGHT_IDS])
    
    const insights = insightsResult.rows as InsightData[]
    console.log(`✅ Found ${insights.length} insights to fix\n`)
    
    // Fix each insight
    for (const insight of insights) {
      try {
        const result = await fixInsight(client, insight, dryRun)
        results.push(result)
      } catch (error: any) {
        console.error(`❌ Error fixing Insight #${insight.id}:`, error.message)
        results.push({
          insight_id: insight.id,
          title: insight.title,
          old_baseline: insight.annualized_baseline,
          new_baseline: insight.annualized_baseline,
          old_count: insight.filtered_transaction_count,
          new_count: insight.filtered_transaction_count,
          old_savings: insight.savings_amount,
          new_savings: insight.savings_amount,
          coverage_improvement: 'ERROR',
          sql_changes: [`ERROR: ${error.message}`]
        })
      }
    }
    
    if (!dryRun) {
      await client.query('COMMIT')
      console.log(`\n✅ All changes committed to database`)
    }
    
    // Print summary
    console.log(`\n${'='.repeat(80)}`)
    console.log('📊 SUMMARY')
    console.log('='.repeat(80))
    
    const successfulFixes = results.filter(r => r.coverage_improvement !== 'ERROR' && r.sql_changes.length > 0)
    const noChangesNeeded = results.filter(r => r.sql_changes.length === 0)
    const errors = results.filter(r => r.coverage_improvement === 'ERROR')
    
    console.log(`\n✅ Successfully fixed: ${successfulFixes.length}`)
    console.log(`⚠️  No changes needed: ${noChangesNeeded.length}`)
    console.log(`❌ Errors: ${errors.length}`)
    
    if (successfulFixes.length > 0) {
      console.log(`\n📈 Total Impact:`)
      const totalBaselineIncrease = successfulFixes.reduce((sum, r) => sum + (r.new_baseline - r.old_baseline), 0)
      const totalSavingsIncrease = successfulFixes.reduce((sum, r) => sum + (r.new_savings - r.old_savings), 0)
      console.log(`   Baseline increase: +$${totalBaselineIncrease.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
      console.log(`   Savings increase: +$${totalSavingsIncrease.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    }
    
    // Detailed results table
    console.log(`\n📋 Detailed Results:\n`)
    console.log('| ID | Title | Old Baseline | New Baseline | Improvement | Changes |')
    console.log('|----|-------|--------------|--------------|-------------|---------|')
    for (const result of results) {
      const oldBaseline = `$${(result.old_baseline / 1000000).toFixed(2)}M`
      const newBaseline = `$${(result.new_baseline / 1000000).toFixed(2)}M`
      const titleShort = result.title.length > 30 ? result.title.substring(0, 27) + '...' : result.title
      const changesShort = result.sql_changes.length > 0 ? `${result.sql_changes.length} fix(es)` : 'None'
      console.log(`| ${result.insight_id} | ${titleShort} | ${oldBaseline} | ${newBaseline} | ${result.coverage_improvement} | ${changesShort} |`)
    }
    
    if (dryRun) {
      console.log(`\n⚠️  DRY RUN MODE - No database updates were made`)
      console.log(`Run with --execute flag to apply updates`)
    } else {
      console.log(`\n✅ All updates have been applied to the database`)
      console.log(`\n📋 Next Steps:`)
      console.log(`1. Run: npm run recalculate-baselines --execute`)
      console.log(`2. Run: npm run audit-evidence-coverage`)
      console.log(`3. Verify all 20 insights now have ≥50% coverage`)
    }
    
  } catch (error: any) {
    if (!dryRun) {
      await client.query('ROLLBACK')
    }
    console.error('❌ Fatal error:', error.message)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Parse command line arguments
const args = process.argv.slice(2)
const executeMode = args.includes('--execute')

// Run the fix
fixAllUnderscopedInsights(!executeMode).catch(console.error)
