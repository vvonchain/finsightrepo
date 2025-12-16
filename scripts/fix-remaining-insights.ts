/**
 * Fix Remaining 12 Insights with $0 Baselines
 * 
 * This script explicitly maps simplified supplier/commodity names to actual database
 * values and recalculates baselines for insights that currently have $0.
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

// Explicit mappings based on database investigation
const SUPPLIER_MAP: Record<string, string> = {
  'Cyient': 'CYIENT, INC._US_70663922',
  'Airgas': 'AIRGAS USA LLC_US_69316438',
  'Quality Janitorial': 'QUALITY JANITORIAL GROUP INC._US_70680728'
}

const COMMODITY_MAP: Record<string, string> = {
  'IT Services': 'IT Consultant Services',
  'Managed Services': 'IT Consultant Services',
  'Technology Support': 'IT Consultant Services',
  'Software': 'Software-as-a-Service',
  'Licenses': 'Software-as-a-Service',
  'Marketing': 'Professional Services', // Best match in database
  'Advertising': 'Professional Services',
  'Prototyping': 'Production Equipment and Supplies',
  'Certification': 'Professional Services',
  'R&D': 'Professional Services',
  'Equipment Rental': 'Material Handling Equipment', // Closest match
  'Factory Equipment': 'Production Equipment and Supplies',
  'Equipment Maintenance': 'Equipment Maintenance and Calibration',
  'Service Contracts': 'MRO Services',
  'Production Equipment': 'Production Equipment and Supplies',
  'Manufacturing Equipment': 'Production Equipment and Supplies'
}

const ACCOUNT_MAP: Record<string, string> = {
  'IT Services': null, // Not in database
  'Technical Support': null,
  'Marketing': null,
  'Advertising': null,
  'Software': null,
  'Licenses': null,
  'IT': null
}

interface InsightToFix {
  id: number
  title: string
  filter_metadata: any
  hfm_entities: any
  hfm_cost_groups: any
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

async function fixInsightWithMapping(insight: InsightToFix): Promise<boolean> {
  console.log(`\n📊 Fixing Insight #${insight.id}: ${insight.title}`)
  
  const filterMeta = parseJSON(insight.filter_metadata) || {}
  const hfmEntities = parseJSON(insight.hfm_entities) || []
  const timePeriodYears = parseJSON(insight.time_period_years) || [2024]
  
  const whereClauses: string[] = []
  const correctedFilters: any = {}
  
  // Add HFM entity filter
  if (hfmEntities.length > 0) {
    const entityList = hfmEntities.map((e: string) => `'${e}'`).join(', ')
    whereClauses.push(`coupa_hfm_entity IN (${entityList})`)
  }
  
  // Add HFM cost groups filter
  if (insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0) {
    const costGroupList = insight.hfm_cost_groups.map((cg: string) => `'${cg}'`).join(', ')
    whereClauses.push(`coupa_hfm_cost_group IN (${costGroupList})`)
  }
  
  // Map and add supplier filter
  if (filterMeta.suppliers && filterMeta.suppliers.length > 0) {
    const mappedSuppliers = filterMeta.suppliers
      .map((s: string) => SUPPLIER_MAP[s] || s)
      .filter((s: string) => s)
    
    if (mappedSuppliers.length > 0) {
      const supplierList = mappedSuppliers.map((s: string) => `'${s.replace(/'/g, "''")}'`).join(', ')
      whereClauses.push(`baan_supplier IN (${supplierList})`)
      correctedFilters.suppliers = mappedSuppliers
      console.log(`  Mapped suppliers: ${mappedSuppliers.join(', ')}`)
    }
  }
  
  // Map and add commodity filter
  if (filterMeta.commodities && filterMeta.commodities.length > 0) {
    const mappedCommodities = filterMeta.commodities
      .map((c: string) => COMMODITY_MAP[c] || c)
      .filter((c: string) => c)
    
    if (mappedCommodities.length > 0) {
      const commodityList = mappedCommodities.map((c: string) => `'${c.replace(/'/g, "''")}'`).join(', ')
      whereClauses.push(`baan_commodity IN (${commodityList})`)
      correctedFilters.commodities = mappedCommodities
      console.log(`  Mapped commodities: ${mappedCommodities.join(', ')}`)
    }
  }
  
  // Skip account filters for now (none match in database)
  
  // Add fiscal year filter
  const yearList = timePeriodYears.map((y: number) => y).join(', ')
  whereClauses.push(`COALESCE(coupa_fiscal_year_number, baan_year) IN (${yearList})`)
  
  if (whereClauses.length === 0) {
    console.log(`  ⚠️  No valid filters - skipping`)
    return false
  }
  
  const whereClause = `WHERE ${whereClauses.join(' AND ')}`
  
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
  
  // Execute query
  const client = await pool.connect()
  try {
    const result = await client.query(evidenceSQL)
    
    let totalBaseline = 0
    let totalTxCount = 0
    
    for (const row of result.rows) {
      totalBaseline += parseFloat(row.total_spend || 0)
      totalTxCount += parseInt(row.transaction_count || 0)
    }
    
    // Calculate annualized baseline
    const annualizedBaseline = timePeriodYears.length > 1
      ? totalBaseline / timePeriodYears.length
      : totalBaseline
    
    console.log(`  Recalculated Baseline: $${annualizedBaseline.toLocaleString()}`)
    console.log(`  Transaction Count: ${totalTxCount.toLocaleString()}`)
    
    if (annualizedBaseline === 0) {
      console.log(`  ⚠️  Still $0 after mapping - filters don't match any data`)
      return false
    }
    
    // Recalculate savings (use 10% default)
    const savings = annualizedBaseline * 0.10
    const savingsLower = annualizedBaseline * 0.05
    const savingsUpper = annualizedBaseline * 0.25
    
    // Update insight
    await client.query(`
      UPDATE ai_insights
      SET
        annualized_baseline = $1,
        filtered_transaction_count = $2,
        evidence_sql = $3,
        savings_amount = $4,
        savings_lower_bound = $5,
        savings_upper_bound = $6,
        filter_metadata = $7,
        updated_at = NOW()
      WHERE id = $8
    `, [
      annualizedBaseline,
      totalTxCount,
      evidenceSQL,
      savings,
      savingsLower,
      savingsUpper,
      JSON.stringify({ ...filterMeta, ...correctedFilters }),
      insight.id
    ])
    
    console.log(`  ✅ Successfully fixed insight #${insight.id}`)
    return true
  } catch (error) {
    console.log(`  ❌ Error: ${error}`)
    return false
  } finally {
    client.release()
  }
}

async function fixRemainingInsights() {
  console.log('🔧 Fixing Remaining Insights with $0 Baselines...\n')
  console.log('='.repeat(80))
  
  const client = await pool.connect()
  
  try {
    // Get insights with $0 or very small baselines
    const result = await client.query<InsightToFix>(`
      SELECT 
        id,
        title,
        filter_metadata,
        hfm_entities,
        hfm_cost_groups,
        time_period_years
      FROM ai_insights
      WHERE annualized_baseline IS NULL 
        OR annualized_baseline = 0 
        OR annualized_baseline < 1000
      ORDER BY id
    `)
    
    console.log(`📋 Found ${result.rows.length} insights to fix\n`)
    
    let successCount = 0
    let failCount = 0
    
    for (const insight of result.rows) {
      const success = await fixInsightWithMapping(insight)
      if (success) {
        successCount++
      } else {
        failCount++
      }
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('📊 FIX SUMMARY')
    console.log('='.repeat(80))
    console.log(`\n✅ Successfully fixed: ${successCount}/${result.rows.length}`)
    console.log(`❌ Still need attention: ${failCount}/${result.rows.length}`)
    
  } catch (error) {
    console.error('❌ Fix failed:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run fix
fixRemainingInsights()
  .then(() => {
    console.log('\n✅ Fix completed')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Fix failed:', error)
    process.exit(1)
  })
