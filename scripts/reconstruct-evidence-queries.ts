/**
 * Reconstruct Evidence SQL Queries Script
 * 
 * This script reconstructs evidence_sql queries for all insights based on:
 * - filter_metadata (suppliers, commodities, accounts)
 * - evidence_filter_criteria
 * - hfm_entity and hfm_cost_groups
 * 
 * Then validates that the queries produce results matching stored annualized_baseline
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

interface Insight {
  id: number
  title: string
  hfm_entity: string | null
  hfm_cost_groups: string[] | null
  hfm_entities: any
  annualized_baseline: number | null
  filter_metadata: any
  evidence_filter_criteria: any
  baseline_source: string | null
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

function buildEvidenceSQL(insight: Insight): string {
  const filterMeta = parseJSON(insight.filter_metadata) || {}
  const criteria = parseJSON(insight.evidence_filter_criteria) || {}
  const hfmEntities = parseJSON(insight.hfm_entities) || []
  const timePeriodYears = parseJSON(insight.time_period_years) || [2024]
  
  // Start building SQL
  const whereClauses: string[] = []
  
  // Add HFM entity filter - use coupa_hfm_entity
  if (hfmEntities.length > 0) {
    const entityList = hfmEntities.map((e: string) => `'${e}'`).join(', ')
    whereClauses.push(`coupa_hfm_entity IN (${entityList})`)
  } else if (insight.hfm_entity) {
    whereClauses.push(`coupa_hfm_entity LIKE '${insight.hfm_entity}%'`)
  }
  
  // Add HFM cost groups filter - use coupa_hfm_cost_group
  if (insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0) {
    const costGroupList = insight.hfm_cost_groups.map(cg => `'${cg}'`).join(', ')
    whereClauses.push(`coupa_hfm_cost_group IN (${costGroupList})`)
  }
  
  // Add supplier filter - use baan_supplier
  if (filterMeta.suppliers && filterMeta.suppliers.length > 0) {
    const supplierList = filterMeta.suppliers.map((s: string) => `'${s.replace(/'/g, "''")}'`).join(', ')
    whereClauses.push(`baan_supplier IN (${supplierList})`)
  }
  
  // Add commodity filter - use baan_commodity
  if (filterMeta.commodities && filterMeta.commodities.length > 0) {
    const commodityList = filterMeta.commodities.map((c: string) => `'${c.replace(/'/g, "''")}'`).join(', ')
    whereClauses.push(`baan_commodity IN (${commodityList})`)
  }
  
  // Add account filter - use coupa_fim_account
  if (filterMeta.accounts && filterMeta.accounts.length > 0) {
    const accountList = filterMeta.accounts.map((a: string) => `'${a.replace(/'/g, "''")}'`).join(', ')
    whereClauses.push(`coupa_fim_account IN (${accountList})`)
  }
  
  // Add fiscal year filter - use COALESCE to handle both Baan and Coupa years
  const yearList = timePeriodYears.map((y: number) => y).join(', ')
  whereClauses.push(`COALESCE(coupa_fiscal_year_number, baan_year) IN (${yearList})`)
  
  // Build final SQL
  const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
  
  const sql = `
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
  
  return sql
}

async function executeAndValidate(insight: Insight, sql: string): Promise<{
  calculatedBaseline: number
  calculatedTxCount: number
  matched: boolean
  percentDiff: number
}> {
  const client = await pool.connect()
  
  try {
    const result = await client.query(sql)
    
    // Calculate total baseline
    let calculatedBaseline = 0
    let calculatedTxCount = 0
    
    for (const row of result.rows) {
      const spend = parseFloat(row.total_spend || 0)
      const count = parseInt(row.transaction_count || 0)
      
      calculatedBaseline += spend
      calculatedTxCount += count
    }
    
    // If multi-year, calculate average
    const timePeriodYears = parseJSON(insight.time_period_years) || [2024]
    if (timePeriodYears.length > 1) {
      calculatedBaseline = calculatedBaseline / timePeriodYears.length
    }
    
    // Compare with stored baseline
    const storedBaseline = insight.annualized_baseline || 0
    const percentDiff = storedBaseline > 0 
      ? Math.abs((calculatedBaseline - storedBaseline) / storedBaseline * 100)
      : 0
    
    const matched = percentDiff < 5 // 5% tolerance
    
    return {
      calculatedBaseline,
      calculatedTxCount,
      matched,
      percentDiff
    }
  } finally {
    client.release()
  }
}

async function updateInsight(
  insightId: number,
  evidenceSQL: string,
  txCount: number
): Promise<void> {
  const client = await pool.connect()
  
  try {
    await client.query(`
      UPDATE ai_insights
      SET 
        evidence_sql = $1,
        filtered_transaction_count = $2
      WHERE id = $3
    `, [evidenceSQL, txCount, insightId])
    
    console.log(`  ✅ Updated insight #${insightId} with evidence SQL and transaction count`)
  } finally {
    client.release()
  }
}

async function reconstructAllEvidence() {
  console.log('🔧 Reconstructing Evidence SQL for All Insights...\n')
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
        filter_metadata,
        evidence_filter_criteria,
        baseline_source,
        time_period_years
      FROM ai_insights
      ORDER BY id
    `)
    
    console.log(`📋 Found ${result.rows.length} insights to process\n`)
    
    let successCount = 0
    let mismatchCount = 0
    const mismatches: any[] = []
    
    for (const insight of result.rows) {
      console.log(`\n📊 Insight #${insight.id}: ${insight.title}`)
      console.log(`  Baseline Source: ${insight.baseline_source}`)
      console.log(`  Stored Baseline: $${insight.annualized_baseline?.toLocaleString()}`)
      
      // Build SQL
      const sql = buildEvidenceSQL(insight)
      console.log(`  Generated SQL: ${sql.substring(0, 100)}...`)
      
      // Execute and validate
      try {
        const validation = await executeAndValidate(insight, sql)
        
        console.log(`  Calculated Baseline: $${validation.calculatedBaseline.toLocaleString()}`)
        console.log(`  Calculated Tx Count: ${validation.calculatedTxCount.toLocaleString()}`)
        console.log(`  Difference: ${validation.percentDiff.toFixed(2)}%`)
        
        if (validation.matched) {
          console.log(`  ✅ MATCHED - Updating database`)
          await updateInsight(insight.id, sql, validation.calculatedTxCount)
          successCount++
        } else {
          console.log(`  ⚠️  MISMATCH - Difference exceeds 5% tolerance`)
          mismatchCount++
          mismatches.push({
            id: insight.id,
            title: insight.title,
            stored: insight.annualized_baseline,
            calculated: validation.calculatedBaseline,
            percentDiff: validation.percentDiff
          })
        }
      } catch (error) {
        console.log(`  ❌ ERROR executing SQL: ${error}`)
      }
    }
    
    // Summary
    console.log('\n' + '='.repeat(80))
    console.log('📊 RECONSTRUCTION SUMMARY')
    console.log('='.repeat(80))
    console.log(`\n✅ Successfully matched and updated: ${successCount}/${result.rows.length}`)
    console.log(`⚠️  Mismatches requiring review: ${mismatchCount}/${result.rows.length}`)
    
    if (mismatches.length > 0) {
      console.log('\n⚠️  INSIGHTS WITH MISMATCHES:')
      mismatches.forEach(m => {
        console.log(`\n  Insight #${m.id}: ${m.title}`)
        console.log(`    Stored: $${m.stored?.toLocaleString()}`)
        console.log(`    Calculated: $${m.calculated.toLocaleString()}`)
        console.log(`    Difference: ${m.percentDiff.toFixed(2)}%`)
      })
      
      // Save mismatch report
      const fs = require('fs')
      fs.writeFileSync('evidence-mismatches.json', JSON.stringify(mismatches, null, 2))
      console.log(`\n📄 Mismatch details saved to: evidence-mismatches.json`)
    }
    
  } catch (error) {
    console.error('❌ Reconstruction failed:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run reconstruction
reconstructAllEvidence()
  .then(() => {
    console.log('\n✅ Reconstruction completed')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Reconstruction failed:', error)
    process.exit(1)
  })
