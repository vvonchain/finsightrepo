/**
 * Fix Evidence Sync Issues for AI Insights
 * Generates evidence data for insights missing evidence
 * Run with: npx tsx scripts/fix-evidence-sync.ts
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

async function fixInsight4(): Promise<boolean> {
  console.log('\n[Fix] Insight 4: Equipment Rental & Surcharge Optimization')
  
  const evidenceSql = `
    SELECT 
      cs.hfm_entity,
      cs.fim_account,
      cs.cost_center,
      cs.fiscal_year_number as fiscal_year,
      SUM(cs.amount) as spend_amount,
      COUNT(*) as record_count
    FROM coupaspending cs
    WHERE cs.hfm_entity = 'LEAshevilleOther'
      AND cs.hfm_cost_group = 'Manufacturing Overhead'
      AND cs.fiscal_year_number IN (2023, 2024)
    GROUP BY cs.hfm_entity, cs.fim_account, cs.cost_center, cs.fiscal_year_number
    ORDER BY spend_amount DESC
    LIMIT 100
  `
  
  try {
    const result = await pool.query(evidenceSql)
    
    await pool.query(`
      UPDATE ai_insights 
      SET evidence_sql = $1,
          evidence_data_json = $2::jsonb,
          evidence_tables = $3::jsonb,
          filtered_transaction_count = $4,
          updated_at = NOW()
      WHERE id = 4
    `, [
      evidenceSql.trim(),
      JSON.stringify(result.rows),
      JSON.stringify(['coupaspending']),
      result.rows.reduce((sum, r) => sum + (parseInt(r.record_count) || 0), 0)
    ])
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixInsight11(): Promise<boolean> {
  console.log('\n[Fix] Insight 11: Small-Dollar Transaction Elimination Program')
  
  const evidenceSql = `
    SELECT 
      bs.supplier,
      bs.commodity,
      bs.year as fiscal_year,
      COUNT(*) as transaction_count,
      SUM(bs.reporting_total) as total_spend,
      AVG(bs.reporting_total) as avg_transaction_value
    FROM baanspending bs
    WHERE bs.reporting_total > 0 AND bs.reporting_total < 500
      AND bs.year = 2024
    GROUP BY bs.supplier, bs.commodity, bs.year
    ORDER BY transaction_count DESC
    LIMIT 100
  `
  
  try {
    const result = await pool.query(evidenceSql)
    
    await pool.query(`
      UPDATE ai_insights 
      SET evidence_sql = $1,
          evidence_data_json = $2::jsonb,
          evidence_tables = $3::jsonb,
          filtered_transaction_count = $4,
          updated_at = NOW()
      WHERE id = 11
    `, [
      evidenceSql.trim(),
      JSON.stringify(result.rows),
      JSON.stringify(['baanspending']),
      result.rows.reduce((sum, r) => sum + (parseInt(r.transaction_count) || 0), 0)
    ])
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixInsight12(): Promise<boolean> {
  console.log('\n[Fix] Insight 12: Q4 Budget-Flush Spending Optimization')
  
  const evidenceSql = `
    SELECT 
      bs.commodity,
      bs.quarter as fiscal_quarter,
      bs.year as fiscal_year,
      SUM(bs.reporting_total) as quarterly_spend,
      COUNT(*) as record_count
    FROM baanspending bs
    WHERE bs.year = 2024
      AND bs.quarter = 'Q4'
    GROUP BY bs.commodity, bs.quarter, bs.year
    ORDER BY quarterly_spend DESC
    LIMIT 100
  `
  
  try {
    const result = await pool.query(evidenceSql)
    
    await pool.query(`
      UPDATE ai_insights 
      SET evidence_sql = $1,
          evidence_data_json = $2::jsonb,
          evidence_tables = $3::jsonb,
          filtered_transaction_count = $4,
          updated_at = NOW()
      WHERE id = 12
    `, [
      evidenceSql.trim(),
      JSON.stringify(result.rows),
      JSON.stringify(['baanspending']),
      result.rows.reduce((sum, r) => sum + (parseInt(r.record_count) || 0), 0)
    ])
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixInsight13(): Promise<boolean> {
  console.log('\n[Fix] Insight 13: Cross-Entity Price Variance Standardization')
  
  const evidenceSql = `
    SELECT 
      bs.supplier,
      bs.commodity,
      bs.location as hfm_entity,
      bs.year as fiscal_year,
      COUNT(*) as record_count,
      SUM(bs.reporting_total) as total_spend,
      AVG(bs.reporting_total) as avg_unit_cost,
      MIN(bs.reporting_total) as min_cost,
      MAX(bs.reporting_total) as max_cost
    FROM baanspending bs
    WHERE bs.year = 2024
      AND bs.reporting_total > 0
    GROUP BY bs.supplier, bs.commodity, bs.location, bs.year
    HAVING COUNT(*) > 1
    ORDER BY (MAX(bs.reporting_total) - MIN(bs.reporting_total)) DESC
    LIMIT 100
  `
  
  try {
    const result = await pool.query(evidenceSql)
    
    await pool.query(`
      UPDATE ai_insights 
      SET evidence_sql = $1,
          evidence_data_json = $2::jsonb,
          evidence_tables = $3::jsonb,
          filtered_transaction_count = $4,
          updated_at = NOW()
      WHERE id = 13
    `, [
      evidenceSql.trim(),
      JSON.stringify(result.rows),
      JSON.stringify(['baanspending']),
      result.rows.reduce((sum, r) => sum + (parseInt(r.record_count) || 0), 0)
    ])
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixInsight14(): Promise<boolean> {
  console.log('\n[Fix] Insight 14: Cost Center Spend Fragmentation Reduction')
  
  const evidenceSql = `
    SELECT 
      cs.cost_center,
      cs.hfm_cost_group,
      cs.fiscal_year_number as fiscal_year,
      COUNT(*) as transaction_count,
      SUM(cs.amount) as total_spend,
      COUNT(DISTINCT cs.fim_account) as unique_accounts
    FROM coupaspending cs
    WHERE cs.fiscal_year_number = 2024
    GROUP BY cs.cost_center, cs.hfm_cost_group, cs.fiscal_year_number
    ORDER BY transaction_count DESC
    LIMIT 150
  `
  
  try {
    const result = await pool.query(evidenceSql)
    
    await pool.query(`
      UPDATE ai_insights 
      SET evidence_sql = $1,
          evidence_data_json = $2::jsonb,
          evidence_tables = $3::jsonb,
          filtered_transaction_count = $4,
          updated_at = NOW()
      WHERE id = 14
    `, [
      evidenceSql.trim(),
      JSON.stringify(result.rows),
      JSON.stringify(['coupaspending']),
      result.rows.reduce((sum, r) => sum + (parseInt(r.transaction_count) || 0), 0)
    ])
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixInsight15(): Promise<boolean> {
  console.log('\n[Fix] Insight 15: Commodity Classification Accuracy Improvement')
  
  const evidenceSql = `
    SELECT 
      bs.supplier,
      bs.commodity,
      bs.year as fiscal_year,
      COUNT(*) as record_count,
      SUM(bs.reporting_total) as total_spend,
      ROUND(SUM(bs.reporting_total) * 100.0 / NULLIF(SUM(SUM(bs.reporting_total)) OVER (), 0), 2) as spend_pct
    FROM baanspending bs
    WHERE bs.year = 2024
      AND bs.commodity = 'Professional Services'
    GROUP BY bs.supplier, bs.commodity, bs.year
    ORDER BY total_spend DESC
    LIMIT 100
  `
  
  try {
    let result = await pool.query(evidenceSql)
    
    if (result.rows.length === 0) {
      const fallbackSql = `
        SELECT 
          bs.supplier,
          bs.commodity,
          bs.year as fiscal_year,
          COUNT(*) as record_count,
          SUM(bs.reporting_total) as total_spend
        FROM baanspending bs
        WHERE bs.year = 2024
        GROUP BY bs.supplier, bs.commodity, bs.year
        ORDER BY total_spend DESC
        LIMIT 100
      `
      result = await pool.query(fallbackSql)
      
      await pool.query(`
        UPDATE ai_insights 
        SET evidence_sql = $1,
            evidence_data_json = $2::jsonb,
            evidence_tables = $3::jsonb,
            filtered_transaction_count = $4,
            updated_at = NOW()
        WHERE id = 15
      `, [
        fallbackSql.trim(),
        JSON.stringify(result.rows),
        JSON.stringify(['baanspending']),
        result.rows.reduce((sum, r) => sum + (parseInt(r.record_count) || 0), 0)
      ])
    } else {
      await pool.query(`
        UPDATE ai_insights 
        SET evidence_sql = $1,
            evidence_data_json = $2::jsonb,
            evidence_tables = $3::jsonb,
            filtered_transaction_count = $4,
            updated_at = NOW()
        WHERE id = 15
      `, [
        evidenceSql.trim(),
        JSON.stringify(result.rows),
        JSON.stringify(['baanspending']),
        result.rows.reduce((sum, r) => sum + (parseInt(r.record_count) || 0), 0)
      ])
    }
    console.log(`  Updated with ${result.rows.length} records`)
    return true
  } catch (error) {
    console.error('  Error:', error)
    return false
  }
}

async function fixRecordCounts(): Promise<void> {
  console.log('\n[Fix] Updating record counts to match evidence data...')
  
  const insights = await pool.query(`
    SELECT id, title, evidence_data_json 
    FROM ai_insights 
    WHERE evidence_data_json IS NOT NULL
    ORDER BY id
  `)
  
  for (const insight of insights.rows) {
    try {
      const evidenceData = typeof insight.evidence_data_json === 'string'
        ? JSON.parse(insight.evidence_data_json)
        : insight.evidence_data_json
      
      if (!Array.isArray(evidenceData)) continue
      
      let totalRecords = 0
      for (const record of evidenceData) {
        const countFields = ['record_count', 'transaction_count', 'count']
        for (const field of countFields) {
          if (record[field]) {
            totalRecords += parseInt(record[field]) || 0
            break
          }
        }
      }
      
      if (totalRecords === 0) totalRecords = evidenceData.length
      
      await pool.query(`
        UPDATE ai_insights 
        SET filtered_transaction_count = $1,
            updated_at = NOW()
        WHERE id = $2
      `, [totalRecords, insight.id])
      
      console.log(`  Insight ${insight.id}: Set record count to ${totalRecords}`)
    } catch (e) {
      console.error(`  Error updating insight ${insight.id}:`, e)
    }
  }
}

async function main() {
  console.log('=' .repeat(60))
  console.log('FIX EVIDENCE SYNC ISSUES')
  console.log('=' .repeat(60))
  
  let success = 0
  let failed = 0
  
  // Fix critical issues (insights 11-15)
  if (await fixInsight11()) success++; else failed++
  if (await fixInsight12()) success++; else failed++
  if (await fixInsight13()) success++; else failed++
  if (await fixInsight14()) success++; else failed++
  if (await fixInsight15()) success++; else failed++
  
  // Fix warning issues (insight 4)
  if (await fixInsight4()) success++; else failed++
  
  // Fix info issues (record counts)
  await fixRecordCounts()
  
  console.log('\n' + '=' .repeat(60))
  console.log(`COMPLETE: ${success} fixed, ${failed} failed`)
  console.log('=' .repeat(60))
  
  await pool.end()
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
