/**
 * SQL Verification Script
 * Test the 4 failing sample queries directly against fact_p2p_unified
 * to establish correct baseline data
 */

import { Database } from '../lib/database'

async function main() {
  console.log('🔍 VERIFYING SAMPLE QUERY DATA\n')
  
  // Query 1: Compare Q1 2024 vs Q1 2023 spending
  console.log('=' .repeat(80))
  console.log('Query 1: Compare Q1 2024 vs Q1 2023 spending')
  console.log('=' .repeat(80))
  
  const q1ComparisonQuery = `
    SELECT 
      fiscal_year,
      fiscal_quarter,
      SUM(amount_quarterly) as total_spend,
      COUNT(*) as transaction_count
    FROM fact_p2p_unified
    WHERE fiscal_year IN (2023, 2024)
      AND fiscal_quarter = 1
    GROUP BY fiscal_year, fiscal_quarter
    ORDER BY fiscal_year
  `
  
  const q1Results = await Database.query(q1ComparisonQuery)
  console.log('\n📊 Q1 Spending by Year:')
  q1Results.rows.forEach((row: any) => {
    console.log(`  FY${row.fiscal_year} Q${row.fiscal_quarter}: $${parseFloat(row.total_spend).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${row.transaction_count} transactions)`)
  })
  
  if (q1Results.rows.length === 2) {
    const q1_2023 = parseFloat(q1Results.rows[0].total_spend)
    const q1_2024 = parseFloat(q1Results.rows[1].total_spend)
    const variance = q1_2024 - q1_2023
    const variancePct = (variance / q1_2023) * 100
    console.log(`\n  Variance: $${variance.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${variancePct.toFixed(2)}%)`)
  }
  
  // Query 2: Break down spending by HFM entity (2024 ONLY)
  console.log('\n' + '='.repeat(80))
  console.log('Query 2: Break down spending by HFM entity (FY2024 ONLY)')
  console.log('='.repeat(80))
  
  const entityBreakdownQuery = `
    SELECT 
      hfm_entity,
      SUM(amount_yearly) as total_spend,
      COUNT(*) as transaction_count
    FROM fact_p2p_unified
    WHERE fiscal_year = 2024
    GROUP BY hfm_entity
    ORDER BY total_spend DESC
    LIMIT 10
  `
  
  const entityResults = await Database.query(entityBreakdownQuery)
  console.log('\n📊 Top 10 HFM Entities (FY2024):')
  entityResults.rows.forEach((row: any, index: number) => {
    console.log(`  ${index + 1}. ${row.hfm_entity}: $${parseFloat(row.total_spend).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${row.transaction_count} transactions)`)
  })
  
  // Total for 2024 only
  const total2024Query = `
    SELECT 
      SUM(amount_yearly) as total_spend,
      COUNT(*) as transaction_count
    FROM fact_p2p_unified
    WHERE fiscal_year = 2024
  `
  const total2024 = await Database.query(total2024Query)
  console.log(`\n  TOTAL FY2024: $${parseFloat(total2024.rows[0].total_spend).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${total2024.rows[0].transaction_count} transactions)`)
  
  // Query 3: Top 5 commodities
  console.log('\n' + '='.repeat(80))
  console.log('Query 3: Top 5 Commodities (ALL YEARS)')
  console.log('='.repeat(80))
  
  const commoditiesQuery = `
    SELECT 
      commodity,
      SUM(amount_yearly) as total_spend,
      COUNT(*) as transaction_count,
      COUNT(DISTINCT supplier) as supplier_count
    FROM fact_p2p_unified
    GROUP BY commodity
    ORDER BY total_spend DESC
    LIMIT 5
  `
  
  const commoditiesResults = await Database.query(commoditiesQuery)
  console.log('\n📊 Top 5 Commodities:')
  commoditiesResults.rows.forEach((row: any, index: number) => {
    console.log(`  ${index + 1}. ${row.commodity}: $${parseFloat(row.total_spend).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${row.transaction_count} transactions, ${row.supplier_count} suppliers)`)
  })
  
  // Query 4: Direct vs Indirect material spending
  console.log('\n' + '='.repeat(80))
  console.log('Query 4: Direct vs Indirect Material Spending (ALL YEARS)')
  console.log('='.repeat(80))
  
  const directIndirectQuery = `
    SELECT 
      CASE 
        WHEN fim_account LIKE '%Direct%' THEN 'Direct'
        WHEN fim_account LIKE '%Indirect%' THEN 'Indirect'
        ELSE 'Other'
      END as material_type,
      SUM(amount_yearly) as total_spend,
      COUNT(*) as transaction_count
    FROM fact_p2p_unified
    WHERE fim_account IS NOT NULL
    GROUP BY material_type
    ORDER BY total_spend DESC
  `
  
  const directIndirectResults = await Database.query(directIndirectQuery)
  console.log('\n📊 Direct vs Indirect Material Spending:')
  directIndirectResults.rows.forEach((row: any) => {
    console.log(`  ${row.material_type}: $${parseFloat(row.total_spend).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})} (${row.transaction_count} transactions)`)
  })
  
  console.log('\n' + '='.repeat(80))
  console.log('✅ VERIFICATION COMPLETE\n')
  
  process.exit(0)
}

main().catch((error) => {
  console.error('❌ Verification failed:', error)
  process.exit(1)
})
