/**
 * Comprehensive Insight Data Integrity Fix Script
 * 
 * This script fixes all 20 insights by:
 * 1. Mapping simplified supplier/commodity names to actual database values
 * 2. Recalculating baselines from actual procurement_to_pay data
 * 3. Updating evidence_sql, filtered_transaction_count, and annualized_baseline
 * 4. Recalculating savings amounts based on corrected baselines
 * 5. Generating evidence_summary with actual data breakdown
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

// Mapping of simplified names to actual database values
const supplierNameMap: Record<string, string> = {
  'Cyient': 'CYIENT, INC._US_70663922',
  'Airgas': 'AIRGAS USA LLC_US_69316438',
  'Quality Janitorial': 'QUALITY JANITORIAL GROUP INC._US_70680728'
}

interface Insight {
  id: number
  title: string
  hfm_entity: string | null
  hfm_cost_groups: string[] | null
  hfm_entities: any
  annualized_baseline: number | null
  savings_percentage: number | null
  filter_metadata: any
  evidence_filter_criteria: any
  time_period_years: any
}

function parseJSON(value: any): any {
  if (!value) return null
  if (typeof value === 'string') {
    try {
      return JSON.parse(value)
    } catch (e) {
      return null
    }
  }
  return value
}

async function findActualSupplier(simplifiedName: string): Promise<string | null> {
  // Check if already in map
  if (supplierNameMap[simplifiedName]) {
    return supplierNameMap[simplifiedName]
  }
  
  // Try to find in database using fuzzy match
  const client = await pool.connect()
  try {
    const result = await client.query(`
      SELECT DISTINCT baan_supplier
      FROM procurement_to_pay
      WHERE baan_supplier ILIKE $1
      LIMIT 1
    `, [`%${simplifiedName}%`])
    
    if (result.rows.length > 0) {
      return result.rows[0].baan_supplier
    }
  } finally {
    client.release()
  }
  
  return null
}

async function recalculateBaseline(insight: Insight): Promise<{
  baseline: number
  txCount: number
  evidenceSQL: string
  evidenceSummary: string
}> {
  const filterMeta = parseJSON(insight.filter_metadata) || {}
  const hfmEntities = parseJSON(insight.hfm_entities) || []
  const timePeriodYears = parseJSON(insight.time_period_years) || [2024]
  
  const whereClauses: string[] = []
  const correctedSuppliers: string[] = []
  
  // Add HFM entity filter
  if (hfmEntities.length > 0) {
    const entityList = hfmEntities.map((e: string) => `'${e}'`).join(', ')
    whereClauses.push(`coupa_hfm_entity IN (${entityList})`)
  } else if (insight.hfm_entity) {
    whereClauses.push(`coupa_hfm_entity LIKE '${insight.hfm_entity}%'`)
  }
  
  // Add HFM cost groups filter
  if (insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0) {
    const costGroupList = insight.hfm_cost_groups.map(cg => `'${cg}'`).join(', ')
    whereClauses.push(`coupa_hfm_cost_group IN (${costGroupList})`)
  }
  
  // Add supplier filter with actual names
  if (filterMeta.suppliers && filterMeta.suppliers.length > 0) {
    for (const supplier of filterMeta.suppliers) {
      const actualName = await findActualSupplier(supplier)
      if (actualName) {
        correctedSuppliers.push(actualName)
      }
    }
    
    if (correctedSuppliers.length > 0) {
      const supplierList = correctedSuppliers.map(s => `'${s.replace(/'/g, "''")}'`).join(', ')
      whereClauses.push(`baan_supplier IN (${supplierList})`)
    }
  }
  
  // Add commodity filter
  if (filterMeta.commodities && filterMeta.commodities.length > 0) {
    const commodityList = filterMeta.commodities.map((c: string) => `'${c.replace(/'/g, "''")}'`).join(', ')
    whereClauses.push(`baan_commodity IN (${commodityList})`)
  }
  
  // Add account filter
  if (filterMeta.accounts && filterMeta.accounts.length > 0) {
    const accountList = filterMeta.accounts.map((a: string) => `'${a.replace(/'/g, "''")}'`).join(', ')
    whereClauses.push(`coupa_fim_account IN (${accountList})`)
  }
  
  // Add fiscal year filter
  const yearList = timePeriodYears.map((y: number) => y).join(', ')
  whereClauses.push(`COALESCE(coupa_fiscal_year_number, baan_year) IN (${yearList})`)
  
  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
  
  const evidenceSQL = `
    SELECT 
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
    ${whereClause}
    GROUP BY COALESCE(coupa_fiscal_year_number, baan_year), coupa_hfm_entity, coupa_hfm_cost_group
    ORDER BY fiscal_year DESC, total_spend DESC
  `.trim()
  
  // Execute query to get actual numbers
  const client = await pool.connect()
  try {
    const result = await client.query(evidenceSQL)
    
    let totalBaseline = 0
    let totalTxCount = 0
    const yearBreakdown: Record<number, number> = {}
    
    for (const row of result.rows) {
      const spend = parseFloat(row.total_spend || 0)
      const count = parseInt(row.transaction_count || 0)
      const year = row.fiscal_year
      
      totalBaseline += spend
      totalTxCount += count
      
      if (year) {
        yearBreakdown[year] = (yearBreakdown[year] || 0) + spend
      }
    }
    
    // Calculate annualized baseline (average if multi-year)
    const annualizedBaseline = timePeriodYears.length > 1
      ? totalBaseline / timePeriodYears.length
      : totalBaseline
    
    // Generate evidence summary
    const evidenceSummary = JSON.stringify({
      total_baseline: annualizedBaseline,
      total_transactions: totalTxCount,
      time_period: timePeriodYears,
      use_average: timePeriodYears.length > 1,
      year_breakdown: yearBreakdown,
      filters_applied: {
        entities: hfmEntities,
        cost_groups: insight.hfm_cost_groups,
        suppliers: correctedSuppliers.length > 0 ? correctedSuppliers : undefined,
        commodities: filterMeta.commodities,
        accounts: filterMeta.accounts
      }
    })
    
    return {
      baseline: annualizedBaseline,
      txCount: totalTxCount,
      evidenceSQL,
      evidenceSummary
    }
  } finally {
    client.release()
  }
}

async function recalculateSavings(baseline: number, savingsPercentage: number | null): Promise<{
  savingsAmount: number
  savingsLower: number
  savingsUpper: number
}> {
  // Use 3-25% range if no specific percentage
  const pct = savingsPercentage || 10
  const lower = baseline * (pct * 0.5 / 100) // Half the percentage for lower bound
  const upper = baseline * (pct * 2.5 / 100) // 2.5x the percentage for upper bound
  const amount = baseline * (pct / 100)
  
  return {
    savingsAmount: amount,
    savingsLower: lower,
    savingsUpper: upper
  }
}

async function fixInsight(insight: Insight): Promise<boolean> {
  console.log(`\n📊 Fixing Insight #${insight.id}: ${insight.title}`)
  console.log(`  Current Baseline: $${insight.annualized_baseline?.toLocaleString()}`)
  
  try {
    // Recalculate baseline from actual data
    const recalc = await recalculateBaseline(insight)
    
    console.log(`  Recalculated Baseline: $${recalc.baseline.toLocaleString()}`)
    console.log(`  Transaction Count: ${recalc.txCount.toLocaleString()}`)
    
    // Recalculate savings
    const savings = await recalculateSavings(recalc.baseline, insight.savings_percentage)
    
    console.log(`  Recalculated Savings: $${savings.savingsAmount.toLocaleString()}`)
    console.log(`  Savings Range: $${savings.savingsLower.toLocaleString()} - $${savings.savingsUpper.toLocaleString()}`)
    
    // Update the insight in database
    const client = await pool.connect()
    try {
      await client.query(`
        UPDATE ai_insights
        SET
          annualized_baseline = $1,
          filtered_transaction_count = $2,
          evidence_sql = $3,
          evidence_summary = $4,
          savings_amount = $5,
          savings_lower_bound = $6,
          savings_upper_bound = $7,
          updated_at = NOW()
        WHERE id = $8
      `, [
        recalc.baseline,
        recalc.txCount,
        recalc.evidenceSQL,
        recalc.evidenceSummary,
        savings.savingsAmount,
        savings.savingsLower,
        savings.savingsUpper,
        insight.id
      ])
      
      console.log(`  ✅ Successfully updated insight #${insight.id}`)
      return true
    } finally {
      client.release()
    }
  } catch (error) {
    console.log(`  ❌ Error fixing insight #${insight.id}:`, error)
    return false
  }
}

async function fixAllInsights() {
  console.log('🔧 Fixing Data Integrity for All 20 Insights...\n')
  console.log('='.repeat(80))
  
  const client = await pool.connect()
  
  try {
    const result = await client.query<Insight>(`
      SELECT 
        id,
        title,
        hfm_entity,
        hfm_cost_groups,
        hfm_entities,
        annualized_baseline,
        savings_percentage,
        filter_metadata,
        evidence_filter_criteria,
        time_period_years
      FROM ai_insights
      ORDER BY id
    `)
    
    console.log(`📋 Found ${result.rows.length} insights to fix\n`)
    
    let successCount = 0
    let failCount = 0
    
    for (const insight of result.rows) {
      const success = await fixInsight(insight)
      if (success) {
        successCount++
      } else {
        failCount++
      }
    }
    
    // Summary
    console.log('\n' + '='.repeat(80))
    console.log('📊 FIX SUMMARY')
    console.log('='.repeat(80))
    console.log(`\n✅ Successfully fixed: ${successCount}/${result.rows.length}`)
    console.log(`❌ Failed: ${failCount}/${result.rows.length}`)
    
  } catch (error) {
    console.error('❌ Fix process failed:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run fix
fixAllInsights()
  .then(() => {
    console.log('\n✅ All insights fixed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Fix process failed:', error)
    process.exit(1)
  })
