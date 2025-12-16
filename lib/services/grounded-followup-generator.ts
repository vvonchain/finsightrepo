/**
 * Grounded Followup Query Generator v1.0
 * 
 * DESIGN PRINCIPLES:
 * 1. Every suggested query MUST be directly answerable from the schema
 * 2. Use SPECIFIC entity names extracted from the response data
 * 3. Simple, unambiguous language that maps 1:1 to SQL
 * 4. No vague or generic suggestions like "Show by entity"
 * 
 * SQL PATTERN MAPPING:
 * - "Top 10 X by spend" → SELECT X, SUM(amount) GROUP BY X ORDER BY DESC LIMIT 10
 * - "X spending by year" → SELECT year, SUM(amount) WHERE X = 'value' GROUP BY year
 * - "Compare X 2023 vs 2024" → SELECT year, SUM(amount) WHERE X = 'value' AND year IN (2023,2024) GROUP BY year
 * - "Show X invoices" → SELECT * FROM baanspending WHERE X = 'value' LIMIT 50
 */

export interface GroundedFollowup {
  query: string
  sqlPattern: string
  table: 'baanspending' | 'coupaspending' | 'baan_coupa_matched'
  category: 'temporal' | 'drilldown' | 'breakdown' | 'detail'
}

interface ExtractedContext {
  suppliers: string[]
  commodities: string[]
  entities: string[]
  costGroups: string[]
  costCenters: string[]
  years: number[]
  primaryDimension: 'supplier' | 'commodity' | 'entity' | 'costGroup' | 'general'
  hasTimeData: boolean
}

const VALID_SQL_TEMPLATES = {
  topSuppliersBySpend: {
    query: "Top 10 suppliers by spend",
    sql: "SELECT supplier, SUM(reporting_total) as total FROM baanspending GROUP BY supplier ORDER BY total DESC LIMIT 10",
    table: 'baanspending' as const
  },
  topCommoditiesBySpend: {
    query: "Top 10 commodities by spend",
    sql: "SELECT commodity, SUM(reporting_total) as total FROM baanspending GROUP BY commodity ORDER BY total DESC LIMIT 10",
    table: 'baanspending' as const
  },
  spendByEntity: {
    query: "Total spend by HFM entity",
    sql: "SELECT hfm_entity, SUM(amount) as total FROM coupaspending GROUP BY hfm_entity ORDER BY total DESC",
    table: 'coupaspending' as const
  },
  spendByCostGroup: {
    query: "Total spend by cost group",
    sql: "SELECT hfm_cost_group, SUM(amount) as total FROM coupaspending GROUP BY hfm_cost_group ORDER BY total DESC",
    table: 'coupaspending' as const
  },
  quarterlyTrend: {
    query: "Quarterly spend trend for 2024",
    sql: "SELECT fiscal_quarter_number, SUM(amount) as total FROM coupaspending WHERE fiscal_year_number = 2024 GROUP BY fiscal_quarter_number ORDER BY fiscal_quarter_number",
    table: 'coupaspending' as const
  },
  yoyComparison: {
    query: "Compare 2023 vs 2024 total spend",
    sql: "SELECT fiscal_year_number, SUM(amount) as total FROM coupaspending WHERE fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number",
    table: 'coupaspending' as const
  }
}

export class GroundedFollowupGenerator {
  
  static generate(
    userQuery: string,
    responseData: any[],
    sqlUsed?: string
  ): GroundedFollowup[] {
    const context = this.extractContext(responseData, userQuery)
    const followups: GroundedFollowup[] = []
    
    if (context.primaryDimension === 'supplier' && context.suppliers.length > 0) {
      followups.push(...this.generateSupplierFollowups(context))
    } else if (context.primaryDimension === 'commodity' && context.commodities.length > 0) {
      followups.push(...this.generateCommodityFollowups(context))
    } else if (context.primaryDimension === 'entity' && context.entities.length > 0) {
      followups.push(...this.generateEntityFollowups(context))
    } else if (context.primaryDimension === 'costGroup' && context.costGroups.length > 0) {
      followups.push(...this.generateCostGroupFollowups(context))
    } else {
      followups.push(...this.generateGeneralFollowups(context))
    }
    
    if (followups.length < 4) {
      followups.push(...this.getContextualFallbacks(context, 4 - followups.length))
    }
    
    return followups.slice(0, 4)
  }
  
  private static extractContext(data: any[], query: string): ExtractedContext {
    const suppliers = new Set<string>()
    const commodities = new Set<string>()
    const entities = new Set<string>()
    const costGroups = new Set<string>()
    const costCenters = new Set<string>()
    const years = new Set<number>()
    
    for (const row of data.slice(0, 15)) {
      if (row.supplier) suppliers.add(this.cleanName(row.supplier))
      if (row.baan_supplier) suppliers.add(this.cleanName(row.baan_supplier))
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
    
    if (queryLower.includes('supplier') || suppliers.size > 0 && commodities.size === 0) {
      primaryDimension = 'supplier'
    } else if (queryLower.includes('commodity') || queryLower.includes('commodities')) {
      primaryDimension = 'commodity'
    } else if (queryLower.includes('entity') || queryLower.includes('leasheville')) {
      primaryDimension = 'entity'
    } else if (queryLower.includes('cost group') || queryLower.includes('overhead')) {
      primaryDimension = 'costGroup'
    }
    
    return {
      suppliers: Array.from(suppliers).slice(0, 5),
      commodities: Array.from(commodities).slice(0, 5),
      entities: Array.from(entities).slice(0, 5),
      costGroups: Array.from(costGroups).slice(0, 5),
      costCenters: Array.from(costCenters).slice(0, 5),
      years: Array.from(years).sort(),
      primaryDimension,
      hasTimeData: years.size > 0
    }
  }
  
  private static cleanName(name: string): string {
    if (!name) return ''
    return name.replace(/_US_\d+$/, '').replace(/_/g, ' ').trim()
  }
  
  private static generateSupplierFollowups(ctx: ExtractedContext): GroundedFollowup[] {
    const followups: GroundedFollowup[] = []
    const topSupplier = ctx.suppliers[0]
    
    if (topSupplier) {
      followups.push({
        query: `${topSupplier} spending 2023 vs 2024`,
        sqlPattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' AND year IN (2023, 2024) GROUP BY year`,
        table: 'baanspending',
        category: 'temporal'
      })
      
      followups.push({
        query: `${topSupplier} invoices by quarter for 2024`,
        sqlPattern: `SELECT quarter, COUNT(*), SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' AND year = 2024 GROUP BY quarter`,
        table: 'baanspending',
        category: 'drilldown'
      })
      
      followups.push({
        query: `What commodities does ${topSupplier} supply?`,
        sqlPattern: `SELECT commodity, SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${topSupplier}%' GROUP BY commodity ORDER BY 2 DESC`,
        table: 'baanspending',
        category: 'breakdown'
      })
    }
    
    if (ctx.suppliers.length > 1) {
      const secondSupplier = ctx.suppliers[1]
      followups.push({
        query: `${secondSupplier} total spend by year`,
        sqlPattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE supplier ILIKE '%${secondSupplier}%' GROUP BY year`,
        table: 'baanspending',
        category: 'drilldown'
      })
    }
    
    return followups
  }
  
  private static generateCommodityFollowups(ctx: ExtractedContext): GroundedFollowup[] {
    const followups: GroundedFollowup[] = []
    const topCommodity = ctx.commodities[0]
    
    if (topCommodity) {
      followups.push({
        query: `Top 10 suppliers for ${topCommodity}`,
        sqlPattern: `SELECT supplier, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' GROUP BY supplier ORDER BY 2 DESC LIMIT 10`,
        table: 'baanspending',
        category: 'breakdown'
      })
      
      followups.push({
        query: `${topCommodity} spending 2023 vs 2024`,
        sqlPattern: `SELECT year, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' AND year IN (2023, 2024) GROUP BY year`,
        table: 'baanspending',
        category: 'temporal'
      })
      
      followups.push({
        query: `${topCommodity} quarterly trend for 2024`,
        sqlPattern: `SELECT quarter, SUM(reporting_total) FROM baanspending WHERE commodity = '${topCommodity}' AND year = 2024 GROUP BY quarter ORDER BY quarter`,
        table: 'baanspending',
        category: 'temporal'
      })
    }
    
    if (ctx.commodities.length > 1) {
      const secondCommodity = ctx.commodities[1]
      followups.push({
        query: `${secondCommodity} top suppliers`,
        sqlPattern: `SELECT supplier, SUM(reporting_total) FROM baanspending WHERE commodity = '${secondCommodity}' GROUP BY supplier ORDER BY 2 DESC LIMIT 10`,
        table: 'baanspending',
        category: 'breakdown'
      })
    }
    
    return followups
  }
  
  private static generateEntityFollowups(ctx: ExtractedContext): GroundedFollowup[] {
    const followups: GroundedFollowup[] = []
    const topEntity = ctx.entities[0]
    
    if (topEntity) {
      followups.push({
        query: `${topEntity} spending by cost group`,
        sqlPattern: `SELECT hfm_cost_group, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' GROUP BY hfm_cost_group ORDER BY 2 DESC`,
        table: 'coupaspending',
        category: 'breakdown'
      })
      
      followups.push({
        query: `${topEntity} quarterly trend for 2024`,
        sqlPattern: `SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' AND fiscal_year_number = 2024 GROUP BY fiscal_quarter_number`,
        table: 'coupaspending',
        category: 'temporal'
      })
      
      followups.push({
        query: `${topEntity} top 10 suppliers`,
        sqlPattern: `SELECT baan_supplier, SUM(baan_reporting_total) FROM baan_coupa_matched WHERE coupa_hfm_entity = '${topEntity}' GROUP BY baan_supplier ORDER BY 2 DESC LIMIT 10`,
        table: 'baan_coupa_matched',
        category: 'breakdown'
      })
      
      followups.push({
        query: `${topEntity} spending 2023 vs 2024`,
        sqlPattern: `SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_entity = '${topEntity}' AND fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number`,
        table: 'coupaspending',
        category: 'temporal'
      })
    }
    
    return followups
  }
  
  private static generateCostGroupFollowups(ctx: ExtractedContext): GroundedFollowup[] {
    const followups: GroundedFollowup[] = []
    const topCostGroup = ctx.costGroups[0]
    
    if (topCostGroup) {
      followups.push({
        query: `${topCostGroup} spending by entity`,
        sqlPattern: `SELECT hfm_entity, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' GROUP BY hfm_entity ORDER BY 2 DESC`,
        table: 'coupaspending',
        category: 'breakdown'
      })
      
      followups.push({
        query: `${topCostGroup} quarterly trend for 2024`,
        sqlPattern: `SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' AND fiscal_year_number = 2024 GROUP BY fiscal_quarter_number`,
        table: 'coupaspending',
        category: 'temporal'
      })
      
      followups.push({
        query: `${topCostGroup} top suppliers`,
        sqlPattern: `SELECT baan_supplier, SUM(baan_reporting_total) FROM baan_coupa_matched WHERE coupa_hfm_cost_group = '${topCostGroup}' GROUP BY baan_supplier ORDER BY 2 DESC LIMIT 10`,
        table: 'baan_coupa_matched',
        category: 'breakdown'
      })
      
      followups.push({
        query: `${topCostGroup} 2023 vs 2024 comparison`,
        sqlPattern: `SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = '${topCostGroup}' AND fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number`,
        table: 'coupaspending',
        category: 'temporal'
      })
    }
    
    return followups
  }
  
  private static generateGeneralFollowups(ctx: ExtractedContext): GroundedFollowup[] {
    const followups: GroundedFollowup[] = []
    
    followups.push({
      query: "Top 10 suppliers by total spend",
      sqlPattern: "SELECT supplier, SUM(reporting_total) as total FROM baanspending GROUP BY supplier ORDER BY total DESC LIMIT 10",
      table: 'baanspending',
      category: 'breakdown'
    })
    
    followups.push({
      query: "Top 10 commodities by spend",
      sqlPattern: "SELECT commodity, SUM(reporting_total) as total FROM baanspending GROUP BY commodity ORDER BY total DESC LIMIT 10",
      table: 'baanspending',
      category: 'breakdown'
    })
    
    followups.push({
      query: "Total spend by HFM entity",
      sqlPattern: "SELECT hfm_entity, SUM(amount) as total FROM coupaspending GROUP BY hfm_entity ORDER BY total DESC",
      table: 'coupaspending',
      category: 'breakdown'
    })
    
    followups.push({
      query: "Quarterly spending trend for 2024",
      sqlPattern: "SELECT fiscal_quarter_number, SUM(amount) FROM coupaspending WHERE fiscal_year_number = 2024 GROUP BY fiscal_quarter_number ORDER BY fiscal_quarter_number",
      table: 'coupaspending',
      category: 'temporal'
    })
    
    return followups
  }
  
  private static getContextualFallbacks(ctx: ExtractedContext, count: number): GroundedFollowup[] {
    const fallbacks: GroundedFollowup[] = []
    
    if (ctx.hasTimeData && ctx.years.includes(2024)) {
      fallbacks.push({
        query: "Compare total spend 2023 vs 2024",
        sqlPattern: "SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE fiscal_year_number IN (2023, 2024) GROUP BY fiscal_year_number",
        table: 'coupaspending',
        category: 'temporal'
      })
    }
    
    if (ctx.entities.length > 0 && ctx.suppliers.length === 0) {
      fallbacks.push({
        query: "Top 10 suppliers across all entities",
        sqlPattern: "SELECT supplier, SUM(reporting_total) FROM baanspending GROUP BY supplier ORDER BY 2 DESC LIMIT 10",
        table: 'baanspending',
        category: 'breakdown'
      })
    }
    
    if (ctx.suppliers.length > 0 && ctx.entities.length === 0) {
      fallbacks.push({
        query: "Spending breakdown by HFM entity",
        sqlPattern: "SELECT hfm_entity, SUM(amount) FROM coupaspending GROUP BY hfm_entity ORDER BY 2 DESC",
        table: 'coupaspending',
        category: 'breakdown'
      })
    }
    
    fallbacks.push({
      query: "Manufacturing Overhead total spend by year",
      sqlPattern: "SELECT fiscal_year_number, SUM(amount) FROM coupaspending WHERE hfm_cost_group = 'Manufacturing Overhead' GROUP BY fiscal_year_number",
      table: 'coupaspending',
      category: 'temporal'
    })
    
    return fallbacks.slice(0, count)
  }
}

export function generateGroundedFollowups(
  userQuery: string,
  responseData: any[],
  sqlUsed?: string
): GroundedFollowup[] {
  return GroundedFollowupGenerator.generate(userQuery, responseData, sqlUsed)
}
