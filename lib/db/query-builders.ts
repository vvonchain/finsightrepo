/**
 * Type-Safe Query Builders
 * Replace raw SQL with structured, type-safe query functions
 */

import { Database } from '@/lib/database'

const DEBUG_SQL = process.env.DEBUG_SQL === 'true'

function logSQL(method: string, query: string, params: any[]) {
  if (DEBUG_SQL) {
    console.log(`\n[SQL DEBUG] ${method}`)
    console.log('[SQL QUERY]', query.trim())
    console.log('[SQL PARAMS]', JSON.stringify(params))
  }
}

export interface TemporalQueryParams {
  year: number
  entityFilter?: string
  commodityFilter?: string
  supplierFilter?: string
  limit?: number
}

export interface SpendQueryParams {
  year?: number
  entity?: string
  commodity?: string
  supplier?: string
  costCenter?: string
  limit?: number
}

/**
 * TEMPORAL QUERIES - Monthly and Quarterly Trends
 * NOW USING: fact_p2p_unified (includes ALL 26,462 transactions)
 */
export class TemporalQueries {
  /**
   * Get monthly spending trends for a given year
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   * ENHANCED: Returns hierarchy metadata for business context
   */
  static async getMonthlySpending(params: TemporalQueryParams) {
    const { year, entityFilter, commodityFilter, supplierFilter, limit = 12 } = params
    
    let whereClause = 'WHERE fiscal_year = $1'
    const queryParams: any[] = [year]
    let paramIndex = 2

    if (entityFilter) {
      whereClause += ` AND hfm_entity = $${paramIndex++}`
      queryParams.push(entityFilter)
    }

    if (commodityFilter) {
      whereClause += ` AND commodity = $${paramIndex++}`
      queryParams.push(commodityFilter)
    }

    if (supplierFilter) {
      whereClause += ` AND supplier = $${paramIndex++}`
      queryParams.push(supplierFilter)
    }

    const query = `
      SELECT 
        fiscal_year,
        fiscal_month as month_num,
        TO_CHAR(TO_DATE(fiscal_month::text, 'MM'), 'Month') as month_name,
        SUM(amount_monthly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_monthly) as avg_transaction_amount,
        -- Hierarchy metadata for business context
        STRING_AGG(DISTINCT hfm_entity, ', ' ORDER BY hfm_entity) as hfm_entity,
        STRING_AGG(DISTINCT hfm_cost_group, ', ' ORDER BY hfm_cost_group) as hfm_cost_group,
        STRING_AGG(DISTINCT fim_account, ', ' ORDER BY fim_account) as fim_account,
        COUNT(DISTINCT hfm_entity) as entity_count,
        COUNT(DISTINCT cost_center) as cost_center_count
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY fiscal_year, fiscal_month
      ORDER BY fiscal_month
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('TemporalQueries.getMonthlySpending', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }

  /**
   * Get quarterly spending trends
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   * ENHANCED: Returns hierarchy metadata for business context
   */
  static async getQuarterlySpending(params: TemporalQueryParams) {
    const { year, entityFilter, limit = 4 } = params
    
    let whereClause = 'WHERE fiscal_year = $1'
    const queryParams: any[] = [year]
    let paramIndex = 2

    if (entityFilter) {
      whereClause += ` AND hfm_entity = $${paramIndex++}`
      queryParams.push(entityFilter)
    }

    const query = `
      SELECT 
        fiscal_year,
        fiscal_quarter as quarter_num,
        'Q' || fiscal_quarter || ' ' || fiscal_year as quarter,
        SUM(amount_quarterly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_quarterly) as avg_transaction_amount,
        -- Hierarchy metadata for business context
        STRING_AGG(DISTINCT hfm_entity, ', ' ORDER BY hfm_entity) as hfm_entity,
        STRING_AGG(DISTINCT hfm_cost_group, ', ' ORDER BY hfm_cost_group) as hfm_cost_group,
        STRING_AGG(DISTINCT fim_account, ', ' ORDER BY fim_account) as fim_account,
        COUNT(DISTINCT hfm_entity) as entity_count,
        COUNT(DISTINCT cost_center) as cost_center_count
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY fiscal_year, fiscal_quarter
      ORDER BY fiscal_quarter
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('TemporalQueries.getQuarterlySpending', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }

  /**
   * Year-over-year comparison
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   */
  static async getYearOverYearComparison(year1: number, year2: number, dimension: 'month' | 'quarter' = 'quarter') {
    const query = dimension === 'month' 
      ? `
        SELECT 
          fiscal_month as period_num,
          TO_CHAR(TO_DATE(fiscal_month::text, 'MM'), 'Month') as period,
          SUM(CASE WHEN fiscal_year = $1 THEN amount_monthly ELSE 0 END) as year1_spend,
          SUM(CASE WHEN fiscal_year = $2 THEN amount_monthly ELSE 0 END) as year2_spend,
          SUM(CASE WHEN fiscal_year = $2 THEN amount_monthly ELSE 0 END) - 
          SUM(CASE WHEN fiscal_year = $1 THEN amount_monthly ELSE 0 END) as variance,
          CASE 
            WHEN SUM(CASE WHEN fiscal_year = $1 THEN amount_monthly ELSE 0 END) > 0
            THEN (SUM(CASE WHEN fiscal_year = $2 THEN amount_monthly ELSE 0 END) - 
                  SUM(CASE WHEN fiscal_year = $1 THEN amount_monthly ELSE 0 END)) / 
                  SUM(CASE WHEN fiscal_year = $1 THEN amount_monthly ELSE 0 END) * 100
            ELSE 0
          END as variance_pct
        FROM fact_p2p_unified
        WHERE fiscal_year IN ($1, $2)
        GROUP BY fiscal_month
        ORDER BY fiscal_month
      `
      : `
        SELECT 
          fiscal_quarter as period_num,
          'Q' || fiscal_quarter as period,
          SUM(CASE WHEN fiscal_year = $1 THEN amount_quarterly ELSE 0 END) as year1_spend,
          SUM(CASE WHEN fiscal_year = $2 THEN amount_quarterly ELSE 0 END) as year2_spend,
          SUM(CASE WHEN fiscal_year = $2 THEN amount_quarterly ELSE 0 END) - 
          SUM(CASE WHEN fiscal_year = $1 THEN amount_quarterly ELSE 0 END) as variance,
          CASE 
            WHEN SUM(CASE WHEN fiscal_year = $1 THEN amount_quarterly ELSE 0 END) > 0
            THEN (SUM(CASE WHEN fiscal_year = $2 THEN amount_quarterly ELSE 0 END) - 
                  SUM(CASE WHEN fiscal_year = $1 THEN amount_quarterly ELSE 0 END)) / 
                  SUM(CASE WHEN fiscal_year = $1 THEN amount_quarterly ELSE 0 END) * 100
            ELSE 0
          END as variance_pct
        FROM fact_p2p_unified
        WHERE fiscal_year IN ($1, $2)
        GROUP BY fiscal_quarter
        ORDER BY fiscal_quarter
      `

    logSQL('TemporalQueries.getYearOverYearComparison', query, [year1, year2])
    const result = await Database.query(query, [year1, year2])
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }
}

/**
 * SPEND QUERIES - Aggregations and breakdowns
 * NOW USING: fact_p2p_unified (includes ALL 26,462 transactions)
 */
export class SpendQueries {
  /**
   * Get top suppliers by spend
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   */
  static async getTopSuppliers(params: SpendQueryParams) {
    const { year, entity, limit = 10 } = params
    
    let whereClause = ''
    const queryParams: any[] = []
    let paramIndex = 1

    if (year) {
      whereClause += `WHERE fiscal_year = $${paramIndex++}`
      queryParams.push(year)
    }

    if (entity) {
      whereClause += whereClause ? ` AND hfm_entity = $${paramIndex++}` : `WHERE hfm_entity = $${paramIndex++}`
      queryParams.push(entity)
    }

    const query = `
      SELECT 
        supplier,
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_yearly) as avg_transaction_amount,
        COUNT(DISTINCT commodity) as commodity_count
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY supplier
      ORDER BY total_spend DESC
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('SpendQueries.getTopSuppliers', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }

  /**
   * Get spending by commodity
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   */
  static async getSpendByCommodity(params: SpendQueryParams) {
    const { year, entity, limit = 10 } = params
    
    let whereClause = ''
    const queryParams: any[] = []
    let paramIndex = 1

    if (year) {
      whereClause += `WHERE fiscal_year = $${paramIndex++}`
      queryParams.push(year)
    }

    if (entity) {
      whereClause += whereClause ? ` AND hfm_entity = $${paramIndex++}` : `WHERE hfm_entity = $${paramIndex++}`
      queryParams.push(entity)
    }

    const query = `
      SELECT 
        commodity,
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_yearly) as avg_transaction_amount,
        COUNT(DISTINCT supplier) as supplier_count
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY commodity
      ORDER BY total_spend DESC
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('SpendQueries.getSpendByCommodity', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }

  /**
   * Get spending by HFM entity
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   */
  static async getSpendByEntity(params: SpendQueryParams) {
    const { year, limit = 10 } = params
    
    let whereClause = ''
    const queryParams: any[] = []
    let paramIndex = 1

    if (year) {
      whereClause += `WHERE fiscal_year = $${paramIndex++}`
      queryParams.push(year)
    }

    const query = `
      SELECT 
        hfm_entity,
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_yearly) as avg_transaction_amount
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY hfm_entity
      ORDER BY total_spend DESC
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('SpendQueries.getSpendByEntity', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }

  /**
   * Get spending by cost center
   * UPDATED: Uses fact_p2p_unified for complete data coverage
   */
  static async getSpendByCostCenter(params: SpendQueryParams) {
    const { year, entity, limit = 10 } = params
    
    let whereClause = ''
    const queryParams: any[] = []
    let paramIndex = 1

    if (year) {
      whereClause += `WHERE fiscal_year = $${paramIndex++}`
      queryParams.push(year)
    }

    if (entity) {
      whereClause += whereClause ? ` AND hfm_entity = $${paramIndex++}` : `WHERE hfm_entity = $${paramIndex++}`
      queryParams.push(entity)
    }

    const query = `
      SELECT 
        cost_center,
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        AVG(amount_yearly) as avg_transaction_amount
      FROM fact_p2p_unified
      ${whereClause}
      GROUP BY cost_center
      ORDER BY total_spend DESC
      LIMIT $${paramIndex}
    `

    queryParams.push(limit)
    
    logSQL('SpendQueries.getSpendByCostCenter', query, queryParams)
    const result = await Database.query(query, queryParams)
    if (DEBUG_SQL) console.log('[SQL RESULT] Rows:', result.rows.length)
    return result.rows
  }
}
