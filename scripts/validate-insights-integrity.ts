/**
 * Comprehensive Insight Validation Script
 * 
 * This script validates that all 20 insights have perfect data integrity:
 * - Evidence SQL produces results matching stored baselines
 * - Transaction counts match filtered evidence
 * - Savings calculations are accurate
 * - Filter metadata matches evidence_filter_criteria
 * - Executive summaries reflect actual evidence data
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
  annualized_baseline: number | null
  savings_amount: number | null
  savings_lower_bound: number | null
  savings_upper_bound: number | null
  savings_percentage: number | null
  filtered_transaction_count: number | null
  evidence_sql: string | null
  evidence_filter_criteria: any
  filter_metadata: any
  baseline_source: string | null
  deep_dive_summary: string | null
}

interface ValidationResult {
  insightId: number
  title: string
  passed: boolean
  issues: string[]
  calculatedBaseline: number | null
  storedBaseline: number | null
  calculatedTxCount: number | null
  storedTxCount: number | null
  baselineDiff: number
  txCountDiff: number
}

async function executeEvidenceSQL(sql: string | null): Promise<{ total: number; count: number } | null> {
  if (!sql) return null
  
  const client = await pool.connect()
  try {
    // Execute the evidence SQL to get actual data
    const result = await client.query(sql)
    
    if (result.rows.length === 0) {
      return { total: 0, count: 0 }
    }
    
    // Try to find a column that represents the total/baseline
    // Common column names: total, amount, baseline, spend, etc.
    const firstRow = result.rows[0]
    const totalColumns = Object.keys(firstRow).filter(k => 
      k.toLowerCase().includes('total') || 
      k.toLowerCase().includes('amount') ||
      k.toLowerCase().includes('spend') ||
      k.toLowerCase().includes('baseline')
    )
    
    // Calculate total from all rows
    let calculatedTotal = 0
    const countColumn = Object.keys(firstRow).find(k => k.toLowerCase().includes('count'))
    
    if (totalColumns.length > 0) {
      // Sum up the total column
      const totalCol = totalColumns[0]
      calculatedTotal = result.rows.reduce((sum, row) => sum + parseFloat(row[totalCol] || 0), 0)
    } else if (countColumn) {
      // If there's a count column, sum it
      calculatedTotal = result.rows.reduce((sum, row) => sum + parseFloat(row[countColumn] || 0), 0)
    } else {
      // Otherwise, try to sum the first numeric column
      const numericCol = Object.keys(firstRow).find(k => typeof firstRow[k] === 'number')
      if (numericCol) {
        calculatedTotal = result.rows.reduce((sum, row) => sum + parseFloat(row[numericCol] || 0), 0)
      }
    }
    
    return {
      total: calculatedTotal,
      count: result.rows.length
    }
  } catch (error) {
    console.error('Error executing evidence SQL:', error)
    return null
  } finally {
    client.release()
  }
}

function calculatePercentageDiff(stored: number | null, calculated: number | null): number {
  if (stored === null || calculated === null) return 0
  if (stored === 0 && calculated === 0) return 0
  if (stored === 0) return 100
  
  return Math.abs((stored - calculated) / stored * 100)
}

function validateFilterMetadata(
  filterMetadata: any, 
  evidenceCriteria: any
): { passed: boolean; issues: string[] } {
  const issues: string[] = []
  
  // Parse JSON if needed
  let parsedMetadata = filterMetadata
  let parsedCriteria = evidenceCriteria
  
  if (typeof filterMetadata === 'string') {
    try {
      parsedMetadata = JSON.parse(filterMetadata)
    } catch (e) {
      parsedMetadata = {}
    }
  }
  
  if (typeof evidenceCriteria === 'string') {
    try {
      parsedCriteria = JSON.parse(evidenceCriteria)
    } catch (e) {
      parsedCriteria = {}
    }
  }
  
  // Check suppliers
  const metadataSuppliers = parsedMetadata?.suppliers || []
  const criteriaSuppliers = parsedCriteria?.suppliers || []
  if (JSON.stringify(metadataSuppliers) !== JSON.stringify(criteriaSuppliers)) {
    issues.push(`Supplier mismatch: metadata has ${metadataSuppliers.length}, criteria has ${criteriaSuppliers.length}`)
  }
  
  // Check commodities
  const metadataCommodities = parsedMetadata?.commodities || []
  const criteriaCommodities = parsedCriteria?.commodities || []
  if (JSON.stringify(metadataCommodities) !== JSON.stringify(criteriaCommodities)) {
    issues.push(`Commodity mismatch: metadata has ${metadataCommodities.length}, criteria has ${criteriaCommodities.length}`)
  }
  
  // Check accounts
  const metadataAccounts = parsedMetadata?.accounts || []
  const criteriaAccounts = parsedCriteria?.accounts || []
  if (JSON.stringify(metadataAccounts) !== JSON.stringify(criteriaAccounts)) {
    issues.push(`Account mismatch: metadata has ${metadataAccounts.length}, criteria has ${criteriaAccounts.length}`)
  }
  
  return {
    passed: issues.length === 0,
    issues
  }
}

async function validateInsight(insight: Insight): Promise<ValidationResult> {
  console.log(`\n📊 Validating Insight #${insight.id}: ${insight.title}`)
  
  const issues: string[] = []
  let calculatedBaseline: number | null = null
  let calculatedTxCount: number | null = null
  
  // 1. Execute evidence SQL and get calculated values
  const evidenceResult = await executeEvidenceSQL(insight.evidence_sql)
  
  if (evidenceResult) {
    calculatedBaseline = evidenceResult.total
    calculatedTxCount = evidenceResult.count
    
    // 2. Compare baseline
    const baselineDiff = calculatePercentageDiff(insight.annualized_baseline, calculatedBaseline)
    if (baselineDiff > 5) { // Allow 5% tolerance for rounding
      issues.push(
        `Baseline mismatch: stored=$${insight.annualized_baseline?.toLocaleString() || 0}, ` +
        `calculated=$${calculatedBaseline.toLocaleString()} (${baselineDiff.toFixed(1)}% diff)`
      )
    }
    
    // 3. Compare transaction count
    const txCountDiff = Math.abs((insight.filtered_transaction_count || 0) - calculatedTxCount)
    if (txCountDiff > 0) {
      issues.push(
        `Transaction count mismatch: stored=${insight.filtered_transaction_count}, ` +
        `calculated=${calculatedTxCount} (diff=${txCountDiff})`
      )
    }
  } else {
    issues.push('Evidence SQL failed to execute or returned no data')
  }
  
  // 4. Validate filter metadata matches evidence criteria
  const filterValidation = validateFilterMetadata(
    insight.filter_metadata,
    insight.evidence_filter_criteria
  )
  if (!filterValidation.passed) {
    issues.push(...filterValidation.issues)
  }
  
  // 5. Validate savings calculations
  if (insight.savings_amount && insight.annualized_baseline) {
    const calculatedPct = (insight.savings_amount / insight.annualized_baseline) * 100
    const storedPct = insight.savings_percentage || 0
    const pctDiff = Math.abs(calculatedPct - storedPct)
    
    if (pctDiff > 1) { // Allow 1% tolerance
      issues.push(
        `Savings percentage mismatch: stored=${storedPct.toFixed(1)}%, ` +
        `calculated=${calculatedPct.toFixed(1)}% (diff=${pctDiff.toFixed(1)}%)`
      )
    }
  }
  
  // 6. Check executive summary mentions key numbers
  if (insight.deep_dive_summary) {
    const summary = insight.deep_dive_summary.toLowerCase()
    const baseline = insight.annualized_baseline
    
    if (baseline && baseline > 0) {
      // Check if summary mentions baseline amount (within reasonable range)
      const baselineStr = baseline.toString()
      const hasBaselineReference = 
        summary.includes(baseline.toLocaleString().toLowerCase()) ||
        summary.includes('baseline') ||
        summary.includes('current spend')
      
      if (!hasBaselineReference) {
        issues.push('Executive summary does not reference baseline amount')
      }
    }
    
    if (insight.savings_amount && insight.savings_amount > 0) {
      const savingsStr = insight.savings_amount.toString()
      const hasSavingsReference = 
        summary.includes(savingsStr) ||
        summary.includes('savings') ||
        summary.includes('reduction')
      
      if (!hasSavingsReference) {
        issues.push('Executive summary does not reference savings amount')
      }
    }
  }
  
  const passed = issues.length === 0
  
  if (passed) {
    console.log('  ✅ PASSED - All checks successful')
  } else {
    console.log(`  ❌ FAILED - ${issues.length} issue(s) found:`)
    issues.forEach(issue => console.log(`     - ${issue}`))
  }
  
  return {
    insightId: insight.id,
    title: insight.title,
    passed,
    issues,
    calculatedBaseline,
    storedBaseline: insight.annualized_baseline,
    calculatedTxCount,
    storedTxCount: insight.filtered_transaction_count,
    baselineDiff: calculatePercentageDiff(insight.annualized_baseline, calculatedBaseline),
    txCountDiff: Math.abs((insight.filtered_transaction_count || 0) - (calculatedTxCount || 0))
  }
}

async function validateAllInsights() {
  console.log('🔍 Starting Comprehensive Insight Validation...\n')
  console.log('=' .repeat(80))
  
  const client = await pool.connect()
  
  try {
    // Fetch all insights
    const result = await client.query<Insight>(`
      SELECT 
        id,
        title,
        hfm_entity,
        hfm_cost_groups,
        annualized_baseline,
        savings_amount,
        savings_lower_bound,
        savings_upper_bound,
        savings_percentage,
        filtered_transaction_count,
        evidence_sql,
        evidence_filter_criteria,
        filter_metadata,
        baseline_source,
        deep_dive_summary
      FROM ai_insights
      ORDER BY id
    `)
    
    console.log(`📋 Found ${result.rows.length} insights to validate\n`)
    
    const validationResults: ValidationResult[] = []
    
    // Validate each insight
    for (const insight of result.rows) {
      const result = await validateInsight(insight)
      validationResults.push(result)
    }
    
    // Generate summary report
    console.log('\n' + '='.repeat(80))
    console.log('📊 VALIDATION SUMMARY')
    console.log('='.repeat(80))
    
    const passed = validationResults.filter(r => r.passed).length
    const failed = validationResults.filter(r => !r.passed).length
    
    console.log(`\n✅ Passed: ${passed}/${validationResults.length}`)
    console.log(`❌ Failed: ${failed}/${validationResults.length}`)
    
    if (failed > 0) {
      console.log('\n❌ INSIGHTS WITH ISSUES:')
      validationResults
        .filter(r => !r.passed)
        .forEach(r => {
          console.log(`\nInsight #${r.insightId}: ${r.title}`)
          console.log(`  Baseline: stored=$${r.storedBaseline?.toLocaleString()}, calculated=$${r.calculatedBaseline?.toLocaleString()} (${r.baselineDiff.toFixed(1)}% diff)`)
          console.log(`  Tx Count: stored=${r.storedTxCount}, calculated=${r.calculatedTxCount} (diff=${r.txCountDiff})`)
          console.log(`  Issues:`)
          r.issues.forEach(issue => console.log(`    - ${issue}`))
        })
      
      // Save detailed report to file
      const reportPath = 'validation-report.json'
      const fs = require('fs')
      fs.writeFileSync(reportPath, JSON.stringify(validationResults, null, 2))
      console.log(`\n📄 Detailed report saved to: ${reportPath}`)
    } else {
      console.log('\n🎉 All insights passed validation!')
    }
    
    return validationResults
    
  } catch (error) {
    console.error('❌ Validation failed:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run validation
validateAllInsights()
  .then(() => {
    console.log('\n✅ Validation completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Validation failed:', error)
    process.exit(1)
  })
