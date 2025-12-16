import { Database } from '../lib/database.js'
import { RelevanceScorer, ScoringCriteria } from '../lib/services/relevance-scorer.js'
import { PivotTableGenerator } from '../lib/services/pivot-table-generator.js'
import { FilterBuilder } from '../lib/services/filter-builder.js'
import { DataSourceRouter } from '../lib/services/data-source-router.js'

const INSIGHTS_TO_FIX = [4, 5, 6, 7, 9, 10, 14]
const RELEVANCE_THRESHOLD = 50

function classifyInsightType(insight: any): string {
  const title = insight.title?.toLowerCase() || ''
  if (title.includes('supplier') || title.includes('consolidat')) return 'supplier_consolidation'
  if (title.includes('contract')) return 'contract_optimization'
  if (title.includes('commodity') || title.includes('category')) return 'category_management'
  if (title.includes('timing') || title.includes('budget')) return 'timing_optimization'
  return 'general'
}

function determineRelevantPivots(insightType: string): string[] {
  const basePivots = ['year_quarter', 'monthly_trend']
  
  switch (insightType) {
    case 'supplier_consolidation':
      return [...basePivots, 'supplier', 'commodity']
    case 'contract_optimization':
      return [...basePivots, 'supplier', 'category_group']
    case 'category_management':
      return [...basePivots, 'commodity', 'category_group']
    case 'timing_optimization':
      return [...basePivots, 'commodity']
    default:
      return [...basePivots, 'supplier', 'commodity']
  }
}

function applyDefaultYearBounds(filterCriteria: any): any {
  const SUPPORTED_YEARS = [2023, 2024]
  
  if (!filterCriteria.years || filterCriteria.years.length === 0) {
    return { ...filterCriteria, years: SUPPORTED_YEARS }
  }
  
  return filterCriteria
}

function buildSelectClause(table: string, columnMapping: any): string {
  const columns: string[] = []
  
  columns.push('id')
  
  if (columnMapping.columns.year) {
    columns.push(`${columnMapping.columns.year.name} as year`)
  }
  if (columnMapping.columns.month) {
    columns.push(`${columnMapping.columns.month.name} as month`)
  }
  if (columnMapping.columns.quarter) {
    columns.push(`${columnMapping.columns.quarter.name} as quarter`)
  }
  if (columnMapping.columns.supplier) {
    columns.push(`${columnMapping.columns.supplier.name} as supplier`)
  }
  if (columnMapping.columns.commodity) {
    columns.push(`${columnMapping.columns.commodity.name} as commodity`)
  }
  if (columnMapping.columns.amount) {
    columns.push(`${columnMapping.columns.amount.name} as reporting_total`)
  }
  if (columnMapping.columns.hfm_entity) {
    columns.push(`${columnMapping.columns.hfm_entity.name} as hfm_entity`)
  }
  if (columnMapping.columns.hfm_cost_group) {
    columns.push(`${columnMapping.columns.hfm_cost_group.name} as category`)
  }
  if (columnMapping.columns.account) {
    columns.push(`${columnMapping.columns.account.name} as account`)
  }
  if (columnMapping.columns.account_code) {
    columns.push(`${columnMapping.columns.account_code.name} as account_code`)
  }
  if (columnMapping.columns.cost_center) {
    columns.push(`${columnMapping.columns.cost_center.name} as cost_center`)
  }
  if (columnMapping.columns.description) {
    columns.push(`${columnMapping.columns.description.name} as description`)
  }
  if (columnMapping.columns.location) {
    columns.push(`${columnMapping.columns.location.name} as location`)
  }
  
  if (table === 'baanspending') {
    columns.push('invoice_number')
  }
  
  return columns.join(', ')
}

async function fetchRelevantRecords(filterCriteria: any): Promise<any[]> {
  const enrichedCriteria = applyDefaultYearBounds(filterCriteria)
  
  const router = new DataSourceRouter()
  const builder = new FilterBuilder()
  
  const sourceSelection = await router.selectDataSource(enrichedCriteria)
  const sqlFilter = builder.buildWhereClause(enrichedCriteria, sourceSelection.columnMapping)
  const selectClause = buildSelectClause(sourceSelection.table, sourceSelection.columnMapping)
  
  const query = `
    SELECT ${selectClause}
    FROM ${sourceSelection.table}
    WHERE ${sqlFilter.whereClause}
    ORDER BY ${sourceSelection.columnMapping.columns.amount.name} DESC
  `
  
  console.log(`   Table: ${sourceSelection.table}`)
  console.log(`   WHERE: ${sqlFilter.whereClause}`)
  
  const result = await Database.query(query, sqlFilter.params)
  
  return result.rows.map(row => ({
    ...row,
    source: sourceSelection.table.toUpperCase(),
    evidence_type: sourceSelection.evidenceType
  }))
}

async function regenerateInsight(insightId: number) {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`Processing Insight #${insightId}`)
  console.log('='.repeat(60))
  
  const insightResult = await Database.query(
    `SELECT * FROM ai_insights WHERE id = $1`,
    [insightId]
  )
  
  if (insightResult.rows.length === 0) {
    console.log(`❌ Insight #${insightId} not found`)
    return
  }
  
  const insight = insightResult.rows[0]
  console.log(`Title: ${insight.title}`)
  
  const filterCriteria = typeof insight.evidence_filter_criteria === 'string'
    ? JSON.parse(insight.evidence_filter_criteria)
    : (insight.evidence_filter_criteria || {})
  
  console.log(`Filters:`, JSON.stringify(filterCriteria, null, 2))
  
  // Build scoring criteria
  const scoringCriteria: ScoringCriteria = {
    targetSupplier: filterCriteria.supplier,
    targetCommodity: filterCriteria.commodity || (filterCriteria.commodities ? filterCriteria.commodities[0] : undefined),
    targetCategory: filterCriteria.category || (filterCriteria.hfm_cost_groups ? filterCriteria.hfm_cost_groups[0] : undefined),
    targetCostCenter: filterCriteria.cost_center,
    baselineStartDate: filterCriteria.start_date || '2023-01-01',
    baselineEndDate: filterCriteria.end_date || '2024-12-31',
    insightType: insight.insight_filter_type || classifyInsightType(insight)
  }
  
  console.log(`\nFetching potential records...`)
  const allRecords = await fetchRelevantRecords(filterCriteria)
  console.log(`✅ Fetched ${allRecords.length} potential records`)
  
  if (allRecords.length === 0) {
    console.log(`⚠️  No records found - skipping`)
    return
  }
  
  // Apply relevance scoring
  console.log(`\nApplying relevance scoring (threshold: ${RELEVANCE_THRESHOLD})...`)
  const scorer = new RelevanceScorer()
  const { filteredRecords, stats } = await scorer.scoreAndFilterRecords(
    allRecords,
    scoringCriteria,
    RELEVANCE_THRESHOLD
  )
  
  console.log(`✅ Filtered to ${filteredRecords.length} high-relevance records`)
  console.log(`   Average score: ${stats.avgScore.toFixed(1)}`)
  console.log(`   Above threshold: ${stats.aboveThreshold}`)
  console.log(`   Below threshold: ${stats.belowThreshold}`)
  
  if (filteredRecords.length === 0) {
    console.log(`⚠️  No records passed relevance threshold - skipping update`)
    return
  }
  
  // Calculate baseline from filtered records
  const baseline = filteredRecords.reduce((sum, row) => {
    const amount = parseFloat(row.reporting_total || row.total_spend || row.amount || 0)
    return sum + amount
  }, 0)
  
  console.log(`   Baseline: $${baseline.toLocaleString()}`)
  
  // Generate pivot tables
  console.log(`\nGenerating pivot tables...`)
  const pivotGen = new PivotTableGenerator()
  const relevantPivots = determineRelevantPivots(scoringCriteria.insightType)
  const evidenceTables: any = {}
  
  for (const pivotType of relevantPivots) {
    try {
      let result
      switch (pivotType) {
        case 'year_quarter':
          result = await pivotGen.generateYearQuarterPivot(filterCriteria, baseline)
          break
        case 'supplier':
          result = await pivotGen.generateSupplierPivot(filterCriteria, baseline)
          break
        case 'commodity':
          result = await pivotGen.generateCommodityPivot(filterCriteria, baseline)
          break
        case 'category_group':
          result = await pivotGen.generateCategoryGroupPivot(filterCriteria, baseline)
          break
        case 'cost_center':
          result = await pivotGen.generateCostCenterPivot(filterCriteria, baseline)
          break
        case 'monthly_trend':
          result = await pivotGen.generateMonthlyTrendPivot(filterCriteria, baseline)
          break
        case 'location':
          result = await pivotGen.generateLocationPivot(filterCriteria, baseline)
          break
      }
      
      if (result) {
        evidenceTables[pivotType] = result
      }
    } catch (error: any) {
      console.error(`   ⚠️  Failed to generate ${pivotType} pivot: ${error.message}`)
    }
  }
  
  console.log(`   Generated ${Object.keys(evidenceTables).length} pivots`)
  
  // Update database
  console.log(`\nUpdating database...`)
  await Database.query(
    `UPDATE ai_insights 
     SET evidence_data_json = $1,
         evidence_tables = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [
      JSON.stringify(filteredRecords.map(r => {
        const { relevanceScore, ...record } = r
        return record
      })),
      JSON.stringify(evidenceTables),
      insightId
    ]
  )
  
  console.log(`✅ Updated insight #${insightId}`)
}

async function main() {
  console.log('Evidence Regeneration with Relevance Scoring')
  console.log('='.repeat(60))
  console.log(`Insights to process: ${INSIGHTS_TO_FIX.join(', ')}`)
  console.log(`Relevance threshold: ${RELEVANCE_THRESHOLD}`)
  console.log('')
  
  let successCount = 0
  let failCount = 0
  
  for (const insightId of INSIGHTS_TO_FIX) {
    try {
      await regenerateInsight(insightId)
      successCount++
    } catch (error: any) {
      console.error(`\n❌ Failed #${insightId}:`, error.message)
      failCount++
    }
  }
  
  console.log('\n' + '='.repeat(60))
  console.log(`Complete: ${successCount} successful, ${failCount} failed`)
  console.log('='.repeat(60))
  
  await Database.end()
}

main().catch(console.error)
