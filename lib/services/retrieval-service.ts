/**
 * Unified Retrieval Service
 * 
 * Single entry point for all data retrieval with 4 strategy handlers:
 * 1. PATTERN_SQL - Direct pattern match with SQL template
 * 2. SPEND_AGGREGATION - Dynamic spend aggregations/rankings
 * 3. TEMPORAL_VARIANCE - Time-series and variance analysis
 * 4. INSIGHT_CATALOG - AI insights lookup
 */

import Database from '@/lib/database';
import { 
  ExecutionPlan, 
  StaticExecutionPlan,
  DynamicExecutionPlan,
  QueryResult, 
  Strategy,
  QueryDescriptor,
  ResponseType
} from '@/lib/types/pipeline-types';
import { ResponseFormatter } from './response-formatter';
import { findQueryPattern, QueryPattern } from '@/lib/query-pipeline/schema-registry';
import { getSpendColumn, getFiscalYearColumn } from '@/lib/utils/table-column-mapping';
import { resolveSupplierSynonym, buildSupplierWhereClause } from '@/lib/utils/supplier-fuzzy-matcher';

const responseFormatter = new ResponseFormatter();

interface HandlerResult {
  data: any[];
  sql: string;
  params: any[];
  executionTimeMs: number;
  metadata?: {
    suggestion?: string;
    numericCostCenterQuery?: boolean;
    queriedCode?: string;
  };
  rawTransactions?: any[];
  rawTransactionsSql?: string;
}

interface YearParams {
  years: number[];
  isSingleYear: boolean;
  sqlClause: (yearCol: string, startParamIndex: number) => string;
}

abstract class StrategyHandler {
  abstract readonly strategy: Strategy;
  
  abstract execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult>;
  
  /**
   * Get year parameters based on priority: entities.year > entities.years > default [2023, 2024]
   * Returns years array, single year flag, and a function to build SQL clause
   */
  protected getYearParams(entities: any): YearParams {
    if (entities.year) {
      return {
        years: [entities.year],
        isSingleYear: true,
        sqlClause: (yearCol: string, startParamIndex: number) => `${yearCol} = $${startParamIndex}`
      };
    } else if (entities.years && entities.years.length > 0) {
      const years = entities.years as number[];
      console.log(`[INFO] Using entities.years array: ${years.join(', ')}`);
      return {
        years,
        isSingleYear: years.length === 1,
        sqlClause: (yearCol: string, startParamIndex: number) => {
          if (years.length === 1) {
            return `${yearCol} = $${startParamIndex}`;
          }
          const placeholders = years.map((_, i) => `$${startParamIndex + i}`).join(', ');
          return `${yearCol} IN (${placeholders})`;
        }
      };
    } else {
      console.log(`[INFO] Using default years: 2023, 2024`);
      return {
        years: [2023, 2024],
        isSingleYear: false,
        sqlClause: (yearCol: string, startParamIndex: number) => `${yearCol} IN ($${startParamIndex}, $${startParamIndex + 1})`
      };
    }
  }
  
  protected async executeSQL(sql: string, params: any[]): Promise<{ rows: any[]; executionTimeMs: number }> {
    const client = await Database.getClient();
    const startTime = Date.now();
    
    try {
      console.log(`[${this.strategy}] Executing SQL:`, sql.substring(0, 200));
      const result = await client.query(sql, params);
      const executionTimeMs = Date.now() - startTime;
      console.log(`[${this.strategy}] Returned ${result.rows.length} rows in ${executionTimeMs}ms`);
      return { rows: result.rows, executionTimeMs };
    } finally {
      client.release();
    }
  }
}

class PatternSQLHandler extends StrategyHandler {
  readonly strategy: Strategy = 'PATTERN_SQL';
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult> {
    const startTime = Date.now();
    
    // Static plans have pre-built SQL
    if (plan.planType === 'static') {
      const staticPlan = plan as StaticExecutionPlan;
      const { rows, executionTimeMs } = await this.executeSQL(staticPlan.sql, staticPlan.params);
      
      return {
        data: rows,
        sql: staticPlan.sql,
        params: staticPlan.params,
        executionTimeMs
      };
    }
    
    // Dynamic plans need SQL generation (fallback for edge cases)
    const dynamicPlan = plan as DynamicExecutionPlan;
    
    // Build table-specific SELECT with transaction identifiers
    const primaryTable = plan.primaryTable;
    let selectClause: string;
    let whereClause: string;
    
    if (primaryTable === 'baanspending') {
      selectClause = `
        id,
        year as fiscal_year,
        month,
        quarter,
        supplier,
        commodity,
        description,
        invoice_number,
        invoice_created_date,
        reporting_total as amount,
        po_ship_to_city,
        chart_of_accounts,
        accounting_currency
      `;
      whereClause = 'year = $1 AND location = $2';
    } else if (primaryTable === 'coupaspending') {
      selectClause = `
        id,
        fiscal_year_number as fiscal_year,
        fiscal_year_month,
        fiscal_quarter_number,
        fiscal_day,
        reference,
        hfm_entity,
        hfm_cost_group,
        fim_account,
        account,
        cost_center,
        amount,
        transaction_type_code
      `;
      whereClause = 'fiscal_year_number = $1';
    } else {
      // Fallback for other tables
      selectClause = '*';
      whereClause = '1=1';
    }
    
    // Use getYearParams for consistent year filtering
    const yearParams = this.getYearParams(descriptor.entities);
    const params: any[] = [];
    
    // Build WHERE clause with year params
    let finalWhereClause: string;
    if (primaryTable === 'baanspending') {
      params.push(...yearParams.years, 'Asheville NC');
      finalWhereClause = `${yearParams.sqlClause('year', 1)} AND location = $${params.length}`;
    } else if (primaryTable === 'coupaspending') {
      params.push(...yearParams.years);
      finalWhereClause = yearParams.sqlClause('fiscal_year_number', 1);
    } else {
      finalWhereClause = whereClause;
    }
    
    const sql = `
      SELECT ${selectClause}
      FROM ${primaryTable}
      WHERE ${finalWhereClause}
      ORDER BY ${primaryTable === 'coupaspending' ? 'fiscal_day' : 'invoice_created_date'} DESC
      LIMIT 20
    `;
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    
    return {
      data: rows,
      sql,
      params,
      executionTimeMs
    };
  }
}

class SpendAggregationHandler extends StrategyHandler {
  readonly strategy: Strategy = 'SPEND_AGGREGATION';
  
  private getAmountColumn(table: string): string {
    // Use the centralized table-aware column mapping utility
    // CRITICAL: Matched table should NEVER be used for spend queries
    if (table === 'baan_coupa_matched') {
      throw new Error('baan_coupa_matched table cannot be used for spend queries. Use baanspending or coupaspending source tables instead.');
    }
    return getSpendColumn(table);
  }
  
  private getYearColumn(table: string): string {
    if (table === 'coupaspending') return 'fiscal_year_number';
    if (table === 'baanspending') return 'year';
    return 'fiscal_year';
  }
  
  private getQuarterColumn(table: string): string {
    if (table === 'coupaspending') return 'fiscal_quarter_number';
    if (table === 'baanspending') return 'quarter';
    // CRITICAL: Matched table should NEVER be used for spend queries
    if (table === 'baan_coupa_matched') {
      throw new Error('baan_coupa_matched table cannot be used for spend queries. Use baanspending or coupaspending source tables instead.');
    }
    return 'fiscal_quarter';
  }
  
  /**
   * Build quarter filter clause if quarter is specified
   * CRITICAL FIX: Quarter filter was missing from many query paths, causing full-year data for quarter queries
   */
  private buildQuarterFilter(entities: any, quarterCol: string, params: any[]): string {
    if (entities.quarter) {
      const quarterNum = entities.quarter.replace('Q', '');
      params.push(parseInt(quarterNum));
      console.log(`[INFO] Quarter filter applied: ${quarterCol} = ${quarterNum}`);
      return ` AND ${quarterCol} = $${params.length}`;
    }
    return '';
  }
  
  /**
   * Build WHERE clause with table-aware filters
   * CRITICAL: baanspending lacks hfm_entity column - use location filter instead
   * coupaspending has hfm_entity column - use proper entity filters
   * FIX: Use strict equality for entity matching to prevent LEAsheville matching LEAshevilleOther
   * UPDATED: Default to showing 2023 AND 2024 data unless specific year requested
   */
  private buildWhereClause(entities: any, yearCol: string, quarterCol: string, params: any[], table: string): string {
    const whereClauses: string[] = [];
    
    // Year filter - support multi-year by default (2023 AND 2024)
    // Priority: entities.year (single) > entities.years (array) > default [2023, 2024]
    if (entities.year) {
      params.push(entities.year);
      whereClauses.push(`${yearCol} = $${params.length}`);
    } else if (entities.years && entities.years.length > 0) {
      // Use years array from getDefaultYearFilter or explicit range
      const yearPlaceholders = entities.years.map((_: number, i: number) => `$${params.length + i + 1}`).join(', ');
      entities.years.forEach((y: number) => params.push(y));
      whereClauses.push(`${yearCol} IN (${yearPlaceholders})`);
      console.log(`[INFO] Using years array filter: ${entities.years.join(', ')}`);
    } else {
      // Default: show both 2023 and 2024 data
      params.push(2023);
      params.push(2024);
      whereClauses.push(`${yearCol} IN ($${params.length - 1}, $${params.length})`);
    }
    
    // CRITICAL: Table-aware entity filtering
    if (table === 'baanspending') {
      // baanspending lacks hfm_entity column - always filter by location
      // All baanspending data represents ALL Asheville entities combined
      params.push('Asheville NC');
      whereClauses.push(`location = $${params.length}`);
      // Log warning if entity filter was requested but can't be applied
      if (entities.entity) {
        console.log(`[WARN] baanspending query: Entity filter '${entities.entity}' requested but table lacks hfm_entity column. Using location='Asheville NC' (all entities combined).`);
      }
    } else if (table === 'coupaspending') {
      // coupaspending HAS hfm_entity column - apply proper entity filter
      // FIX: Use STRICT equality (=) to prevent LEAsheville matching LEAshevilleOther/LEAshevilleSvc
      if (entities.entity) {
        params.push(entities.entity);
        whereClauses.push(`hfm_entity = $${params.length}`);
        console.log(`[INFO] Strict entity filter applied: hfm_entity = '${entities.entity}'`);
      }
      // Add cost group filter (coupaspending only) - strict equality for overhead filtering
      if (entities.costGroup) {
        params.push(entities.costGroup);
        whereClauses.push(`hfm_cost_group = $${params.length}`);
        console.log(`[INFO] Strict cost group filter applied: hfm_cost_group = '${entities.costGroup}'`);
      }
      // Add cost center filter (coupaspending only)
      if (entities.costCenter) {
        whereClauses.push(`cost_center ILIKE $${params.length + 1}`);
        params.push(`%${entities.costCenter}%`);
      }
      // Add FIM account filter (coupaspending only)
      if (entities.fimAccount) {
        whereClauses.push(`fim_account ILIKE $${params.length + 1}`);
        params.push(`%${entities.fimAccount}%`);
      }
      // Add account filter (coupaspending only)
      if (entities.account) {
        whereClauses.push(`account ILIKE $${params.length + 1}`);
        params.push(`%${entities.account}%`);
      }
    }
    
    // Add commodity filter (baanspending ONLY - coupaspending lacks commodity column)
    if (entities.commodity && table === 'baanspending') {
      whereClauses.push(`commodity ILIKE $${params.length + 1}`);
      params.push(`%${entities.commodity}%`);
    } else if (entities.commodity && table === 'coupaspending') {
      console.log(`[WARN] coupaspending query: Commodity filter '${entities.commodity}' requested but table lacks commodity column. Filter ignored.`);
    }
    
    // Add supplier filter (baanspending ONLY - coupaspending lacks supplier column)
    if (entities.supplier && table === 'baanspending') {
      whereClauses.push(`supplier ILIKE $${params.length + 1}`);
      params.push(`%${entities.supplier}%`);
    } else if (entities.supplier && table === 'coupaspending') {
      console.log(`[WARN] coupaspending query: Supplier filter '${entities.supplier}' requested but table lacks supplier column. Filter ignored.`);
    }
    
    // Add quarter filter (use table-aware column)
    if (entities.quarter) {
      const quarterNum = entities.quarter.replace('Q', '');
      params.push(parseInt(quarterNum));
      whereClauses.push(`${quarterCol} = $${params.length}`);
    }
    
    return whereClauses.join(' AND ');
  }
  
  /**
   * Build WHERE clause WITHOUT cost center filter
   * Used when user queries for numeric cost center code (e.g., "cost center 1000")
   * Database uses descriptive names, so we show top cost centers instead
   */
  private buildWhereClauseWithoutCostCenter(entities: any, yearCol: string, quarterCol: string, params: any[], table: string): string {
    const whereClauses: string[] = [];
    
    // Year filter
    if (entities.year) {
      params.push(entities.year);
      whereClauses.push(`${yearCol} = $${params.length}`);
    } else {
      params.push(2023);
      params.push(2024);
      whereClauses.push(`${yearCol} IN ($${params.length - 1}, $${params.length})`);
    }
    
    // Entity filters (but NOT cost center)
    if (table === 'coupaspending') {
      if (entities.entity) {
        params.push(entities.entity);
        whereClauses.push(`hfm_entity = $${params.length}`);
      }
      if (entities.costGroup) {
        params.push(entities.costGroup);
        whereClauses.push(`hfm_cost_group = $${params.length}`);
      }
      // Intentionally skip costCenter filter
    } else if (table === 'baanspending') {
      params.push('Asheville NC');
      whereClauses.push(`location = $${params.length}`);
    }
    
    // Quarter filter
    if (entities.quarter) {
      const quarterNum = entities.quarter.replace('Q', '');
      params.push(parseInt(quarterNum));
      whereClauses.push(`${quarterCol} = $${params.length}`);
    }
    
    return whereClauses.join(' AND ');
  }
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult> {
    const entities = descriptor.entities;
    const limit = entities.limit || 10;
    
    // Track metadata for response enhancement
    let numericCostCenterQuery = false;
    let queriedCostCenterCode: string | undefined;
    
    // Use primaryTable from metadata classification (not hardcoded)
    const primaryTable = plan.primaryTable;
    
    // === CROSS-DIMENSIONAL QUERY HANDLING ===
    // If QueryIntentRuleset routed to baan_coupa_matched, handle it directly
    if (primaryTable === 'baan_coupa_matched') {
      return this.executeCrossDimensionalQuery(descriptor, limit);
    }
    
    const amountCol = this.getAmountColumn(primaryTable);
    const yearCol = this.getYearColumn(primaryTable);
    const quarterCol = this.getQuarterColumn(primaryTable);
    
    // Build WHERE clause with table-aware filters
    // CRITICAL: baanspending gets location filter, coupaspending gets entity filter
    const params: any[] = [];
    const whereClause = this.buildWhereClause(entities, yearCol, quarterCol, params, primaryTable);
    
    let sql: string;
    
    // Determine aggregation type based on query
    const query = descriptor.normalizedQuery.toLowerCase();
    
    // CRITICAL SCHEMA LIMITATION CHECK:
    // coupaspending: has hfm_entity but NO supplier/commodity columns
    // baanspending: has supplier/commodity but NO hfm_entity column
    // Entity + supplier/commodity queries are IMPOSSIBLE with current schema!
    const hasEntityFilter = !!(entities.entity || entities.costGroup || entities.costCenter);
    const hasSupplierQuery = query.includes('supplier') || query.includes('vendor');
    const hasCommodityQuery = query.includes('commodit') || query.includes('category') || query.includes('categories');
    
    // CROSS-DIMENSIONAL QUERIES: Use baan_coupa_matched table for entity + supplier/commodity queries
    // baan_coupa_matched links Baan (supplier/commodity) with Coupa (hfm_entity/cost_group/cost_center) dimensions
    if (hasEntityFilter && (hasSupplierQuery || hasCommodityQuery)) {
      console.log(`[INFO] Cross-dimensional query detected - using baan_coupa_matched table`);
      
      // Build matched table query
      const matchedParams: any[] = [];
      const matchedWhere: string[] = ['is_matched = true'];
      
      // Add entity filters
      if (entities.entity) {
        matchedParams.push(entities.entity);
        matchedWhere.push(`coupa_hfm_entity = $${matchedParams.length}`);
      }
      if (entities.costGroup) {
        matchedParams.push(entities.costGroup);
        matchedWhere.push(`coupa_hfm_cost_group = $${matchedParams.length}`);
      }
      if (entities.costCenter) {
        matchedParams.push(`%${entities.costCenter}%`);
        matchedWhere.push(`coupa_cost_center ILIKE $${matchedParams.length}`);
      }
      
      // Year filter (default to both 2023 and 2024)
      if (entities.year) {
        matchedParams.push(entities.year);
        matchedWhere.push(`baan_year = $${matchedParams.length}`);
      } else {
        matchedParams.push(2023);
        matchedParams.push(2024);
        matchedWhere.push(`baan_year IN ($${matchedParams.length - 1}, $${matchedParams.length})`);
      }
      
      // Quarter filter for baan_coupa_matched (baan_quarter is text like "Q1", "Q2")
      if (entities.quarter) {
        const quarterVal = entities.quarter.startsWith('Q') ? entities.quarter : `Q${entities.quarter}`;
        matchedParams.push(quarterVal);
        matchedWhere.push(`baan_quarter = $${matchedParams.length}`);
      }
      
      // Build appropriate aggregation based on query type
      // FIXED: Detect if query wants supplier ranking (top X suppliers) vs breakdown by dimension
      const isSupplierRankingQuery = /top\s+\d*\s*suppliers?|which\s+suppliers?|supplier\s+ranking|suppliers?\s+by\s+spend/i.test(query);
      
      // FIXED: Detect if query wants commodity ranking (top X commodities) vs breakdown by dimension
      const isCommodityRankingQuery = /top\s+\d*\s*commodit(?:y|ies)|which\s+commodit(?:y|ies)|commodit(?:y|ies)\s+ranking|commodit(?:y|ies)\s+by\s+spend|highest\s+spending\s+commodit/i.test(query);
      
      // ENHANCED: Detect spending threshold queries like "suppliers over $500K" or "suppliers with spending > $1M"
      const thresholdMatch = query.match(/(?:over|above|greater\s+than|more\s+than|exceeding|>\s*)\s*\$?([\d,]+)([kKmM]?)/i);
      let thresholdValue: number | null = null;
      let thresholdHaving = '';
      if (thresholdMatch) {
        let amount = parseFloat(thresholdMatch[1].replace(/,/g, ''));
        const suffix = thresholdMatch[2].toLowerCase();
        if (suffix === 'k') amount *= 1000;
        if (suffix === 'm') amount *= 1000000;
        thresholdValue = amount;
        matchedParams.push(amount);
        thresholdHaving = `HAVING SUM(baan_reporting_total) >= $${matchedParams.length}`;
        console.log(`[INFO] Spending threshold detected: >= $${amount.toLocaleString()}`);
      }
      
      if (hasSupplierQuery) {
        if (isSupplierRankingQuery || thresholdValue) {
          // SUPPLIER RANKING with optional threshold: Aggregate by supplier only
          // This prevents the same supplier appearing multiple times
          sql = `
            SELECT 
              baan_supplier as supplier,
              COUNT(*) as transaction_count,
              SUM(baan_reporting_total) as baan_total,
              SUM(coupa_amount) as coupa_total,
              COUNT(DISTINCT baan_commodity) as commodity_count,
              COUNT(DISTINCT coupa_hfm_entity) as entity_count,
              COUNT(DISTINCT coupa_hfm_cost_group) as cost_group_count
            FROM baan_coupa_matched
            WHERE ${matchedWhere.join(' AND ')}
            GROUP BY baan_supplier
            ${thresholdHaving}
            ORDER BY baan_total DESC
            ${thresholdValue ? '' : `LIMIT ${limit}`}
          `;
          console.log(`[INFO] Supplier ranking query - aggregating by supplier only${thresholdValue ? ` with threshold >= $${thresholdValue.toLocaleString()}` : ''}`);
        } else {
          // SUPPLIER BREAKDOWN: Show supplier spend by entity/cost group
          sql = `
            SELECT 
              baan_supplier as supplier,
              coupa_hfm_entity as hfm_entity,
              coupa_hfm_cost_group as hfm_cost_group,
              COUNT(*) as transaction_count,
              SUM(baan_reporting_total) as baan_total,
              SUM(coupa_amount) as coupa_total,
              COUNT(DISTINCT baan_commodity) as commodity_count
            FROM baan_coupa_matched
            WHERE ${matchedWhere.join(' AND ')}
            GROUP BY baan_supplier, coupa_hfm_entity, coupa_hfm_cost_group
            ORDER BY baan_total DESC
            LIMIT ${limit}
          `;
        }
      } else if (hasCommodityQuery) {
        if (isCommodityRankingQuery) {
          // COMMODITY RANKING: Aggregate by commodity only
          // This prevents the same commodity appearing multiple times across cost centers
          sql = `
            SELECT 
              baan_commodity as commodity,
              COUNT(*) as transaction_count,
              SUM(baan_reporting_total) as baan_total,
              SUM(coupa_amount) as coupa_total,
              COUNT(DISTINCT baan_supplier) as supplier_count,
              COUNT(DISTINCT coupa_hfm_entity) as entity_count,
              COUNT(DISTINCT coupa_cost_center) as cost_center_count
            FROM baan_coupa_matched
            WHERE ${matchedWhere.join(' AND ')}
            GROUP BY baan_commodity
            ORDER BY baan_total DESC
            LIMIT ${limit}
          `;
          console.log(`[INFO] Commodity ranking query - aggregating by commodity only`);
        } else {
          // COMMODITY BREAKDOWN: Show commodity spend by entity/cost center
          sql = `
            SELECT 
              baan_commodity as commodity,
              coupa_hfm_entity as hfm_entity,
              coupa_cost_center as cost_center,
              COUNT(*) as transaction_count,
              SUM(baan_reporting_total) as baan_total,
              SUM(coupa_amount) as coupa_total,
              COUNT(DISTINCT baan_supplier) as supplier_count
            FROM baan_coupa_matched
            WHERE ${matchedWhere.join(' AND ')}
            GROUP BY baan_commodity, coupa_hfm_entity, coupa_cost_center
            ORDER BY baan_total DESC
            LIMIT ${limit}
          `;
        }
      } else {
        sql = `SELECT * FROM baan_coupa_matched WHERE ${matchedWhere.join(' AND ')} LIMIT ${limit}`;
      }
      
      const { rows, executionTimeMs } = await this.executeSQL(sql, matchedParams);
      console.log(`[INFO] Cross-dimensional query returned ${rows.length} rows from baan_coupa_matched`);
      
      return {
        data: rows,
        sql,
        params: matchedParams,
        executionTimeMs
      };
    }
    
    if (hasSupplierQuery) {
      // Supplier aggregation - use baanspending (confirmed no entity filter above)
      // baanspending: year column, reporting_total amount, location filter
      // UPDATED: Apply specific supplier filter when mentioned in query
      const baanParams: any[] = [];
      
      // Check if a specific supplier is mentioned - use ILIKE for fuzzy matching
      let supplierName = entities.supplier ? entities.supplier.split('_')[0] : null;
      
      // Skip automatic extraction for aggregate queries (top, all, diversity, consolidation)
      const isAggregateSupplierQuery = /top\s+suppliers?|all\s+suppliers?|supplier\s+(diversity|consolidation|opportunities)/i.test(query);
      
      // Skip automatic extraction for calculation/ratio/aggregation queries
      const isCalculationQuery = /\b(ratio|concentration|percentage|rate|average|mean|median|total|sum|count|distribution|breakdown by|group by)\b/i.test(query);
      
      // If no resolved supplier AND not an aggregate query AND not a calculation query, try to extract from query text
      if (!supplierName && !isAggregateSupplierQuery && !isCalculationQuery) {
        const supplierPatterns = [
          /(?:for|from|with)\s+([A-Z][A-Z0-9\s&\-]+?)(?:\s+supplier|\s+vendor)/i,
          /(?:supplier|vendor)\s+([A-Z][A-Z0-9\s&\-]+?)(?:\s|$|\?)/i,
          /spend\s+(?:for|with|from)\s+([A-Z][A-Z0-9\s&\-]+)/i
        ];
        for (const pattern of supplierPatterns) {
          const match = descriptor.normalizedQuery.match(pattern);
          if (match && match[1]) {
            supplierName = match[1].trim();
            console.log(`[INFO] Extracted supplier name from query text: ${supplierName}`);
            break;
          }
        }
      } else if (isCalculationQuery) {
        console.log(`[INFO] Skipping supplier extraction for calculation/aggregation query`);
      }
      
      const hasSpecificSupplier = !!supplierName;
      
      if (hasSpecificSupplier && supplierName) {
        // SPECIFIC SUPPLIER QUERY - filter by supplier name with synonym support
        // Use getYearParams for consistent year filtering
        console.log(`[INFO] Filtering for specific supplier: ${supplierName}`);
        
        const yearParams = this.getYearParams(entities);
        baanParams.push(...yearParams.years);
        const yearClause = yearParams.sqlClause('year', 1);
        
        // Use synonym dictionary for better supplier matching
        const synonymPatterns = resolveSupplierSynonym(supplierName);
        let supplierClause: string;
        let paramOffset = yearParams.years.length;
        
        if (synonymPatterns && synonymPatterns.length > 0) {
          // Use OR clause with all synonym patterns
          const startIdx = paramOffset + 1;
          const conditions = synonymPatterns.map((_, i) => 
            `supplier ILIKE $${startIdx + i}`
          );
          supplierClause = `(${conditions.join(' OR ')})`;
          baanParams.push(...synonymPatterns);
          paramOffset += synonymPatterns.length;
          console.log(`[INFO] Using supplier synonyms: ${synonymPatterns.join(', ')}`);
        } else {
          // Fallback to simple ILIKE
          baanParams.push(`%${supplierName}%`);
          paramOffset += 1;
          supplierClause = `supplier ILIKE $${paramOffset}`;
        }
        
        // GLOBAL SUPPLIER QUERY: Only add location filter if entity is specified
        // This allows "Amazon spend total" to query ALL data, not just Asheville NC
        const hasEntityContext = !!(entities.entity || (entities as any).location);
        let locationClause = '';
        if (hasEntityContext) {
          baanParams.push((entities as any).location || 'Asheville NC');
          locationClause = ` AND location = $${baanParams.length}`;
        } else {
          console.log(`[INFO] Global supplier query - skipping location filter for worldwide totals`);
        }
        
        sql = `
          SELECT 
            year as fiscal_year,
            supplier,
            SUM(reporting_total) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT commodity) as commodity_count,
            COUNT(DISTINCT location) as location_count
          FROM baanspending
          WHERE ${yearClause} AND ${supplierClause}${locationClause} AND supplier IS NOT NULL
          GROUP BY year, supplier
          ORDER BY year DESC, total_spend DESC
        `;
      } else {
        // TOP SUPPLIERS QUERY - no specific supplier filter
        // Use getYearParams for consistent year filtering
        const yearParams = this.getYearParams(entities);
        baanParams.push(...yearParams.years, 'Asheville NC', limit);
        const yearClause = yearParams.sqlClause('year', 1);
        const locationParamIdx = yearParams.years.length + 1;
        const limitParamIdx = yearParams.years.length + 2;
        
        if (yearParams.isSingleYear) {
          sql = `
            SELECT 
              year as fiscal_year,
              supplier,
              SUM(reporting_total) as total_spend,
              COUNT(*) as transaction_count,
              COUNT(DISTINCT commodity) as commodity_count
            FROM baanspending
            WHERE ${yearClause} AND location = $${locationParamIdx} AND supplier IS NOT NULL
            GROUP BY year, supplier
            ORDER BY total_spend DESC
            LIMIT $${limitParamIdx}
          `;
        } else {
          // Multi-year top suppliers: Get top suppliers by total spend across years
          // then show their yearly breakdown
          sql = `
            WITH top_suppliers AS (
              SELECT supplier, SUM(reporting_total) as total_combined_spend
              FROM baanspending
              WHERE ${yearClause} AND location = $${locationParamIdx} AND supplier IS NOT NULL
              GROUP BY supplier
              ORDER BY total_combined_spend DESC
              LIMIT $${limitParamIdx}
            )
            SELECT 
              year as fiscal_year,
              b.supplier,
              SUM(b.reporting_total) as total_spend,
              COUNT(*) as transaction_count,
              COUNT(DISTINCT b.commodity) as commodity_count
            FROM baanspending b
            JOIN top_suppliers t ON b.supplier = t.supplier
            WHERE ${yearClause.replace(/year/g, 'b.year')} AND b.location = $${locationParamIdx}
            GROUP BY b.year, b.supplier, t.total_combined_spend
            ORDER BY t.total_combined_spend DESC, b.year DESC
          `;
        }
      }
      params.length = 0;
      params.push(...baanParams);
      console.log(`[INFO] Supplier query forced to baanspending (has supplier data) - with fiscal year breakdown`);
    } else if (hasCommodityQuery) {
      // Commodity breakdown - use baanspending (confirmed no entity filter above)
      // Note: 'commodit' matches both 'commodity' and 'commodities'
      // baanspending: year column, reporting_total amount, location filter
      // UPDATED: Apply specific commodity filter when mentioned in query
      const baanParams: any[] = [];
      
      // Check if a specific commodity is mentioned - use ILIKE for fuzzy matching
      let commodityName = entities.commodity || null;
      
      // Skip automatic extraction for aggregate queries (top, all, compare, breakdown)
      const isAggregateCommodityQuery = /top\s+commodit|all\s+commodit|compare\s+commodity|commodity\s+(spending|breakdown)/i.test(query);
      
      // If no resolved commodity AND not an aggregate query, try to extract from query text
      if (!commodityName && !isAggregateCommodityQuery) {
        const commodityPatterns = [
          /(?:for|on)\s+([A-Z][A-Za-z\s\-]+?)\s+commodity/i,
          /commodity\s+([A-Z][A-Za-z\s\-]+?)(?:\s|$|\?)/i,
          /spend\s+(?:for|on)\s+([A-Z][A-Za-z\s\-]+)/i
        ];
        for (const pattern of commodityPatterns) {
          const match = descriptor.normalizedQuery.match(pattern);
          if (match && match[1]) {
            commodityName = match[1].trim();
            console.log(`[INFO] Extracted commodity name from query text: ${commodityName}`);
            break;
          }
        }
      }
      
      const hasSpecificCommodity = !!commodityName;
      
      if (hasSpecificCommodity && commodityName) {
        // SPECIFIC COMMODITY QUERY - filter by commodity name
        // Use getYearParams for consistent year filtering
        console.log(`[INFO] Filtering for specific commodity: ${commodityName}`);
        
        const yearParams = this.getYearParams(entities);
        baanParams.push(...yearParams.years, `%${commodityName}%`, 'Asheville NC');
        const yearClause = yearParams.sqlClause('year', 1);
        const commodityParamIdx = yearParams.years.length + 1;
        const locationParamIdx = yearParams.years.length + 2;
        
        sql = `
          SELECT 
            year as fiscal_year,
            commodity,
            SUM(reporting_total) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT supplier) as supplier_count
          FROM baanspending
          WHERE ${yearClause} AND commodity ILIKE $${commodityParamIdx} AND location = $${locationParamIdx} AND commodity IS NOT NULL
          GROUP BY year, commodity
          ORDER BY year DESC, total_spend DESC
        `;
      } else {
        // TOP COMMODITIES QUERY - no specific commodity filter
        // Use getYearParams for consistent year filtering
        const yearParams = this.getYearParams(entities);
        baanParams.push(...yearParams.years, 'Asheville NC', limit);
        const yearClause = yearParams.sqlClause('year', 1);
        const locationParamIdx = yearParams.years.length + 1;
        const limitParamIdx = yearParams.years.length + 2;
        
        if (yearParams.isSingleYear) {
          sql = `
            SELECT 
              year as fiscal_year,
              commodity,
              SUM(reporting_total) as total_spend,
              COUNT(*) as transaction_count,
              COUNT(DISTINCT supplier) as supplier_count
            FROM baanspending
            WHERE ${yearClause} AND location = $${locationParamIdx} AND commodity IS NOT NULL
            GROUP BY year, commodity
            ORDER BY total_spend DESC
            LIMIT $${limitParamIdx}
          `;
        } else {
          // Multi-year top commodities: Get top commodities by total spend across years
          // then show their yearly breakdown
          sql = `
            WITH top_commodities AS (
              SELECT commodity, SUM(reporting_total) as total_combined_spend
              FROM baanspending
              WHERE ${yearClause} AND location = $${locationParamIdx} AND commodity IS NOT NULL
              GROUP BY commodity
              ORDER BY total_combined_spend DESC
              LIMIT $${limitParamIdx}
            )
            SELECT 
              year as fiscal_year,
              b.commodity,
              SUM(b.reporting_total) as total_spend,
              COUNT(*) as transaction_count,
              COUNT(DISTINCT b.supplier) as supplier_count
            FROM baanspending b
            JOIN top_commodities t ON b.commodity = t.commodity
            WHERE ${yearClause.replace(/year/g, 'b.year')} AND b.location = $${locationParamIdx}
            GROUP BY b.year, b.commodity, t.total_combined_spend
            ORDER BY t.total_combined_spend DESC, b.year DESC
          `;
        }
      }
      params.length = 0;
      params.push(...baanParams);
      console.log(`[INFO] Commodity query forced to baanspending (has commodity data) - with fiscal year breakdown`);
    } else if ((query.includes('manufacturing overhead') || query.includes('service overhead')) && query.includes('by account')) {
      // SPECIAL CASE: "[Cost Group] spending by account" - filter by cost group, group by account
      // Use getYearParams for consistent year filtering
      const costGroupFilter = query.includes('manufacturing overhead') ? 'Manufacturing Overhead' : 'Service Overhead';
      const coupaParams: any[] = [];
      const yearParams = this.getYearParams(entities);
      coupaParams.push(...yearParams.years, costGroupFilter, limit);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      const costGroupParamIdx = yearParams.years.length + 1;
      const limitParamIdx = yearParams.years.length + 2;
      
      const coupaSpendCol = getSpendColumn('coupaspending');
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          account,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT hfm_entity) as entity_count
        FROM coupaspending
        WHERE ${yearClause} AND hfm_cost_group = $${costGroupParamIdx} AND account IS NOT NULL
        GROUP BY fiscal_year_number, account
        ORDER BY fiscal_year_number DESC, total_spend DESC
        LIMIT $${limitParamIdx}
      `;
      params.length = 0;
      params.push(...coupaParams);
      console.log(`[INFO] ${costGroupFilter} by account query: filtering by cost group, grouping by account - with fiscal year breakdown`);
    } else if ((query.includes('manufacturing overhead') || query.includes('service overhead')) && query.includes('by entity')) {
      // SPECIAL CASE: "[Cost Group] spending by entity" - filter by cost group, group by entity
      // Use getYearParams for consistent year filtering
      const costGroupFilter = query.includes('manufacturing overhead') ? 'Manufacturing Overhead' : 'Service Overhead';
      const coupaParams: any[] = [];
      const yearParams = this.getYearParams(entities);
      coupaParams.push(...yearParams.years, costGroupFilter);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      const costGroupParamIdx = yearParams.years.length + 1;
      
      const coupaSpendCol = getSpendColumn('coupaspending');
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          hfm_entity,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE ${yearClause} AND hfm_cost_group = $${costGroupParamIdx} AND hfm_entity IS NOT NULL
        GROUP BY fiscal_year_number, hfm_entity
        ORDER BY fiscal_year_number DESC, total_spend DESC
      `;
      params.length = 0;
      params.push(...coupaParams);
      console.log(`[INFO] ${costGroupFilter} by entity query: filtering by cost group, grouping by entity - with fiscal year breakdown`);
    } else if (/manufacturing.*(?:vs|versus|and|compared?\s+to).*service|service.*(?:vs|versus|and|compared?\s+to).*manufacturing|cost\s+group.*comparison|compare.*cost\s+groups?/i.test(query)) {
      // MULTI-COST-GROUP COMPARISON: Return both Manufacturing and Service Overhead
      // This handles queries like "Manufacturing vs Service Overhead totals"
      const coupaParams: any[] = [];
      const yearParams = this.getYearParams(entities);
      coupaParams.push(...yearParams.years);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      
      const coupaSpendCol = getSpendColumn('coupaspending');
      // Use CTE to calculate totals and percentages for comparison
      sql = `
        WITH cost_group_totals AS (
          SELECT 
            fiscal_year_number as fiscal_year,
            hfm_cost_group,
            SUM(${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT account) as account_count,
            COUNT(DISTINCT hfm_entity) as entity_count
          FROM coupaspending
          WHERE ${yearClause} AND hfm_cost_group IN ('Manufacturing Overhead', 'Service Overhead')
          GROUP BY fiscal_year_number, hfm_cost_group
        ),
        year_totals AS (
          SELECT fiscal_year, SUM(total_spend) as year_total
          FROM cost_group_totals
          GROUP BY fiscal_year
        )
        SELECT 
          cgt.fiscal_year,
          cgt.hfm_cost_group,
          cgt.total_spend,
          cgt.transaction_count,
          cgt.account_count,
          cgt.entity_count,
          ROUND((cgt.total_spend / NULLIF(yt.year_total, 0) * 100)::numeric, 2) as pct_of_year
        FROM cost_group_totals cgt
        JOIN year_totals yt ON cgt.fiscal_year = yt.fiscal_year
        ORDER BY cgt.fiscal_year DESC, cgt.total_spend DESC
      `;
      params.length = 0;
      params.push(...coupaParams);
      console.log(`[INFO] Multi-cost-group comparison query - returning both Manufacturing and Service Overhead with percentages`);
    } else if (query.includes('cost group') || query.includes('r&d') || 
               query.includes('manufacturing') || query.includes('overhead') || query.includes('cogs')) {
      // Cost group breakdown - REQUIRES coupaspending (baanspending lacks hfm_cost_group)
      // UPDATED: Always include fiscal year breakdown for multi-year visibility
      if (primaryTable === 'baanspending') {
        // Force coupaspending for cost group queries - rebuild WHERE clause with all filters
        const coupaParams: any[] = [];
        const coupaWhereClause = this.buildWhereClause(entities, 'fiscal_year_number', 'fiscal_quarter_number', coupaParams, 'coupaspending');
        // NOTE: coupaspending lacks supplier/commodity columns - use account for distinct count
        const coupaSpendCol = getSpendColumn('coupaspending');
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            hfm_cost_group,
            SUM(${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT account) as account_count,
            COUNT(DISTINCT cost_center) as cost_center_count
          FROM coupaspending
          WHERE ${coupaWhereClause} AND hfm_cost_group IS NOT NULL
          GROUP BY fiscal_year_number, hfm_cost_group
          ORDER BY fiscal_year_number DESC, total_spend DESC
        `;
        params.length = 0;
        params.push(...coupaParams);
        console.log(`[INFO] Cost group query redirected to coupaspending (baanspending lacks hfm_cost_group) - with fiscal year breakdown`);
      } else {
        // NOTE: If primaryTable is coupaspending, it lacks supplier column - use account instead
        const distinctCol = primaryTable === 'coupaspending' ? 'account' : 'supplier';
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            hfm_cost_group,
            SUM(${amountCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT ${distinctCol}) as ${distinctCol}_count,
            COUNT(DISTINCT cost_center) as cost_center_count
          FROM ${primaryTable}
          WHERE ${whereClause} AND hfm_cost_group IS NOT NULL
          GROUP BY fiscal_year_number, hfm_cost_group
          ORDER BY fiscal_year_number DESC, total_spend DESC
        `;
      }
    } else if (query.includes('entity') || query.includes('entities') || 
               (query.includes('compare') && !entities.supplier)) {
      // Entity breakdown / comparison - REQUIRES coupaspending (baanspending lacks hfm_entity)
      // UPDATED: Always include fiscal year breakdown for multi-year visibility
      // FIXED: For "compare X with other entities" queries, don't filter to single entity
      // FIXED: Exclude supplier comparison queries (e.g., "Compare CYIENT spending") from entity path
      
      // Detect entity comparison pattern
      const isEntityComparison = /compare.*(?:between|with|to|and).*entit/i.test(query) ||
                                  /entit.*compare/i.test(query) ||
                                  /(?:between|across)\s+entit/i.test(query);
      
      // Extract entity prefix for comparison (e.g., "LEAsheville" -> "LEA%")
      let entityPrefix: string | null = null;
      if (isEntityComparison && entities.entity) {
        // Get first 3-4 characters as prefix for related entities
        const baseEntity = entities.entity;
        if (/^[A-Za-z]{2,4}[A-Z]/.test(baseEntity)) {
          entityPrefix = baseEntity.match(/^[A-Za-z]+/)?.[0] || null;
          console.log(`[INFO] Entity comparison detected - using prefix '${entityPrefix}%' for related entities`);
        }
      }
      
      if (primaryTable === 'baanspending') {
        // Force coupaspending for entity queries - rebuild WHERE clause
        // Use getYearParams for consistent year filtering
        const coupaParams: any[] = [];
        const coupaSpendCol = getSpendColumn('coupaspending');
        const yearParams = this.getYearParams(entities);
        coupaParams.push(...yearParams.years);
        const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
        
        let entityFilter = '';
        if (isEntityComparison && entityPrefix) {
          coupaParams.push(`${entityPrefix}%`);
          entityFilter = `hfm_entity LIKE $${coupaParams.length}`;
        } else if (entities.entity && !isEntityComparison) {
          coupaParams.push(entities.entity);
          entityFilter = `hfm_entity = $${coupaParams.length}`;
        }
        
        const quarterFilter = this.buildQuarterFilter(entities, 'fiscal_quarter_number', coupaParams);
        
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            hfm_entity,
            SUM(${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT hfm_cost_group) as cost_group_count
          FROM coupaspending
          WHERE ${yearClause} ${entityFilter ? 'AND ' + entityFilter : ''}${quarterFilter} AND hfm_entity IS NOT NULL
          GROUP BY fiscal_year_number, hfm_entity
          ORDER BY fiscal_year_number DESC, total_spend DESC
        `;
        params.length = 0;
        params.push(...coupaParams);
        console.log(`[INFO] Entity ${isEntityComparison ? 'comparison' : 'query'} redirected to coupaspending - with fiscal year breakdown${entities.quarter ? ' and quarter filter' : ''}`);
      } else {
        // Use current table (coupaspending) with comparison support
        // Use getYearParams for consistent year filtering
        const coupaParams: any[] = [];
        const yearParams = this.getYearParams(entities);
        coupaParams.push(...yearParams.years);
        const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
        
        let entityFilter = '';
        if (isEntityComparison && entityPrefix) {
          coupaParams.push(`${entityPrefix}%`);
          entityFilter = `hfm_entity LIKE $${coupaParams.length}`;
        } else if (entities.entity && !isEntityComparison) {
          coupaParams.push(entities.entity);
          entityFilter = `hfm_entity = $${coupaParams.length}`;
        }
        
        const quarterFilter = this.buildQuarterFilter(entities, 'fiscal_quarter_number', coupaParams);
        
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            hfm_entity,
            SUM(${amountCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT hfm_cost_group) as cost_group_count
          FROM ${primaryTable}
          WHERE ${yearClause} ${entityFilter ? 'AND ' + entityFilter : ''}${quarterFilter} AND hfm_entity IS NOT NULL
          GROUP BY fiscal_year_number, hfm_entity
          ORDER BY fiscal_year_number DESC, total_spend DESC
        `;
        params.length = 0;
        params.push(...coupaParams);
      }
    } else if (query.includes('cost center') || query.includes('cost_center')) {
      // Cost center breakdown - REQUIRES coupaspending (baanspending lacks cost_center)
      // UPDATED: Always include fiscal year breakdown for multi-year visibility
      // FIXED: Handle numeric cost center codes (e.g., "1000") by showing top cost centers
      
      // Detect if user is querying for a numeric cost center code
      const numericCodeMatch = query.match(/cost\s+center\s+(\d+)/i);
      const isNumericCodeQuery = !!numericCodeMatch;
      
      if (isNumericCodeQuery) {
        // User queried for a numeric code (e.g., "cost center 1000") - show top cost centers instead
        numericCostCenterQuery = true;
        queriedCostCenterCode = numericCodeMatch![1];
        console.log(`[INFO] Numeric cost center code detected: ${queriedCostCenterCode}. Database uses descriptive names - showing top cost centers.`);
      }
      
      if (primaryTable === 'baanspending') {
        // Force coupaspending for cost center queries - rebuild WHERE clause with all filters
        const coupaParams: any[] = [];
        // For numeric code queries, don't apply cost center filter - show all top cost centers
        const coupaWhereClause = isNumericCodeQuery 
          ? this.buildWhereClauseWithoutCostCenter(entities, 'fiscal_year_number', 'fiscal_quarter_number', coupaParams, 'coupaspending')
          : this.buildWhereClause(entities, 'fiscal_year_number', 'fiscal_quarter_number', coupaParams, 'coupaspending');
        coupaParams.push(limit);
        // NOTE: coupaspending lacks supplier column - use account for distinct count
        const coupaSpendCol = getSpendColumn('coupaspending');
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            cost_center,
            SUM(${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT account) as account_count
          FROM coupaspending
          WHERE ${coupaWhereClause} AND cost_center IS NOT NULL
          GROUP BY fiscal_year_number, cost_center
          ORDER BY fiscal_year_number DESC, total_spend DESC
          LIMIT $${coupaParams.length}
        `;
        params.length = 0;
        params.push(...coupaParams);
        console.log(`[INFO] Cost center query redirected to coupaspending (baanspending lacks cost_center) - with fiscal year breakdown`);
      } else {
        // For numeric code queries, show all top cost centers instead of filtering
        const coupaParams: any[] = [];
        let whereClauseToUse: string;
        
        if (isNumericCodeQuery) {
          whereClauseToUse = this.buildWhereClauseWithoutCostCenter(entities, 'fiscal_year_number', 'fiscal_quarter_number', coupaParams, 'coupaspending');
        } else {
          whereClauseToUse = this.buildWhereClause(entities, 'fiscal_year_number', 'fiscal_quarter_number', coupaParams, 'coupaspending');
        }
        
        coupaParams.push(limit);
        // NOTE: If primaryTable is coupaspending, it lacks supplier column - use account instead
        const distinctCol = primaryTable === 'coupaspending' ? 'account' : 'supplier';
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            cost_center,
            SUM(${amountCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT ${distinctCol}) as ${distinctCol}_count
          FROM ${primaryTable}
          WHERE ${whereClauseToUse} AND cost_center IS NOT NULL
          GROUP BY fiscal_year_number, cost_center
          ORDER BY fiscal_year_number DESC, total_spend DESC
          LIMIT $${coupaParams.length}
        `;
        params.length = 0;
        params.push(...coupaParams);
      }
    } else if (query.includes('account') && !query.includes('account management')) {
      // Account/FIM Account breakdown - ALWAYS use coupaspending for proper account data
      // Use getYearParams for consistent year filtering
      const coupaParams: any[] = [];
      const yearParams = this.getYearParams(entities);
      coupaParams.push(...yearParams.years);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      
      let entityParamIdx = yearParams.years.length + 1;
      let limitParamIdx = yearParams.years.length + 1;
      let entityFilter = '';
      
      if (entities.entity) {
        coupaParams.push(entities.entity);
        entityFilter = `AND hfm_entity = $${entityParamIdx}`;
        limitParamIdx = entityParamIdx + 1;
      }
      coupaParams.push(limit);
      
      const coupaSpendCol = getSpendColumn('coupaspending');
      
      if (yearParams.isSingleYear) {
        sql = `
          SELECT 
            fiscal_year_number as fiscal_year,
            account,
            SUM(${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT hfm_entity) as entity_count
          FROM coupaspending
          WHERE ${yearClause} ${entityFilter} AND account IS NOT NULL
          GROUP BY fiscal_year_number, account
          ORDER BY total_spend DESC
          LIMIT $${limitParamIdx}
        `;
      } else {
        sql = `
          WITH top_accounts AS (
            SELECT account, SUM(${coupaSpendCol}) as total_combined_spend
            FROM coupaspending
            WHERE ${yearClause} ${entityFilter} AND account IS NOT NULL
            GROUP BY account
            ORDER BY total_combined_spend DESC
            LIMIT $${limitParamIdx}
          )
          SELECT 
            c.fiscal_year_number as fiscal_year,
            c.account,
            SUM(c.${coupaSpendCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT c.hfm_entity) as entity_count
          FROM coupaspending c
          JOIN top_accounts t ON c.account = t.account
          WHERE ${yearClause.replace(/fiscal_year_number/g, 'c.fiscal_year_number')} ${entityFilter.replace(/hfm_entity/g, 'c.hfm_entity')}
          GROUP BY c.fiscal_year_number, c.account, t.total_combined_spend
          ORDER BY t.total_combined_spend DESC, c.fiscal_year_number DESC
        `;
      }
      params.length = 0;
      params.push(...coupaParams);
      console.log(`[INFO] Account query redirected to coupaspending (proper GL account data) - with fiscal year breakdown`);
    } else if (query.includes('gl') || query.includes('gl code')) {
      // GL code breakdown (using account column)
      // UPDATED: Include fiscal year breakdown for multi-year visibility
      params.push(limit);
      const glYearCol = primaryTable === 'coupaspending' ? 'fiscal_year_number' : yearCol;
      sql = `
        SELECT 
          ${glYearCol} as fiscal_year,
          account,
          SUM(${amountCol}) as total_spend,
          COUNT(*) as transaction_count
        FROM ${primaryTable}
        WHERE ${whereClause} AND account IS NOT NULL
        GROUP BY ${glYearCol}, account
        ORDER BY fiscal_year DESC, total_spend DESC
        LIMIT $${params.length}
      `;
    } else if (query.includes('direct') || query.includes('indirect')) {
      // Direct vs Indirect spend classification
      // UPDATED: Include fiscal year breakdown for multi-year visibility
      // NOTE: coupaspending lacks supplier column
      const distinctCol = primaryTable === 'coupaspending' ? 'account' : 'supplier';
      const classYearCol = primaryTable === 'coupaspending' ? 'fiscal_year_number' : yearCol;
      sql = `
        SELECT 
          ${classYearCol} as fiscal_year,
          spend_classification,
          SUM(${amountCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT ${distinctCol}) as ${distinctCol}_count
        FROM ${primaryTable}
        WHERE ${whereClause} AND spend_classification IS NOT NULL
        GROUP BY ${classYearCol}, spend_classification
        ORDER BY fiscal_year DESC, total_spend DESC
      `;
    } else if (query.includes('by quarter') || query.includes('quarterly') || query.includes('per quarter')) {
      // QUARTERLY BREAKDOWN: Show spend broken down by quarter
      // FIXED: Added handler for "spend by quarter" queries that were returning cost group totals instead
      const coupaParams: any[] = [];
      const yearParams = this.getYearParams(entities);
      coupaParams.push(...yearParams.years);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      
      let entityFilter = '';
      if (entities.entity) {
        coupaParams.push(entities.entity);
        entityFilter = `AND hfm_entity = $${coupaParams.length}`;
      }
      
      let costGroupFilter = '';
      if (entities.costGroup) {
        coupaParams.push(entities.costGroup);
        costGroupFilter = `AND hfm_cost_group = $${coupaParams.length}`;
      }
      
      const coupaSpendCol = getSpendColumn('coupaspending');
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          'Q' || fiscal_quarter_number as quarter,
          fiscal_quarter_number as quarter_num,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT hfm_cost_group) as cost_group_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE ${yearClause} ${entityFilter} ${costGroupFilter}
        GROUP BY fiscal_year_number, fiscal_quarter_number
        ORDER BY fiscal_year_number, fiscal_quarter_number
      `;
      params.length = 0;
      params.push(...coupaParams);
      console.log(`[INFO] Quarterly breakdown query - showing spend by quarter with Q1-Q4 breakdown`);
    } else {
      // Default: total spend summary with entity/cost_group breakdown
      // CRITICAL: Always include hfm_entity and hfm_cost_group for coupaspending queries
      const summaryYearCol = primaryTable === 'coupaspending' ? 'fiscal_year_number' : yearCol;
      if (primaryTable === 'coupaspending') {
        sql = `
          SELECT 
            ${summaryYearCol} as fiscal_year,
            hfm_entity,
            hfm_cost_group,
            SUM(${amountCol}) as total_spend,
            COUNT(*) as transaction_count,
            COUNT(DISTINCT account) as account_count,
            COUNT(DISTINCT cost_center) as cost_center_count
          FROM ${primaryTable}
          WHERE ${whereClause}
          GROUP BY ${summaryYearCol}, hfm_entity, hfm_cost_group
          ORDER BY fiscal_year DESC, total_spend DESC
        `;
      } else {
        // Table-aware column selection: only count supplier/commodity if table has those columns
        const hasSupplierColumn = primaryTable === 'baanspending';
        const hasCommodityColumn = primaryTable === 'baanspending';
        const supplierCount = hasSupplierColumn ? ', COUNT(DISTINCT supplier) as supplier_count' : '';
        const commodityCount = hasCommodityColumn ? ', COUNT(DISTINCT commodity) as commodity_count' : '';
        
        sql = `
          SELECT 
            ${summaryYearCol} as fiscal_year,
            SUM(${amountCol}) as total_spend,
            COUNT(*) as transaction_count${supplierCount}${commodityCount}
          FROM ${primaryTable}
          WHERE ${whereClause}
          GROUP BY ${summaryYearCol}
          ORDER BY fiscal_year DESC
        `;
      }
    }
    
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    
    // Build result object
    const result: HandlerResult = {
      data: rows,
      sql,
      params,
      executionTimeMs
    };
    
    // Add metadata with suggestions only for numeric cost center queries
    if (numericCostCenterQuery && queriedCostCenterCode && rows.length > 0) {
      // Guard: only extract cost_center if the property exists in results
      const hasCostCenterColumn = rows[0] && 'cost_center' in rows[0];
      if (hasCostCenterColumn) {
        const topCostCenters = rows
          .slice(0, 5)
          .map(r => r.cost_center)
          .filter((cc): cc is string => typeof cc === 'string' && cc.length > 0);
        
        if (topCostCenters.length > 0) {
          result.metadata = {
            numericCostCenterQuery: true,
            queriedCode: queriedCostCenterCode,
            suggestion: `Cost center "${queriedCostCenterCode}" not found. Our database uses descriptive names like: ${topCostCenters.join(', ')}. Try searching for one of these instead.`
          };
        }
      }
    }
    
    // Fetch raw transactions for specific supplier/commodity queries
    if ((entities.supplier || entities.commodity) && primaryTable === 'baanspending') {
      try {
        const rawResult = await this.fetchRawTransactionsForEvidence(entities, 25);
        if (rawResult.data.length > 0) {
          result.rawTransactions = rawResult.data;
          result.rawTransactionsSql = rawResult.sql;
          console.log(`[SPEND_AGGREGATION] Also fetched ${rawResult.data.length} raw transaction records for evidence`);
        }
      } catch (error: any) {
        console.error(`[SPEND_AGGREGATION] Failed to fetch raw transactions:`, error.message);
      }
    }
    
    return result;
  }
  
  /**
   * Fetch raw transaction records for evidence display
   * Returns individual line items instead of aggregated totals
   */
  private async fetchRawTransactionsForEvidence(entities: any, limit: number = 25): Promise<{ data: any[]; sql: string }> {
    const whereFilters: string[] = [];
    const params: any[] = [];
    let paramIndex = 0;
    
    if (entities.supplier) {
      paramIndex++;
      whereFilters.push(`supplier ILIKE $${paramIndex}`);
      params.push(`%${entities.supplier}%`);
    }
    if (entities.commodity) {
      paramIndex++;
      whereFilters.push(`commodity ILIKE $${paramIndex}`);
      params.push(`%${entities.commodity}%`);
    }
    
    // Add year filter if specified
    if (entities.year) {
      paramIndex++;
      whereFilters.push(`year = $${paramIndex}`);
      params.push(entities.year);
    } else if (entities.years && entities.years.length > 0) {
      const yearPlaceholders = entities.years.map((_: number, i: number) => `$${paramIndex + i + 1}`).join(', ');
      entities.years.forEach((y: number) => {
        paramIndex++;
        params.push(y);
      });
      whereFilters.push(`year IN (${yearPlaceholders})`);
    }
    
    // Always add location filter for baanspending
    paramIndex++;
    whereFilters.push(`location = $${paramIndex}`);
    params.push('Asheville NC');
    
    paramIndex++;
    params.push(limit);
    
    const sql = `
      SELECT 
        supplier,
        commodity,
        reporting_total as amount,
        invoice_number,
        invoice_created_date,
        po_number,
        location,
        year,
        quarter_year as quarter
      FROM baanspending
      WHERE ${whereFilters.join(' AND ')}
      ORDER BY invoice_created_date DESC, reporting_total DESC
      LIMIT $${paramIndex}
    `;
    
    const { rows } = await this.executeSQL(sql, params);
    
    return { data: rows, sql };
  }
  
  /**
   * Execute cross-dimensional queries using baan_coupa_matched table
   * This table links Baan dimensions (supplier, commodity) with Coupa dimensions (entity, cost_group, cost_center)
   */
  private async executeCrossDimensionalQuery(descriptor: QueryDescriptor, limit: number): Promise<HandlerResult> {
    const entities = descriptor.entities;
    const query = descriptor.normalizedQuery.toLowerCase();
    const params: any[] = [];
    const whereClauses: string[] = ['is_matched = true'];
    
    console.log(`[INFO] Executing cross-dimensional query via baan_coupa_matched`);
    
    // Add entity filters (Coupa dimensions)
    if (entities.entity) {
      params.push(entities.entity);
      whereClauses.push(`coupa_hfm_entity = $${params.length}`);
    }
    if (entities.costGroup) {
      params.push(entities.costGroup);
      whereClauses.push(`coupa_hfm_cost_group = $${params.length}`);
    }
    if (entities.costCenter) {
      params.push(`%${entities.costCenter}%`);
      whereClauses.push(`coupa_cost_center ILIKE $${params.length}`);
    }
    
    // Add Baan dimension filters
    if (entities.commodity) {
      params.push(`%${entities.commodity}%`);
      whereClauses.push(`baan_commodity ILIKE $${params.length}`);
    }
    if (entities.supplier) {
      params.push(`%${entities.supplier}%`);
      whereClauses.push(`baan_supplier ILIKE $${params.length}`);
    }
    
    // Year filter (default to both 2023 and 2024)
    if (entities.year) {
      params.push(entities.year);
      whereClauses.push(`baan_year = $${params.length}`);
    } else {
      params.push(2023);
      params.push(2024);
      whereClauses.push(`baan_year IN ($${params.length - 1}, $${params.length})`);
    }
    
    // Quarter filter for baan_coupa_matched (baan_quarter is text like "Q1", "Q2")
    if (entities.quarter) {
      const quarterVal = entities.quarter.startsWith('Q') ? entities.quarter : `Q${entities.quarter}`;
      params.push(quarterVal);
      whereClauses.push(`baan_quarter = $${params.length}`);
    }
    
    let sql: string;
    const whereClause = whereClauses.join(' AND ');
    
    // Determine aggregation based on query intent
    const hasSupplierQuery = query.includes('supplier') || query.includes('vendor');
    const hasCommodityQuery = query.includes('commodit') || query.includes('category');
    const hasCostCenterQuery = query.includes('cost center') || query.includes('cost_center');
    
    if (hasSupplierQuery && hasCostCenterQuery) {
      // Cost center + supplier breakdown (for supplier count by cost center)
      sql = `
        SELECT 
          coupa_cost_center as cost_center,
          coupa_hfm_entity as hfm_entity,
          COUNT(DISTINCT baan_supplier) as supplier_count,
          COUNT(*) as transaction_count,
          SUM(baan_reporting_total) as baan_total,
          SUM(coupa_amount) as coupa_total
        FROM baan_coupa_matched
        WHERE ${whereClause}
        GROUP BY coupa_cost_center, coupa_hfm_entity
        ORDER BY baan_total DESC
        LIMIT ${limit}
      `;
    } else if (hasSupplierQuery) {
      // Supplier breakdown with entity/cost group context
      sql = `
        SELECT 
          baan_supplier as supplier,
          coupa_hfm_entity as hfm_entity,
          coupa_hfm_cost_group as hfm_cost_group,
          COUNT(*) as transaction_count,
          SUM(baan_reporting_total) as baan_total,
          SUM(coupa_amount) as coupa_total,
          COUNT(DISTINCT baan_commodity) as commodity_count
        FROM baan_coupa_matched
        WHERE ${whereClause}
        GROUP BY baan_supplier, coupa_hfm_entity, coupa_hfm_cost_group
        ORDER BY baan_total DESC
        LIMIT ${limit}
      `;
    } else if (hasCommodityQuery) {
      // Commodity breakdown with entity/cost center context
      sql = `
        SELECT 
          baan_commodity as commodity,
          coupa_hfm_entity as hfm_entity,
          coupa_cost_center as cost_center,
          COUNT(*) as transaction_count,
          SUM(baan_reporting_total) as baan_total,
          SUM(coupa_amount) as coupa_total,
          COUNT(DISTINCT baan_supplier) as supplier_count
        FROM baan_coupa_matched
        WHERE ${whereClause}
        GROUP BY baan_commodity, coupa_hfm_entity, coupa_cost_center
        ORDER BY baan_total DESC
        LIMIT ${limit}
      `;
    } else {
      // Default: summary by cost group
      sql = `
        SELECT 
          coupa_hfm_cost_group as hfm_cost_group,
          coupa_hfm_entity as hfm_entity,
          COUNT(DISTINCT baan_supplier) as supplier_count,
          COUNT(DISTINCT baan_commodity) as commodity_count,
          COUNT(*) as transaction_count,
          SUM(baan_reporting_total) as baan_total
        FROM baan_coupa_matched
        WHERE ${whereClause}
        GROUP BY coupa_hfm_cost_group, coupa_hfm_entity
        ORDER BY baan_total DESC
        LIMIT ${limit}
      `;
    }
    
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    console.log(`[INFO] Cross-dimensional query returned ${rows.length} rows from baan_coupa_matched`);
    
    return {
      data: rows,
      sql,
      params,
      executionTimeMs
    };
  }
}

class TemporalVarianceHandler extends StrategyHandler {
  readonly strategy: Strategy = 'TEMPORAL_VARIANCE';
  
  private getAmountColumn(table: string): string {
    // Use the centralized table-aware column mapping utility
    // CRITICAL: Matched table should NEVER be used for spend queries
    if (table === 'baan_coupa_matched') {
      throw new Error('baan_coupa_matched table cannot be used for spend queries. Use baanspending or coupaspending source tables instead.');
    }
    return getSpendColumn(table);
  }
  
  private getYearColumn(table: string): string {
    if (table === 'coupaspending') return 'fiscal_year_number';
    if (table === 'baanspending') return 'year';
    return 'fiscal_year';
  }
  
  private getMonthColumn(table: string): string {
    if (table === 'coupaspending') return 'fiscal_year_month';
    if (table === 'baanspending') return 'month';
    // CRITICAL: Matched table should NEVER be used for spend queries
    if (table === 'baan_coupa_matched') {
      throw new Error('baan_coupa_matched table cannot be used for spend queries. Use baanspending or coupaspending source tables instead.');
    }
    return 'fiscal_month';
  }
  
  private getQuarterColumn(table: string): string {
    if (table === 'coupaspending') return 'fiscal_quarter_number';
    if (table === 'baanspending') return 'quarter';
    // CRITICAL: Matched table should NEVER be used for spend queries
    if (table === 'baan_coupa_matched') {
      throw new Error('baan_coupa_matched table cannot be used for spend queries. Use baanspending or coupaspending source tables instead.');
    }
    return 'fiscal_quarter';
  }
  
  private buildWhereFilters(entities: any, params: any[]): string {
    const filters: string[] = [];
    
    // Entity filter
    if (entities.entity) {
      params.push(entities.entity);
      filters.push(`hfm_entity = $${params.length}`);
    }
    
    // Cost group filter
    if (entities.costGroup) {
      params.push(entities.costGroup);
      filters.push(`hfm_cost_group = $${params.length}`);
    }
    
    // NOTE: Commodity/supplier filters are NOT applied here
    // TemporalVarianceHandler always uses coupaspending (line 1563) which lacks these columns
    // Cross-dimensional queries (entity + supplier/commodity) should use baan_coupa_matched instead
    if (entities.commodity) {
      console.log(`[WARN] TemporalVarianceHandler: Commodity filter '${entities.commodity}' ignored - coupaspending lacks commodity column`);
    }
    if (entities.supplier) {
      console.log(`[WARN] TemporalVarianceHandler: Supplier filter '${entities.supplier}' ignored - coupaspending lacks supplier column`);
    }
    
    // Cost center filter
    if (entities.costCenter) {
      params.push(entities.costCenter);
      filters.push(`cost_center = $${params.length}`);
    }
    
    return filters.length > 0 ? ' AND ' + filters.join(' AND ') : '';
  }
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult> {
    const entities = descriptor.entities;
    const query = descriptor.normalizedQuery.toLowerCase();
    
    // Use getYearParams for consistent year filtering
    const yearParams = this.getYearParams(entities);
    // For single-value temporal queries (monthly/quarterly within a year), use first year
    const singleYear = yearParams.years[0];
    
    // CRITICAL: Always use coupaspending for ALL temporal queries
    // This ensures consistent entity/cost_group breakdowns
    const primaryTable = 'coupaspending';
    console.log(`[TEMPORAL_VARIANCE] Forcing coupaspending for temporal query (ignoring plan.primaryTable: ${plan.primaryTable})`);
    
    const coupaSpendCol = getSpendColumn('coupaspending');
    const yearCol = 'fiscal_year_number';
    const monthCol = 'fiscal_year_month';
    const quarterCol = 'fiscal_quarter_number';
    
    let sql: string;
    let params: any[] = [];
    
    if (query.includes('monthly') || query.includes('month') || query.includes('highest spending months')) {
      // Monthly trend - with entity/cost_group breakdown
      // FIXED: Include fiscal_month column for proper temporal detection in response formatter
      params.push(singleYear);
      const additionalFilters = this.buildWhereFilters(entities, params);
      
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          fiscal_year_month as fiscal_month,
          fiscal_year_month as period,
          hfm_entity,
          hfm_cost_group,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE fiscal_year_number = $1${additionalFilters}
        GROUP BY fiscal_year_number, fiscal_year_month, hfm_entity, hfm_cost_group
        ORDER BY fiscal_year_month, total_spend DESC
      `;
      console.log(`[INFO] Monthly breakdown query for FY${singleYear}`);
    } else if (query.includes('quarterly') || query.includes('quarter')) {
      // Quarterly trend - with entity/cost_group breakdown
      // FIXED: Include fiscal_quarter column for proper temporal detection in response formatter
      params.push(singleYear);
      const additionalFilters = this.buildWhereFilters(entities, params);
      
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          ${quarterCol} as fiscal_quarter,
          'Q' || ${quarterCol} as period,
          hfm_entity,
          hfm_cost_group,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE fiscal_year_number = $1${additionalFilters}
        GROUP BY fiscal_year_number, ${quarterCol}, hfm_entity, hfm_cost_group
        ORDER BY ${quarterCol}, total_spend DESC
      `;
      console.log(`[INFO] Quarterly breakdown query for FY${singleYear}`);

    } else if (query.includes('compare') && (query.includes('entities') || query.includes('entity'))) {
      // Entity comparison - show all entities with their spend
      // Use getYearParams years
      params.push(...yearParams.years);
      const yearClause = yearParams.sqlClause('fiscal_year_number', 1);
      const coupaSpendCol = getSpendColumn('coupaspending');
      sql = `
        SELECT 
          fiscal_year_number as fiscal_year,
          hfm_entity,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          ROUND(SUM(${coupaSpendCol}) * 100.0 / (SELECT SUM(${coupaSpendCol}) FROM coupaspending WHERE ${yearClause}), 2) as pct_of_total
        FROM coupaspending
        WHERE ${yearClause} AND hfm_entity IS NOT NULL
        GROUP BY fiscal_year_number, hfm_entity
        ORDER BY total_spend DESC
      `;
      console.log(`[INFO] Entity comparison query - showing all entities with percentages`);
    } else if (query.includes('trend') || query.includes('past 2 years') || query.includes('over the past') || query.includes('over time')) {
      // Multi-year trend - with entity/cost_group breakdown
      params.push(...yearParams.years);
      const yearClause = yearParams.sqlClause(yearCol, 1);
      const additionalFilters = this.buildWhereFilters(entities, params);
      
      sql = `
        SELECT 
          ${yearCol} as period,
          hfm_entity,
          hfm_cost_group,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE ${yearClause}${additionalFilters}
        GROUP BY ${yearCol}, hfm_entity, hfm_cost_group
        ORDER BY ${yearCol}, total_spend DESC
      `;
      console.log(`[INFO] Multi-year trend query with entity/cost_group breakdown`);
    } else if (query.includes('yoy') || query.includes('year over year') || 
               query.includes('compare') || query.includes('vs')) {
      // Year-over-year comparison - detect if this is a TOTAL spend comparison or detailed breakdown
      const years = yearParams.years.length >= 2 ? yearParams.years : [2023, 2024];
      const year1 = years[0];
      const year2 = years[years.length - 1]; // Most recent year
      params.push(year1, year2);
      
      // ENHANCED: Detect quarter-to-quarter comparison (e.g., "Q1 2024 vs Q1 2023")
      // Pattern matches: "Q4 2024 vs Q4 2023", "Q1 vs Q1", "Q2 2023 compared to Q2 2024"
      const quarterMatch = query.match(/q([1-4])\s*(?:20\d{2})?\s*(?:vs|versus|compared?\s*to|against)\s*q([1-4])\s*(?:20\d{2})?/i);
      const hasQuarterComparison = quarterMatch !== null;
      const comparisonQuarter = hasQuarterComparison ? parseInt(quarterMatch[1]) : null;
      
      // Also detect single quarter filter like "Q1 spending comparison" or "Q1 2024"
      const singleQuarterMatch = query.match(/\bq([1-4])\b/i);
      const quarterFilter = comparisonQuarter || (singleQuarterMatch ? parseInt(singleQuarterMatch[1]) : null);
      
      // ENHANCED: Extract years from comparison query if present (e.g., "Q4 2024 vs Q4 2023")
      // Track actual years used in SQL (may differ from initial year1/year2)
      let sqlYear1 = year1;
      let sqlYear2 = year2;
      const yearMatches = query.match(/20(\d{2})/g);
      if (yearMatches && yearMatches.length >= 2) {
        const extractedYears = yearMatches.map(y => parseInt(y)).sort((a, b) => a - b);
        console.log(`[INFO] Extracted comparison years from query: ${extractedYears.join(', ')}`);
        // Override year1/year2 with extracted years if different
        if (extractedYears[0] !== year1 || extractedYears[extractedYears.length - 1] !== year2) {
          params.length = 0; // Clear params
          sqlYear1 = extractedYears[0];
          sqlYear2 = extractedYears[extractedYears.length - 1];
          params.push(sqlYear1, sqlYear2);
          console.log(`[INFO] Updated comparison to: FY${sqlYear1} vs FY${sqlYear2}`);
        }
      }
      
      // Build quarter filter clause if needed
      let quarterClause = '';
      if (quarterFilter) {
        params.push(quarterFilter);
        quarterClause = ` AND ${quarterCol} = $${params.length}`;
        console.log(`[INFO] Quarter comparison detected: Q${quarterFilter} across FY${sqlYear1} vs FY${sqlYear2}`);
      }
      
      // ENHANCED: Check if query asks for "total spend" without dimension breakdown
      const isTotalSpendComparison = /total\s+spend|overall\s+spend|fy\d{4}\s+vs\s+fy\d{4}\s+(?:total\s+)?spend/i.test(query);
      const hasDimensionBreakdown = /by\s+(entity|cost\s*group|account|supplier|commodity)/i.test(query);
      
      if (isTotalSpendComparison && !hasDimensionBreakdown) {
        // SIMPLE YoY TOTALS: Return just the two years with delta and percentage
        // FIXED: Apply dimension filters for entity/cost_group context if specified
        console.log(`[INFO] Simple YoY total spend comparison: FY${sqlYear1} vs FY${sqlYear2}${quarterFilter ? ' Q' + quarterFilter : ''}`);
        
        const additionalFilters = this.buildWhereFilters(entities, params);
        
        sql = `
          WITH yearly_totals AS (
            SELECT 
              ${yearCol} as fiscal_year,
              ${quarterFilter ? `${quarterCol} as fiscal_quarter,` : ''}
              SUM(${coupaSpendCol}) as total_spend,
              COUNT(*) as transaction_count,
              COUNT(DISTINCT hfm_entity) as entity_count,
              COUNT(DISTINCT hfm_cost_group) as cost_group_count
            FROM coupaspending
            WHERE ${yearCol} IN ($1, $2)${quarterClause}${additionalFilters}
            GROUP BY ${yearCol}${quarterFilter ? `, ${quarterCol}` : ''}
          )
          SELECT 
            y1.fiscal_year as year1,
            ${quarterFilter ? `y1.fiscal_quarter as quarter,` : ''}
            y1.total_spend as year1_total,
            y1.transaction_count as year1_transactions,
            y1.entity_count as year1_entities,
            y2.fiscal_year as year2,
            y2.total_spend as year2_total,
            y2.transaction_count as year2_transactions,
            y2.entity_count as year2_entities,
            y2.total_spend - y1.total_spend as yoy_delta,
            ROUND(((y2.total_spend - y1.total_spend) / NULLIF(y1.total_spend, 0) * 100)::numeric, 2) as yoy_percent_change,
            CASE 
              WHEN y2.total_spend > y1.total_spend THEN 'increase'
              WHEN y2.total_spend < y1.total_spend THEN 'decrease'
              ELSE 'no change'
            END as trend
          FROM yearly_totals y1
          CROSS JOIN yearly_totals y2
          WHERE y1.fiscal_year = $1 AND y2.fiscal_year = $2
        `;
      } else {
        // DETAILED YoY: With entity/cost_group breakdown (including quarter filter if applicable)
        const additionalFilters = this.buildWhereFilters(entities, params);
        const whereClause = `${yearCol} IN ($1, $2)${quarterClause}${additionalFilters}`;
        
        sql = `
          WITH yearly AS (
            SELECT 
              ${yearCol} as fiscal_year,
              hfm_entity,
              hfm_cost_group,
              SUM(${coupaSpendCol}) as total_spend,
              COUNT(*) as transaction_count
            FROM coupaspending
            WHERE ${whereClause}
            GROUP BY ${yearCol}, hfm_entity, hfm_cost_group
          )
          SELECT 
            y2.fiscal_year as current_year,
            y2.hfm_entity,
            y2.hfm_cost_group,
            y2.total_spend as current_spend,
            y1.total_spend as prior_spend,
            y2.total_spend - COALESCE(y1.total_spend, 0) as variance,
            ROUND(((y2.total_spend - COALESCE(y1.total_spend, 0)) / NULLIF(y1.total_spend, 0) * 100)::numeric, 2) as variance_pct
          FROM yearly y2
          LEFT JOIN yearly y1 ON y1.fiscal_year = $1 AND y1.hfm_entity = y2.hfm_entity AND y1.hfm_cost_group = y2.hfm_cost_group
          WHERE y2.fiscal_year = $2
          ORDER BY ABS(y2.total_spend - COALESCE(y1.total_spend, 0)) DESC
        `;
      }
    } else {
      // Default: yearly trend with entity/cost_group breakdown
      // FIXED: Apply year filter to prevent returning 19+ fiscal years
      params.push(...yearParams.years);
      const yearClause = yearParams.sqlClause(yearCol, 1);
      const additionalFilters = this.buildWhereFilters(entities, params);
      
      sql = `
        SELECT 
          ${yearCol} as period,
          hfm_entity,
          hfm_cost_group,
          SUM(${coupaSpendCol}) as total_spend,
          COUNT(*) as transaction_count,
          COUNT(DISTINCT account) as account_count
        FROM coupaspending
        WHERE ${yearClause}${additionalFilters}
        GROUP BY ${yearCol}, hfm_entity, hfm_cost_group
        ORDER BY ${yearCol}, total_spend DESC
      `;
      console.log(`[INFO] Default yearly trend query - using years: ${yearParams.years.join(', ')}`);
    }
    
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    
    return {
      data: rows,
      sql,
      params,
      executionTimeMs
    };
  }
}

class InsightCatalogHandler extends StrategyHandler {
  readonly strategy: Strategy = 'INSIGHT_CATALOG';
  
  /**
   * Extract insight ID from query text
   * Handles patterns: "Insight #1", "Insight 1", "insight number 1", etc.
   * FIXED: Only match patterns with 'insight' keyword to prevent false positives
   */
  private extractInsightId(query: string): number | null {
    const patterns = [
      /insight\s*#(\d+)/i,           // "Insight #1"
      /insight\s+(\d+)/i,            // "Insight 1"
      /insight\s+number\s+(\d+)/i,   // "insight number 1"
    ];
    
    for (const pattern of patterns) {
      const match = query.match(pattern);
      if (match && match[1]) {
        const id = parseInt(match[1], 10);
        if (!isNaN(id) && id > 0) {
          return id;
        }
      }
    }
    
    return null;
  }
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult> {
    const query = descriptor.normalizedQuery.toLowerCase();
    const limit = descriptor.entities.limit || 10;
    
    // FIXED: Extract specific insight ID if mentioned
    const insightId = this.extractInsightId(query);
    
    let sql: string;
    let params: any[] = [];
    
    if (insightId) {
      // FIXED: Query specific insight by ID (prevents timeout on large result sets)
      sql = `
        SELECT 
          id,
          title,
          description,
          savings_amount,
          savings_percentage,
          status,
          category,
          confidence,
          impact,
          created_at,
          hfm_entities,
          hfm_cost_groups,
          suppliers,
          commodities,
          annualized_baseline,
          time_period_years
        FROM ai_insights
        WHERE id = $1
      `;
      params = [insightId];
      console.log(`[InsightCatalogHandler] Querying specific insight ID: ${insightId}`);
    } else if (query.includes('saving') || query.includes('opportunities') || query.includes('cost reduction')) {
      // Savings opportunities - use correct column names from ai_insights table
      sql = `
        SELECT 
          id,
          title,
          description,
          savings_amount,
          savings_percentage,
          status,
          category,
          confidence,
          impact,
          created_at
        FROM ai_insights
        WHERE status IS NOT NULL
        ORDER BY savings_amount DESC NULLS LAST
        LIMIT $1
      `;
      params = [limit];
    } else {
      // All insights
      sql = `
        SELECT 
          id,
          title,
          description,
          savings_amount,
          savings_percentage,
          status,
          category,
          confidence,
          impact,
          created_at
        FROM ai_insights
        ORDER BY savings_amount DESC NULLS LAST
        LIMIT $1
      `;
      params = [limit];
    }
    
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    
    return {
      data: rows,
      sql,
      params,
      executionTimeMs
    };
  }
}

/**
 * ORDER_LIST Handler - For coupa_directspend purchase order queries
 * Lists individual order records rather than aggregating spend
 */
class OrderListHandler extends StrategyHandler {
  readonly strategy: Strategy = 'ORDER_LIST';
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<HandlerResult> {
    // Use any for entities since order entities are different from spend entities
    const entities: Record<string, any> = descriptor.entities || {};
    const limit = entities.limit || 25;
    const params: any[] = [];
    const whereClauses: string[] = [];
    
    // Supplier filter
    if (entities.supplier) {
      params.push(`%${entities.supplier}%`);
      whereClauses.push(`supplier ILIKE $${params.length}`);
    }
    
    // Requester filter
    if (entities.requestedBy || entities.requester) {
      const requester = entities.requestedBy || entities.requester;
      params.push(`%${requester}%`);
      whereClauses.push(`requested_by ILIKE $${params.length}`);
    }
    
    // PO number filter
    if (entities.poNumber || entities.po_number) {
      const poNum = entities.poNumber || entities.po_number;
      params.push(`%${poNum}%`);
      whereClauses.push(`po_number ILIKE $${params.length}`);
    }
    
    // Item filter
    if (entities.item) {
      params.push(`%${entities.item}%`);
      whereClauses.push(`item ILIKE $${params.length}`);
    }
    
    // Order status filter
    if (entities.orderStatus || entities.status) {
      const status = entities.orderStatus || entities.status;
      params.push(status);
      whereClauses.push(`order_status = $${params.length}`);
    }
    
    const whereClause = whereClauses.length > 0 
      ? `WHERE ${whereClauses.join(' AND ')}`
      : '';
    
    params.push(limit);
    
    const sql = `
      SELECT 
        id,
        po_number,
        order_date,
        requested_by,
        supplier,
        item,
        qty,
        price,
        line_total,
        order_status,
        order_transmission_status,
        uom
      FROM coupa_directspend
      ${whereClause}
      ORDER BY order_date DESC, po_number
      LIMIT $${params.length}
    `;
    
    console.log(`[ORDER_LIST] Executing query for direct spend orders`);
    console.log(`[ORDER_LIST] SQL: ${sql.replace(/\s+/g, ' ').trim()}`);
    console.log(`[ORDER_LIST] Params: ${JSON.stringify(params)}`);
    
    const { rows, executionTimeMs } = await this.executeSQL(sql, params);
    
    console.log(`[ORDER_LIST] Found ${rows.length} order records`);
    
    return {
      data: rows,
      sql,
      params,
      executionTimeMs,
      metadata: {
        suggestion: rows.length === 0 
          ? 'No orders found matching your criteria. Try adjusting filters or searching by supplier/requester name.'
          : undefined
      }
    };
  }
}

export class RetrievalService {
  private handlers: Map<Strategy, StrategyHandler>;
  
  constructor() {
    this.handlers = new Map([
      ['PATTERN_SQL', new PatternSQLHandler()],
      ['SPEND_AGGREGATION', new SpendAggregationHandler()],
      ['TEMPORAL_VARIANCE', new TemporalVarianceHandler()],
      ['INSIGHT_CATALOG', new InsightCatalogHandler()],
      ['ORDER_LIST', new OrderListHandler()],
    ]);
  }
  
  async execute(plan: ExecutionPlan, descriptor: QueryDescriptor): Promise<QueryResult> {
    const startTime = Date.now();
    
    const handler = this.handlers.get(plan.strategy);
    if (!handler) {
      throw new Error(`No handler found for strategy: ${plan.strategy}`);
    }
    
    console.log(`[RetrievalService] Executing ${plan.strategy} strategy`);
    
    const result = await handler.execute(plan, descriptor);
    
    // Format the response using ResponseFormatter
    const formatted = responseFormatter.format(result.data, {
      query: descriptor.originalQuery,
      intent: plan.patternId,
      entities: descriptor.entities as any,
      tables: plan.candidateTables,
      conversationContext: descriptor.conversationContext
    });
    
    const totalTime = Date.now() - startTime;
    
    // Format SQL with params for SQL Evidence (Pro mode)
    const formattedSql = this.formatSqlWithParams(result.sql, result.params);
    
    return {
      data: result.data,
      metadata: {
        rowCount: result.data.length,
        executionTimeMs: result.executionTimeMs,
        strategy: plan.strategy,
        patternId: plan.patternId,
        tablesTouched: plan.candidateTables
      },
      formattedResponse: formatted.answer,
      responseType: formatted.responseType as ResponseType,
      hierarchyContext: formatted.hierarchyContext as any,
      temporalBreakdown: formatted.temporalBreakdown as any,
      sqlEvidence: {
        sql: result.sql,
        params: result.params,
        formattedSql,
        executionTimeMs: result.executionTimeMs,
        rowsReturned: result.data.length,
        tablesTouched: plan.candidateTables
      },
      rawTransactions: result.rawTransactions,
      rawTransactionsSql: result.rawTransactionsSql,
      confidence: plan.confidence,
      reasoning: `${plan.reasoning} | Execution: ${result.executionTimeMs}ms, Total: ${totalTime}ms`
    };
  }
  
  private formatSqlWithParams(sql: string, params: any[]): string {
    let formattedSql = sql.trim();
    
    params.forEach((param, index) => {
      const placeholder = `$${index + 1}`;
      let replacement: string;
      
      if (Array.isArray(param)) {
        replacement = `ARRAY[${param.map(p => typeof p === 'string' ? `'${p}'` : p).join(', ')}]`;
      } else if (typeof param === 'string') {
        replacement = `'${param}'`;
      } else if (param === null || param === undefined) {
        replacement = 'NULL';
      } else {
        replacement = String(param);
      }
      
      formattedSql = formattedSql.replace(new RegExp(`\\$${index + 1}(?!\\d)`, 'g'), replacement);
    });
    
    return formattedSql;
  }
  
  determineStrategy(query: string, domain: string): Strategy {
    const normalizedQuery = query.toLowerCase();
    
    // Check for insights first (highest priority)
    if (normalizedQuery.includes('saving') || normalizedQuery.includes('insight') ||
        normalizedQuery.includes('opportunities') || normalizedQuery.includes('recommendation')) {
      return 'INSIGHT_CATALOG';
    }
    
    // Check for temporal queries
    if (normalizedQuery.includes('monthly') || normalizedQuery.includes('quarterly') ||
        normalizedQuery.includes('trend') || normalizedQuery.includes('yoy') ||
        normalizedQuery.includes('over time') || normalizedQuery.includes('compare') ||
        domain === 'temporal' || domain === 'variance') {
      return 'TEMPORAL_VARIANCE';
    }
    
    // Check for pattern match
    const pattern = findQueryPattern(normalizedQuery);
    if (pattern) {
      return 'PATTERN_SQL';
    }
    
    // Default to spend aggregation
    return 'SPEND_AGGREGATION';
  }
}

export const retrievalService = new RetrievalService();
