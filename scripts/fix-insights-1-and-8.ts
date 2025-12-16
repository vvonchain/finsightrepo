import { Database } from '../lib/database'
import { EvidenceGenerator } from '../lib/services/evidence-generator'

/**
 * Script to fix insights #1 and #8:
 * 1. Regenerate evidence with fixed key normalization
 * 2. Calculate correct baselines from filtered evidence
 * 3. Update database with new baselines
 * 4. Verify variance < 5%
 */

async function fixInsight1() {
  console.log('\n=== FIXING INSIGHT #1 ===\n')
  
  const insightId = 1
  
  // Step 1: Get current insight data
  const insightResult = await Database.query(
    `SELECT id, title, annualized_baseline, savings_amount, evidence_filter_criteria 
     FROM ai_insights WHERE id = $1`,
    [insightId]
  )
  
  const insight = insightResult.rows[0]
  console.log('Current insight #1:')
  console.log('  Title:', insight.title)
  console.log('  Current baseline:', insight.annualized_baseline)
  console.log('  Savings amount:', insight.savings_amount)
  console.log('  Filter criteria:', insight.evidence_filter_criteria)
  
  // Step 2: Query procurement_to_pay with correct HFM filters
  const filterCriteria = typeof insight.evidence_filter_criteria === 'string' 
    ? JSON.parse(insight.evidence_filter_criteria) 
    : insight.evidence_filter_criteria
  
  const entities = filterCriteria.entities || []
  const costGroups = filterCriteria.costGroups || []
  
  console.log('\nQuerying procurement_to_pay with:')
  console.log('  HFM Entities:', entities)
  console.log('  HFM Cost Groups:', costGroups)
  
  const evidenceQuery = `
    SELECT 
      COUNT(*) as record_count,
      SUM(baan_reporting_total::numeric) as total_spend
    FROM procurement_to_pay
    WHERE 
      coupa_hfm_entity = ANY($1)
      AND coupa_hfm_cost_group = ANY($2)
      AND baan_year = 2024
  `
  
  const evidenceResult = await Database.query(evidenceQuery, [entities, costGroups])
  const evidenceData = evidenceResult.rows[0]
  
  console.log('\nFiltered evidence results:')
  console.log('  Record count:', evidenceData.record_count)
  console.log('  Total spend:', evidenceData.total_spend)
  
  const newBaseline = parseFloat(evidenceData.total_spend) || 0
  
  // Step 3: Regenerate evidence files
  console.log('\nRegenerating evidence files...')
  const evidenceGenerator = new EvidenceGenerator()
  const result = await evidenceGenerator.generateEvidenceForInsight(insightId)
  
  console.log('Evidence generation complete:')
  console.log('  Files generated:', result.files.length)
  console.log('  Total records:', result.totalRecords)
  
  // Step 4: Update baseline in database
  console.log('\nUpdating baseline from', insight.annualized_baseline, 'to', newBaseline)
  
  await Database.query(
    `UPDATE ai_insights 
     SET annualized_baseline = $1,
         updated_at = NOW()
     WHERE id = $2`,
    [newBaseline, insightId]
  )
  
  // Step 5: Verify variance
  const oldBaseline = parseFloat(insight.annualized_baseline)
  const variance = Math.abs((newBaseline - oldBaseline) / oldBaseline * 100)
  
  console.log('\nVariance Analysis:')
  console.log('  Old baseline: $', oldBaseline.toFixed(2))
  console.log('  New baseline: $', newBaseline.toFixed(2))
  console.log('  Difference: $', (newBaseline - oldBaseline).toFixed(2))
  console.log('  Variance: ', variance.toFixed(2), '%')
  console.log('  Status:', variance < 5 ? '✅ PASS (<5%)' : '❌ FAIL (>=5%)')
  
  return {
    insightId,
    oldBaseline,
    newBaseline,
    variance,
    passed: variance < 5
  }
}

async function fixInsight8() {
  console.log('\n=== FIXING INSIGHT #8 ===\n')
  
  const insightId = 8
  
  // Step 1: Get current insight data
  const insightResult = await Database.query(
    `SELECT id, title, annualized_baseline, savings_amount, evidence_filter_criteria, evidence_data_json
     FROM ai_insights WHERE id = $1`,
    [insightId]
  )
  
  const insight = insightResult.rows[0]
  console.log('Current insight #8:')
  console.log('  Title:', insight.title)
  console.log('  Current baseline:', insight.annualized_baseline)
  console.log('  Savings amount:', insight.savings_amount)
  console.log('  Filter criteria:', insight.evidence_filter_criteria)
  
  // Step 2: Query baanspending with correct filters
  const filterCriteria = typeof insight.evidence_filter_criteria === 'string' 
    ? JSON.parse(insight.evidence_filter_criteria) 
    : insight.evidence_filter_criteria
  
  const commodities = filterCriteria.commodities || []
  
  console.log('\nQuerying baanspending with:')
  console.log('  Commodities:', commodities)
  
  const evidenceQuery = `
    SELECT 
      COUNT(*) as record_count,
      SUM(reporting_total::numeric) as total_spend
    FROM baanspending
    WHERE 
      commodity = ANY($1)
      AND year = 2024
  `
  
  const evidenceResult = await Database.query(evidenceQuery, [commodities])
  const evidenceData = evidenceResult.rows[0]
  
  console.log('\nFiltered evidence results:')
  console.log('  Record count:', evidenceData.record_count)
  console.log('  Total spend:', evidenceData.total_spend)
  
  const newBaseline = parseFloat(evidenceData.total_spend) || 0
  
  // Step 3: Regenerate evidence files
  console.log('\nRegenerating evidence files...')
  const evidenceGenerator = new EvidenceGenerator()
  const result = await evidenceGenerator.generateEvidenceForInsight(insightId)
  
  console.log('Evidence generation complete:')
  console.log('  Files generated:', result.files.length)
  console.log('  Total records:', result.totalRecords)
  
  // Step 4: Update baseline in database
  console.log('\nUpdating baseline from', insight.annualized_baseline, 'to', newBaseline)
  
  await Database.query(
    `UPDATE ai_insights 
     SET annualized_baseline = $1,
         updated_at = NOW()
     WHERE id = $2`,
    [newBaseline, insightId]
  )
  
  // Step 5: Verify variance
  const oldBaseline = parseFloat(insight.annualized_baseline)
  const variance = oldBaseline > 0 ? Math.abs((newBaseline - oldBaseline) / oldBaseline * 100) : 0
  
  console.log('\nVariance Analysis:')
  console.log('  Old baseline: $', oldBaseline.toFixed(2))
  console.log('  New baseline: $', newBaseline.toFixed(2))
  console.log('  Difference: $', (newBaseline - oldBaseline).toFixed(2))
  console.log('  Variance: ', variance.toFixed(2), '%')
  console.log('  Status:', variance === 0 ? '✅ PASS (0%)' : variance < 5 ? '✅ PASS (<5%)' : '❌ FAIL (>=5%)')
  
  return {
    insightId,
    oldBaseline,
    newBaseline,
    variance,
    passed: variance < 5
  }
}

async function main() {
  console.log('======================================')
  console.log('FIXING INSIGHTS #1 AND #8')
  console.log('======================================')
  
  try {
    const result1 = await fixInsight1()
    const result8 = await fixInsight8()
    
    console.log('\n======================================')
    console.log('SUMMARY')
    console.log('======================================')
    
    console.log('\nInsight #1:')
    console.log('  Old baseline: $', result1.oldBaseline.toFixed(2))
    console.log('  New baseline: $', result1.newBaseline.toFixed(2))
    console.log('  Variance: ', result1.variance.toFixed(2), '%')
    console.log('  Status:', result1.passed ? '✅ PASS' : '❌ FAIL')
    
    console.log('\nInsight #8:')
    console.log('  Old baseline: $', result8.oldBaseline.toFixed(2))
    console.log('  New baseline: $', result8.newBaseline.toFixed(2))
    console.log('  Variance: ', result8.variance.toFixed(2), '%')
    console.log('  Status:', result8.passed ? '✅ PASS' : '❌ FAIL')
    
    console.log('\n======================================')
    console.log('Overall Status:', result1.passed && result8.passed ? '✅ ALL PASSED' : '❌ SOME FAILED')
    console.log('======================================\n')
    
    process.exit(result1.passed && result8.passed ? 0 : 1)
  } catch (error) {
    console.error('\n❌ ERROR:', error)
    process.exit(1)
  }
}

main()
