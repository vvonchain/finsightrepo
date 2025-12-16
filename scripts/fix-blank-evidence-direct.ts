/**
 * Fix Blank Evidence Script (Direct Database Access)
 * Regenerates evidence for 7 insights with blank/sparse evidence data
 * Uses new FilterBuilder + DataSourceRouter pipeline
 */

import { Database } from '../lib/database'
import { RelevanceScorer } from '../lib/services/relevance-scorer'
import { PivotTableGenerator } from '../lib/services/pivot-table-generator'
import { FilterBuilder } from '../lib/services/filter-builder'
import { DataSourceRouter } from '../lib/services/data-source-router'

const INSIGHTS_TO_FIX = [4, 5, 6, 7, 9, 10, 14]

function applyDefaultYearBounds(filterCriteria: any): any {
  const SUPPORTED_YEARS = [2023, 2024]
  const MIN_YEAR = 2023
  const MAX_YEAR = 2024
  
  let years: number[] | null = null
  let shouldRemoveDateFields = false
  
  if (filterCriteria.years && Array.isArray(filterCriteria.years) && filterCriteria.years.length > 0) {
    const yearArray: any[] = filterCriteria.years
    const filtered = yearArray.filter((y: any) => typeof y === 'number' && y >= MIN_YEAR && y <= MAX_YEAR)
    
    if (filtered.length === 0) {
      years = SUPPORTED_YEARS
      shouldRemoveDateFields = true
    } else {
      years = filtered
    }
  } else if (filterCriteria.year) {
    const year = parseInt(filterCriteria.year)
    if (year >= MIN_YEAR && year <= MAX_YEAR) {
      years = [year]
    } else {
      years = SUPPORTED_YEARS
      shouldRemoveDateFields = true
    }
  } else {
    years = SUPPORTED_YEARS
  }
  
  if (!years || years.length === 0) {
    years = SUPPORTED_YEARS
    shouldRemoveDateFields = true
  }
  
  const result: any = { ...filterCriteria, years }
  
  if (shouldRemoveDateFields) {
    delete result.year
    delete result.start_year
    delete result.end_year
    delete result.start_date
    delete result.end_date
  }
  
  return result
}

async function fetchRelevantRecords(filterCriteria: any): Promise<any[]> {
  const enrichedCriteria = applyDefaultYearBounds(filterCriteria)
  const router = new DataSourceRouter()
  const builder = new FilterBuilder()
  
  const sourceSelection = await router.selectDataSource(enrichedCriteria)
  const sqlFilter = builder.buildWhereClause(enrichedCriteria, sourceSelection.columnMapping)
  
  const columns = [
    sourceSelection.columnMapping.columns.year?.name || 'year',
    sourceSelection.columnMapping.columns.quarter?.name || 'quarter',
    sourceSelection.columnMapping.columns.month?.name || 'month',
    sourceSelection.columnMapping.columns.supplier?.name || 'supplier',
    sourceSelection.columnMapping.columns.commodity?.name || 'commodity',
    sourceSelection.columnMapping.columns.description?.name || 'description',
    sourceSelection.columnMapping.columns.amount?.name || 'reporting_total'
  ].join(', ')
  
  const query = `
    SELECT ${columns}
    FROM ${sourceSelection.table}
    WHERE ${sqlFilter.whereClause}
    ORDER BY ${sourceSelection.columnMapping.columns.amount.name} DESC
  `
  
  const result = await Database.query(query, sqlFilter.params)
  return result.rows
}

function classifyInsightType(insight: any): string {
  const title = insight.title?.toLowerCase() || ''
  const category = insight.category?.toLowerCase() || ''
  
  if (title.includes('supplier') || category.includes('supplier')) return 'SUPPLIER_FOCUSED'
  if (title.includes('commodity') || category.includes('commodity')) return 'COMMODITY_FOCUSED'
  if (title.includes('cost center')) return 'COST_CENTER_FOCUSED'
  if (title.includes('location')) return 'LOCATION_FOCUSED'
  return 'CATEGORY_FOCUSED'
}

async function regenerateInsight(insightId: number) {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`Processing Insight #${insightId}`)
  console.log('='.repeat(60))
  
  // Fetch insight
  const insightResult = await Database.query(
    `SELECT * FROM ai_insights WHERE id = $1`,
    [insightId]
  )
  
  if (insightResult.rows.length === 0) {
    throw new Error(`Insight #${insightId} not found`)
  }
  
  const insight = insightResult.rows[0]
  console.log(`Title: ${insight.title}`)
  console.log(`Category: ${insight.category}`)
  
  const filterCriteria = typeof insight.evidence_filter_criteria === 'string'
    ? JSON.parse(insight.evidence_filter_criteria)
    : (insight.evidence_filter_criteria || {})
  
  console.log(`Filter criteria:`, JSON.stringify(filterCriteria, null, 2))
  
  // Fetch records
  console.log('\nFetching records...')
  const allRecords = await fetchRelevantRecords(filterCriteria)
  console.log(`✅ Fetched ${allRecords.length} matching records`)
  
  if (allRecords.length === 0) {
    console.log('⚠️  No records found - skipping')
    return { insightId, success: false, error: 'No records found' }
  }
  
  // Calculate baseline
  const actualBaseline = allRecords.reduce((sum, row) => {
    const amount = parseFloat(row.reporting_total || row.total_spend || row.amount || 0)
    return sum + amount
  }, 0)
  
  console.log(`Baseline: $${actualBaseline.toLocaleString()}`)
  
  // Update database
  await Database.query(
    `UPDATE ai_insights 
     SET evidence_data_json = $1,
         updated_at = NOW()
     WHERE id = $2`,
    [
      JSON.stringify(allRecords),
      insightId
    ]
  )
  
  console.log(`✅ Updated evidence_data_json with ${allRecords.length} records`)
  
  return {
    insightId,
    success: true,
    recordCount: allRecords.length,
    baseline: actualBaseline
  }
}

async function main() {
  console.log('\n' + '='.repeat(80))
  console.log('FIXING BLANK EVIDENCE FOR 7 INSIGHTS')
  console.log('='.repeat(80))
  console.log(`\nInsights to fix: ${INSIGHTS_TO_FIX.join(', ')}\n`)
  
  const results = []
  
  for (const insightId of INSIGHTS_TO_FIX) {
    try {
      const result = await regenerateInsight(insightId)
      results.push(result)
    } catch (error: any) {
      console.error(`\n❌ Failed insight #${insightId}:`, error.message)
      results.push({
        insightId,
        success: false,
        error: error.message
      })
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(80))
  console.log('SUMMARY')
  console.log('='.repeat(80))
  
  const successful = results.filter(r => r.success)
  const failed = results.filter(r => !r.success)
  
  console.log(`\nTotal: ${results.length}`)
  console.log(`Successful: ${successful.length}`)
  console.log(`Failed: ${failed.length}`)
  
  if (successful.length > 0) {
    console.log('\n✅ Successful:')
    for (const r of successful) {
      console.log(`   #${r.insightId}: ${r.recordCount} records, $${r.baseline.toLocaleString()} baseline`)
    }
  }
  
  if (failed.length > 0) {
    console.log('\n❌ Failed:')
    for (const r of failed) {
      console.log(`   #${r.insightId}: ${r.error}`)
    }
  }
  
  console.log('\n' + '='.repeat(80))
  console.log('COMPLETE')
  console.log('='.repeat(80))
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('\n❌ Fatal error:', error)
    process.exit(1)
  })
