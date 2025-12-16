import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
})

const INSIGHTS = [4, 5, 6, 7, 9, 10, 14]
const THRESHOLD = 50

// Scoring criteria classification
function classifyInsightType(title) {
  const t = title.toLowerCase()
  if (t.includes('supplier') || t.includes('consolidat')) return 'supplier_consolidation'
  if (t.includes('contract')) return 'contract_optimization'
  if (t.includes('commodity') || t.includes('category')) return 'category_management'
  if (t.includes('timing') || t.includes('budget')) return 'timing_optimization'
  return 'general'
}

// Simple relevance scorer
function scoreRecord(record, criteria, allRecords) {
  let score = 0
  
  // Direct match (40 pts max)
  if (criteria.targetSupplier && record.supplier?.toLowerCase().includes(criteria.targetSupplier.toLowerCase())) {
    score += 15
  }
  if (criteria.targetCommodity && record.commodity?.toLowerCase().includes(criteria.targetCommodity.toLowerCase())) {
    score += 15
  }
  if (criteria.targetCategory && record.category?.toLowerCase().includes(criteria.targetCategory.toLowerCase())) {
    score += 10
  }
  
  // Temporal alignment (20 pts max)
  const recordYear = record.year
  if (recordYear >= 2023 && recordYear <= 2024) {
    score += 20
  }
  
  // Spend significance (20 pts - top 25%)
  const amounts = allRecords.map(r => parseFloat(r.reporting_total || r.amount || 0)).sort((a,b) => b-a)
  const p75 = amounts[Math.floor(amounts.length * 0.25)] || 0
  if (parseFloat(record.reporting_total || record.amount || 0) >= p75) {
    score += 20
  }
  
  // Frequency relevance (10 pts)
  const sameSupplier = allRecords.filter(r => r.supplier === record.supplier).length
  if (sameSupplier >= 3) score += 10
  else if (sameSupplier >= 2) score += 5
  
  // Completeness (10 pts)
  if (record.supplier && record.commodity && record.year) score += 10
  
  return score
}

async function regenerate(insightId) {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`Insight #${insightId}`)
  
  const insight = await pool.query('SELECT * FROM ai_insights WHERE id = $1', [insightId])
  if (insight.rows.length === 0) {
    console.log('Not found')
    return
  }
  
  const row = insight.rows[0]
  console.log(`Title: ${row.title}`)
  
  const filterCriteria = typeof row.evidence_filter_criteria === 'string' 
    ? JSON.parse(row.evidence_filter_criteria) 
    : row.evidence_filter_criteria
  
  console.log(`Filters:`, filterCriteria)
  
  // Determine table & build query
  const useP2P = !!(filterCriteria.hfm_cost_groups || filterCriteria.hfm_entities)
  const table = useP2P ? 'procurement_to_pay' : 'baanspending'
  
  let whereClauses = []
  let params = []
  let paramIdx = 1
  
  // Year filter
  const years = filterCriteria.years || [2023, 2024]
  const yearCol = useP2P ? 'baan_year' : 'year'
  whereClauses.push(`${yearCol} = ANY($${paramIdx}::int[])`)
  params.push(years)
  paramIdx++
  
  // Commodities
  if (filterCriteria.commodities && filterCriteria.commodities.length > 0) {
    const commCol = useP2P ? 'baan_commodity' : 'commodity'
    whereClauses.push(`${commCol} = ANY($${paramIdx}::text[])`)
    params.push(filterCriteria.commodities)
    paramIdx++
  }
  
  // Description patterns (FIXED: OR logic for includes, AND logic for excludes)
  if (filterCriteria.description_patterns) {
    const descCol = useP2P ? 'baan_description' : 'description'
    
    // Include patterns with OR logic
    if (filterCriteria.description_patterns.include && filterCriteria.description_patterns.include.length > 0) {
      const orConditions = filterCriteria.description_patterns.include.map(() => {
        const cond = `${descCol} ILIKE $${paramIdx}`
        paramIdx++
        return cond
      })
      params.push(...filterCriteria.description_patterns.include.map(p => `%${p}%`))
      whereClauses.push(`(${orConditions.join(' OR ')})`)
    }
    
    // Exclude patterns with AND NOT logic
    if (filterCriteria.description_patterns.exclude && filterCriteria.description_patterns.exclude.length > 0) {
      for (const pattern of filterCriteria.description_patterns.exclude) {
        whereClauses.push(`${descCol} NOT ILIKE $${paramIdx}`)
        params.push(`%${pattern}%`)
        paramIdx++
      }
    }
  }
  
  // HFM Cost Groups
  if (filterCriteria.hfm_cost_groups && filterCriteria.hfm_cost_groups.length > 0) {
    whereClauses.push(`coupa_hfm_cost_group = ANY($${paramIdx}::text[])`)
    params.push(filterCriteria.hfm_cost_groups)
    paramIdx++
  }
  
  // Quarters
  if (filterCriteria.quarters && filterCriteria.quarters.length > 0) {
    const qtrCol = useP2P ? 'baan_quarter' : 'quarter'
    whereClauses.push(`${qtrCol} = ANY($${paramIdx}::text[])`)
    params.push(filterCriteria.quarters)
    paramIdx++
  }
  
  // Build SELECT with proper column aliases
  let select, amountCol
  if (useP2P) {
    select = `baan_year as year, baan_quarter as quarter, baan_month as month, baan_supplier as supplier, baan_commodity as commodity, baan_description as description, baan_reporting_total as reporting_total, coupa_hfm_cost_group as category, 'PROCUREMENT_TO_PAY' as source`
    amountCol = 'baan_reporting_total'
  } else {
    select = `year, quarter, month, supplier, commodity, description, reporting_total, 'BAANSPENDING' as source`
    amountCol = 'reporting_total'
  }
  
  const query = `SELECT ${select} FROM ${table} WHERE ${whereClauses.join(' AND ')} ORDER BY ${amountCol} DESC`
  
  console.log(`Table: ${table}`)
  console.log(`Query: ${whereClauses.join(' AND ')}`)
  console.log(`Params:`, params)
  
  const result = await pool.query(query, params)
  console.log(`Fetched: ${result.rows.length} records`)
  
  if (result.rows.length === 0) {
    console.log('⚠️  No records found')
    return
  }
  
  // Build scoring criteria
  const scoringCriteria = {
    targetSupplier: filterCriteria.supplier,
    targetCommodity: filterCriteria.commodity || (filterCriteria.commodities ? filterCriteria.commodities[0] : undefined),
    targetCategory: filterCriteria.category || (filterCriteria.hfm_cost_groups ? filterCriteria.hfm_cost_groups[0] : undefined),
    targetCostCenter: filterCriteria.cost_center,
    insightType: classifyInsightType(row.title)
  }
  
  // Score all records
  const scored = result.rows.map(r => ({
    ...r,
    score: scoreRecord(r, scoringCriteria, result.rows)
  }))
  
  // Filter by threshold
  const filtered = scored.filter(r => r.score >= THRESHOLD)
  
  const avgScore = scored.reduce((sum, r) => sum + r.score, 0) / scored.length
  console.log(`Scored: avg=${avgScore.toFixed(1)}, above threshold=${filtered.length}, below=${scored.length - filtered.length}`)
  
  if (filtered.length === 0) {
    console.log('⚠️  No records passed threshold')
    return
  }
  
  // Calculate baseline
  const baseline = filtered.reduce((sum, r) => sum + parseFloat(r.reporting_total || 0), 0)
  console.log(`Baseline: $${baseline.toLocaleString()}`)
  
  // Remove score field and update
  const finalRecords = filtered.map(r => {
    const { score, ...record } = r
    return record
  })
  
  await pool.query(
    'UPDATE ai_insights SET evidence_data_json = $1, updated_at = NOW() WHERE id = $2',
    [JSON.stringify(finalRecords), insightId]
  )
  
  console.log(`✅ Updated with ${finalRecords.length} records`)
}

async function main() {
  console.log('Evidence Regeneration with Relevance Scoring')
  console.log(`Threshold: ${THRESHOLD}`)
  
  for (const id of INSIGHTS) {
    try {
      await regenerate(id)
    } catch (err) {
      console.error(`❌ Error #${id}:`, err.message)
    }
  }
  
  await pool.end()
  console.log('\nComplete')
}

main().catch(console.error)
