/**
 * Pro Mode Followup Query Generator v3.0 - Grounded Edition
 * 
 * DESIGN PRINCIPLES:
 * 1. Every suggested query MUST be directly answerable from the schema
 * 2. Use SPECIFIC entity names extracted from the response data
 * 3. Simple, unambiguous language that maps 1:1 to SQL patterns
 * 4. No vague or generic suggestions
 * 
 * SQL PATTERN MAPPING:
 * - "Top 10 X by spend" → SELECT X, SUM(amount) GROUP BY X ORDER BY DESC LIMIT 10
 * - "X spending by year" → SELECT year, SUM(amount) WHERE X = 'value' GROUP BY year
 * - "Compare X 2023 vs 2024" → SELECT year, SUM(amount) WHERE year IN (2023,2024) GROUP BY year
 */

export interface ProFollowupQuery {
  query: string
  rationale: string
  category: 'drill_down' | 'adjacent_entity' | 'temporal' | 'cross_dimension'
  sql_pattern?: string
}

export interface ProFollowupResult {
  queries: ProFollowupQuery[]
  reasoning?: string
  executionTime: number
}

interface ExtractedContext {
  suppliers: string[]
  commodities: string[]
  entities: string[]
  costGroups: string[]
  costCenters: string[]
  years: number[]
  primaryDimension: 'supplier' | 'commodity' | 'entity' | 'costGroup' | 'general'
}

/**
 * Generate entity-specific followup queries grounded to the schema
 * Uses extracted data to create specific, actionable queries
 */
export async function generateProFollowups(
  userQuery: string,
  responseData: any[],
  responseText?: string,
  sqlUsed?: string
): Promise<ProFollowupResult> {
  const startTime = Date.now()
  
  try {
    const context = extractContext(responseData, userQuery)
    let queries: ProFollowupQuery[] = []
    
    if (context.primaryDimension === 'supplier' && context.suppliers.length > 0) {
      queries = generateSupplierFollowups(context)
    } else if (context.primaryDimension === 'commodity' && context.commodities.length > 0) {
      queries = generateCommodityFollowups(context)
    } else if (context.primaryDimension === 'entity' && context.entities.length > 0) {
      queries = generateEntityFollowups(context)
    } else if (context.primaryDimension === 'costGroup' && context.costGroups.length > 0) {
      queries = generateCostGroupFollowups(context)
    } else {
      queries = generateGeneralFollowups(context)
    }
    
    if (queries.length < 4) {
      queries.push(...getContextualFallbacks(context, 4 - queries.length))
    }
    
    const executionTime = Date.now() - startTime
    console.log(`[Followup] Generated ${queries.length} grounded followups in ${executionTime}ms`)
    
    return {
      queries: queries.slice(0, 4),
      executionTime
    }
    
  } catch (error) {
    console.error('[ProFollowup] Generation error:', error)
    return {
      queries: generateFallbackQueries(userQuery, responseData),
      executionTime: Date.now() - startTime
    }
  }
}

function extractContext(data: any[], query: string): ExtractedContext {
  const suppliers = new Set<string>()
  const commodities = new Set<string>()
  const entities = new Set<string>()
  const costGroups = new Set<string>()
  const costCenters = new Set<string>()
  const years = new Set<number>()
  
  for (const row of data.slice(0, 15)) {
    if (row.supplier) suppliers.add(cleanEntityName(row.supplier))
    if (row.baan_supplier) suppliers.add(cleanEntityName(row.baan_supplier))
    if (row.commodity) commodities.add(row.commodity)
    if (row.baan_commodity) commodities.add(row.baan_commodity)
    if (row.hfm_entity) entities.add(row.hfm_entity)
    if (row.coupa_hfm_entity) entities.add(row.coupa_hfm_entity)
    if (row.hfm_cost_group) costGroups.add(row.hfm_cost_group)
    if (row.coupa_hfm_cost_group) costGroups.add(row.coupa_hfm_cost_group)
    if (row.cost_center) costCenters.add(row.cost_center)
    if (row.year) years.add(Number(row.year))
    if (row.fiscal_year_number) years.add(Number(row.fiscal_year_number))
  }
  
  const queryLower = query.toLowerCase()
  let primaryDimension: ExtractedContext['primaryDimension'] = 'general'
  
  if (queryLower.includes('supplier') || (suppliers.size > 0 && commodities.size === 0 && entities.size === 0)) {
    primaryDimension = 'supplier'
  } else if (queryLower.includes('commodity') || queryLower.includes('commodities')) {
    primaryDimension = 'commodity'
  } else if (queryLower.includes('entity') || queryLower.includes('leasheville')) {
    primaryDimension = 'entity'
  } else if (queryLower.includes('cost group') || queryLower.includes('overhead')) {
    primaryDimension = 'costGroup'
  } else if (suppliers.size > 0) {
    primaryDimension = 'supplier'
  } else if (commodities.size > 0) {
    primaryDimension = 'commodity'
  } else if (entities.size > 0) {
    primaryDimension = 'entity'
  }
  
  return {
    suppliers: Array.from(suppliers).slice(0, 5),
    commodities: Array.from(commodities).slice(0, 5),
    entities: Array.from(entities).slice(0, 5),
    costGroups: Array.from(costGroups).slice(0, 5),
    costCenters: Array.from(costCenters).slice(0, 5),
    years: Array.from(years).sort(),
    primaryDimension
  }
}

function cleanEntityName(name: string): string {
  if (!name) return ''
  return name.replace(/_US_\d+$/, '').replace(/_/g, ' ').trim()
}

function generateSupplierFollowups(ctx: ExtractedContext): ProFollowupQuery[] {
  const queries: ProFollowupQuery[] = []
  const topSupplier = ctx.suppliers[0]
  
  if (topSupplier) {
    queries.push({
      query: `${topSupplier} spend 2023 vs 2024`,
      rationale: 'Year-over-year comparison for this supplier',
      category: 'temporal',
      sql_pattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' AND year IN (2023, 2024) GROUP BY year`
    })
    
    queries.push({
      query: `${topSupplier} invoices by quarter 2024`,
      rationale: 'Quarterly invoice breakdown',
      category: 'drill_down',
      sql_pattern: `SELECT quarter, COUNT(*), SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' AND year = 2024 GROUP BY quarter`
    })
    
    queries.push({
      query: `What commodities does ${topSupplier} supply?`,
      rationale: 'Commodity breakdown for this supplier',
      category: 'cross_dimension',
      sql_pattern: `SELECT commodity, SUM(reporting_total) as total FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' GROUP BY commodity ORDER BY total DESC`
    })
  }
  
  if (ctx.suppliers.length > 1) {
    const secondSupplier = ctx.suppliers[1]
    queries.push({
      query: `${secondSupplier} total spend by year`,
      rationale: 'Explore another top supplier',
      category: 'adjacent_entity',
      sql_pattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${secondSupplier}%' GROUP BY year`
    })
  } else {
    queries.push({
      query: 'Top 10 commodities by spend',
      rationale: 'See commodity breakdown',
      category: 'adjacent_entity',
      sql_pattern: 'SELECT commodity, SUM(reporting_total) FROM baanspending GROUP BY commodity ORDER BY 2 DESC LIMIT 10'
    })
  }
  
  return queries
}

function generateCommodityFollowups(ctx: ExtractedContext): ProFollowupQuery[] {
  const queries: ProFollowupQuery[] = []
  const topCommodity = ctx.commodities[0]
  
  if (topCommodity) {
    queries.push({
      query: `Top 10 suppliers for ${topCommodity}`,
      rationale: 'See which suppliers provide this commodity',
      category: 'drill_down',
      sql_pattern: `SELECT supplier, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' GROUP BY supplier ORDER BY 2 DESC LIMIT 10`
    })
    
    queries.push({
      query: `${topCommodity} spend 2023 vs 2024`,
      rationale: 'Year-over-year trend for this commodity',
      category: 'temporal',
      sql_pattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' AND year IN (2023, 2024) GROUP BY year`
    })
    
    queries.push({
      query: `${topCommodity} quarterly spend 2024`,
      rationale: 'Quarterly pattern for this commodity',
      category: 'temporal',
      sql_pattern: `SELECT quarter, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' AND year = 2024 GROUP BY quarter ORDER BY quarter`
    })
  }
  
  if (ctx.commodities.length > 1) {
    const secondCommodity = ctx.commodities[1]
    queries.push({
      query: `${secondCommodity} top suppliers`,
      rationale: 'Explore another commodity',
      category: 'adjacent_entity',
      sql_pattern: `SELECT supplier, SUM(reporting_total) FROM baanspending WHERE commodity = '${secondCommodity}' GROUP BY supplier ORDER BY 2 DESC LIMIT 10`
    })
  } else {
    queries.push({
      query: 'Total spend by HFM entity',
      rationale: 'See entity-level breakdown',
      category: 'cross_dimension',
      sql_pattern: 'SELECT hfm_entity, SUM(amount) FROM coupaspending GROUP BY hfm_entity ORDER BY 2 DESC'
    })
  }
  
  return queries
}

function generateEntityFollowups(ctx: ExtractedContext): ProFollowupQuery[] {
  const queries: ProFollowupQuery[] = []
  const topEntity = ctx.entities[0]
  
  if (topEntity) {
    queries.push({
      query: `${topEntity} spend by cost group`,
      rationale: 'Cost group breakdown for this entity',
      category: 'drill_down',
      sql_pattern: `SELECT hfm_cost_group, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' GROUP BY hfm_cost_group ORDER BY 2 DESC`
    })
    
    queries.push({
      query: `${topEntity} quarterly spend 2024`,
      rationale: 'Quarterly pattern for this entity',
      category: 'temporal',
      sql_pattern: `SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' AND fiscal_year_number = 2024 GROUP BY fiscal_quarter_number`
    })
    
    queries.push({
      query: `${topEntity} top 10 suppliers`,
      rationale: 'Key suppliers for this entity',
      category: 'cross_dimension',
      sql_pattern: `SELECT baan_supplier, SUM(baan_reporting_total) FROM baan_coupa_matched WHERE coupa_hfm_entity = '${topEntity}' GROUP BY baan_supplier ORDER BY 2 DESC LIMIT 10`
    })
    
    queries.push({
      query: `${topEntity} spend 2023 vs 2024`,
      rationale: 'Year-over-year for this entity',
      category: 'temporal',
      sql_pattern: `SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' AND fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number`
    })
  }
  
  return queries
}

function generateCostGroupFollowups(ctx: ExtractedContext): ProFollowupQuery[] {
  const queries: ProFollowupQuery[] = []
  const topCostGroup = ctx.costGroups[0]
  
  if (topCostGroup) {
    queries.push({
      query: `${topCostGroup} spend by entity`,
      rationale: 'Entity breakdown for this cost group',
      category: 'drill_down',
      sql_pattern: `SELECT hfm_entity, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' GROUP BY hfm_entity ORDER BY 2 DESC`
    })
    
    queries.push({
      query: `${topCostGroup} quarterly spend 2024`,
      rationale: 'Quarterly trend for this cost group',
      category: 'temporal',
      sql_pattern: `SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' AND fiscal_year_number = 2024 GROUP BY fiscal_quarter_number`
    })
    
    queries.push({
      query: `${topCostGroup} top 10 suppliers`,
      rationale: 'Key suppliers for this cost group',
      category: 'cross_dimension',
      sql_pattern: `SELECT baan_supplier, SUM(baan_reporting_total) FROM baan_coupa_matched WHERE coupa_hfm_cost_group = '${topCostGroup}' GROUP BY baan_supplier ORDER BY 2 DESC LIMIT 10`
    })
    
    queries.push({
      query: `${topCostGroup} 2023 vs 2024`,
      rationale: 'Year-over-year comparison',
      category: 'temporal',
      sql_pattern: `SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' AND fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number`
    })
  }
  
  return queries
}

function generateGeneralFollowups(ctx: ExtractedContext): ProFollowupQuery[] {
  return [
    {
      query: 'Top 10 suppliers by total spend',
      rationale: 'See highest spending suppliers',
      category: 'drill_down',
      sql_pattern: 'SELECT supplier, SUM(reporting_total) FROM baanspending GROUP BY supplier ORDER BY 2 DESC LIMIT 10'
    },
    {
      query: 'Top 10 commodities by spend',
      rationale: 'See highest spending categories',
      category: 'drill_down',
      sql_pattern: 'SELECT commodity, SUM(reporting_total) FROM baanspending GROUP BY commodity ORDER BY 2 DESC LIMIT 10'
    },
    {
      query: 'Spend by HFM entity',
      rationale: 'Entity-level spending overview',
      category: 'adjacent_entity',
      sql_pattern: 'SELECT hfm_entity, SUM(amount) FROM coupaspending GROUP BY hfm_entity ORDER BY 2 DESC'
    },
    {
      query: 'Quarterly spend trend 2024',
      rationale: 'See 2024 quarterly pattern',
      category: 'temporal',
      sql_pattern: 'SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE fiscal_year_number = 2024 GROUP BY fiscal_quarter_number ORDER BY fiscal_quarter_number'
    }
  ]
}

function getContextualFallbacks(ctx: ExtractedContext, count: number): ProFollowupQuery[] {
  const fallbacks: ProFollowupQuery[] = []
  
  if (ctx.years.includes(2024) && ctx.years.includes(2023)) {
    fallbacks.push({
      query: 'Compare total spend 2023 vs 2024',
      rationale: 'Year-over-year total comparison',
      category: 'temporal',
      sql_pattern: 'SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number'
    })
  }
  
  if (ctx.entities.length === 0 && ctx.suppliers.length > 0) {
    fallbacks.push({
      query: 'Spend by HFM entity',
      rationale: 'See entity distribution',
      category: 'cross_dimension',
      sql_pattern: 'SELECT hfm_entity, SUM(amount) FROM coupaspending GROUP BY hfm_entity ORDER BY 2 DESC'
    })
  }
  
  if (ctx.suppliers.length === 0 && ctx.entities.length > 0) {
    fallbacks.push({
      query: 'Top 10 suppliers by spend',
      rationale: 'See supplier concentration',
      category: 'drill_down',
      sql_pattern: 'SELECT supplier, SUM(reporting_total) FROM baanspending GROUP BY supplier ORDER BY 2 DESC LIMIT 10'
    })
  }
  
  fallbacks.push({
    query: 'Manufacturing Overhead by year',
    rationale: 'Core manufacturing cost trend',
    category: 'temporal',
    sql_pattern: "SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = 'Manufacturing Overhead' GROUP BY fiscal_year_number"
  })
  
  return fallbacks.slice(0, count)
}

function generateFallbackQueries(userQuery: string, data: any[]): ProFollowupQuery[] {
  const context = extractContext(data, userQuery)
  return generateGeneralFollowups(context)
}
