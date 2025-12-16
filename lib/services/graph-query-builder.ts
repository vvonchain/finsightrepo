/**
 * Graph Query Builder Service
 * 
 * Combines EntityResolutionService with GraphTableRouter to generate
 * optimal SQL queries with resolved entities and optimal JOIN paths.
 * 
 * Features:
 * - Entity resolution across all 7 dimensions
 * - Graph-based JOIN path optimization
 * - Dynamic WHERE clause generation
 * - SQL evidence capture for Pro mode
 */

import { 
  entityResolutionService, 
  ResolvedEntity, 
  DimensionType,
  ResolutionConfig 
} from './entity-resolution-service';
// TODO: Consolidation - graph-table-router service removed
import Database from '@/lib/database';

export interface QueryEntities {
  suppliers?: string[];
  commodities?: string[];
  costCenters?: string[];
  hfmEntities?: string[];
  hfmCostGroups?: string[];
  fimAccounts?: string[];
  accounts?: string[];
  fiscalYears?: number[];
  fiscalQuarters?: string[];
}

export interface ResolvedQueryEntities {
  suppliers: ResolvedEntity[];
  commodities: ResolvedEntity[];
  costCenters: ResolvedEntity[];
  hfmEntities: ResolvedEntity[];
  hfmCostGroups: ResolvedEntity[];
  fimAccounts: ResolvedEntity[];
  accounts: ResolvedEntity[];
  fiscalYears: number[];
  fiscalQuarters: string[];
  resolutionStats: {
    totalRequested: number;
    exactMatches: number;
    fuzzyMatches: number;
    semanticMatches: number;
    noMatches: number;
  };
}

export interface GeneratedQuery {
  sql: string;
  params: any[];
  resolvedEntities: ResolvedQueryEntities;
  joinPath: string[];
  totalJoinCost: number;
  whereConditions: string[];
  executionTimeMs?: number;
}

export interface QueryTemplate {
  selectColumns: string[];
  fromTable: string;
  groupBy?: string[];
  orderBy?: string;
  limit?: number;
  aggregationType?: 'sum' | 'count' | 'avg' | 'max' | 'min';
}

const DIMENSION_TO_COLUMN: Record<DimensionType, string> = {
  supplier: 'supplier',
  commodity: 'commodity',
  cost_center: 'cost_center',
  hfm_entity: 'hfm_entity',
  hfm_cost_group: 'hfm_cost_group',
  fim_account: 'fim_account',
  account: 'account'
};

export class GraphQueryBuilder {
  private resolutionConfig: ResolutionConfig = {
    fuzzyThreshold: 0.3,
    semanticThreshold: 0.7,
    maxAlternatives: 3,
    enableSemanticSearch: true
  };

  async resolveAllEntities(
    entities: QueryEntities,
    config?: ResolutionConfig
  ): Promise<ResolvedQueryEntities> {
    const mergedConfig = { ...this.resolutionConfig, ...config };
    
    const resolutionTasks: Promise<ResolvedEntity[]>[] = [];
    
    resolutionTasks.push(
      entities.suppliers?.length 
        ? entityResolutionService.resolveMultiple(entities.suppliers, 'supplier', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.commodities?.length
        ? entityResolutionService.resolveMultiple(entities.commodities, 'commodity', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.costCenters?.length
        ? entityResolutionService.resolveMultiple(entities.costCenters, 'cost_center', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.hfmEntities?.length
        ? entityResolutionService.resolveMultiple(entities.hfmEntities, 'hfm_entity', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.hfmCostGroups?.length
        ? entityResolutionService.resolveMultiple(entities.hfmCostGroups, 'hfm_cost_group', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.fimAccounts?.length
        ? entityResolutionService.resolveMultiple(entities.fimAccounts, 'fim_account', mergedConfig)
        : Promise.resolve([])
    );
    
    resolutionTasks.push(
      entities.accounts?.length
        ? entityResolutionService.resolveMultiple(entities.accounts, 'account', mergedConfig)
        : Promise.resolve([])
    );
    
    const [
      suppliers,
      commodities,
      costCenters,
      hfmEntities,
      hfmCostGroups,
      fimAccounts,
      accounts
    ] = await Promise.all(resolutionTasks);
    
    const allResolved = [...suppliers, ...commodities, ...costCenters, 
                         ...hfmEntities, ...hfmCostGroups, ...fimAccounts, ...accounts];
    
    const stats = {
      totalRequested: allResolved.length,
      exactMatches: allResolved.filter(r => r.matchType === 'exact').length,
      fuzzyMatches: allResolved.filter(r => r.matchType === 'fuzzy').length,
      semanticMatches: allResolved.filter(r => r.matchType === 'semantic').length,
      noMatches: allResolved.filter(r => r.matchType === 'none').length
    };
    
    console.log(`[GraphQueryBuilder] Entity resolution: ${stats.exactMatches} exact, ${stats.fuzzyMatches} fuzzy, ${stats.semanticMatches} semantic, ${stats.noMatches} unresolved`);
    
    return {
      suppliers,
      commodities,
      costCenters,
      hfmEntities,
      hfmCostGroups,
      fimAccounts,
      accounts,
      fiscalYears: entities.fiscalYears || [],
      fiscalQuarters: entities.fiscalQuarters || [],
      resolutionStats: stats
    };
  }

  buildWhereClause(
    resolved: ResolvedQueryEntities,
    tableAlias: string = 'f'
  ): { conditions: string[]; params: any[] } {
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    const addCondition = (
      column: string,
      entities: ResolvedEntity[],
      useILike: boolean = false
    ) => {
      const validEntities = entities.filter(e => e.matchType !== 'none' || e.confidence > 50);
      
      if (validEntities.length === 0) return;
      
      if (validEntities.length === 1) {
        const entity = validEntities[0];
        if (useILike && entity.matchType !== 'exact') {
          conditions.push(`${tableAlias}.${column} ILIKE $${paramIndex}`);
          params.push(`%${entity.canonicalValue}%`);
        } else {
          conditions.push(`${tableAlias}.${column} = $${paramIndex}`);
          params.push(entity.canonicalValue);
        }
        paramIndex++;
      } else {
        const values = validEntities.map(e => e.canonicalValue);
        conditions.push(`${tableAlias}.${column} = ANY($${paramIndex})`);
        params.push(values);
        paramIndex++;
      }
    };

    addCondition('supplier', resolved.suppliers);
    addCondition('commodity', resolved.commodities);
    addCondition('cost_center', resolved.costCenters, true);
    addCondition('hfm_entity', resolved.hfmEntities, true);
    addCondition('hfm_cost_group', resolved.hfmCostGroups);
    addCondition('fim_account', resolved.fimAccounts, true);
    addCondition('account', resolved.accounts, true);

    if (resolved.fiscalYears.length > 0) {
      if (resolved.fiscalYears.length === 1) {
        conditions.push(`${tableAlias}.fiscal_year = $${paramIndex}`);
        params.push(resolved.fiscalYears[0]);
      } else {
        conditions.push(`${tableAlias}.fiscal_year = ANY($${paramIndex})`);
        params.push(resolved.fiscalYears);
      }
      paramIndex++;
    }

    if (resolved.fiscalQuarters.length > 0) {
      if (resolved.fiscalQuarters.length === 1) {
        conditions.push(`${tableAlias}.fiscal_quarter = $${paramIndex}`);
        params.push(resolved.fiscalQuarters[0]);
      } else {
        conditions.push(`${tableAlias}.fiscal_quarter = ANY($${paramIndex})`);
        params.push(resolved.fiscalQuarters);
      }
      paramIndex++;
    }

    return { conditions, params };
  }

  async buildSpendAggregationQuery(
    entities: QueryEntities,
    groupByDimensions: DimensionType[],
    options: {
      orderBySpend?: 'asc' | 'desc';
      limit?: number;
      includeYoY?: boolean;
    } = {}
  ): Promise<GeneratedQuery> {
    const startTime = Date.now();
    
    const resolved = await this.resolveAllEntities(entities);
    const { conditions, params } = this.buildWhereClause(resolved);
    
    const groupByCols = groupByDimensions.map(d => DIMENSION_TO_COLUMN[d]);
    const selectCols = [
      ...groupByCols,
      'SUM(amount_yearly) as total_spend',
      'COUNT(*) as transaction_count',
      'COUNT(DISTINCT supplier) as supplier_count'
    ];
    
    if (options.includeYoY) {
      selectCols.push('fiscal_year');
      groupByCols.push('fiscal_year');
    }
    
    let sql = `
      SELECT ${selectCols.join(', ')}
      FROM fact_p2p_unified f
      ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
      GROUP BY ${groupByCols.join(', ')}
    `;
    
    if (options.orderBySpend) {
      sql += ` ORDER BY total_spend ${options.orderBySpend.toUpperCase()}`;
    }
    
    if (options.limit) {
      sql += ` LIMIT ${options.limit}`;
    }
    
    const executionTimeMs = Date.now() - startTime;
    
    return {
      sql: sql.trim(),
      params,
      resolvedEntities: resolved,
      joinPath: ['fact_p2p_unified'],
      totalJoinCost: 0,
      whereConditions: conditions,
      executionTimeMs
    };
  }

  async buildSupplierRankingQuery(
    entities: QueryEntities,
    options: {
      limit?: number;
      fiscalYear?: number;
      costGroup?: string;
    } = {}
  ): Promise<GeneratedQuery> {
    const startTime = Date.now();
    
    const mergedEntities = {
      ...entities,
      fiscalYears: options.fiscalYear ? [options.fiscalYear] : entities.fiscalYears,
      hfmCostGroups: options.costGroup ? [options.costGroup] : entities.hfmCostGroups
    };
    
    const resolved = await this.resolveAllEntities(mergedEntities);
    const { conditions, params } = this.buildWhereClause(resolved);
    
    const sql = `
      SELECT 
        supplier,
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        COUNT(DISTINCT commodity) as commodity_count,
        COUNT(DISTINCT hfm_cost_group) as cost_group_count,
        STRING_AGG(DISTINCT hfm_cost_group, ', ') as cost_groups,
        ROUND(SUM(amount_yearly) * 100.0 / SUM(SUM(amount_yearly)) OVER(), 2) as spend_share_pct
      FROM fact_p2p_unified f
      ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
      GROUP BY supplier
      ORDER BY total_spend DESC
      LIMIT ${options.limit || 20}
    `;
    
    const executionTimeMs = Date.now() - startTime;
    
    return {
      sql: sql.trim(),
      params,
      resolvedEntities: resolved,
      joinPath: ['fact_p2p_unified'],
      totalJoinCost: 0,
      whereConditions: conditions,
      executionTimeMs
    };
  }

  async buildTemporalVarianceQuery(
    entities: QueryEntities,
    options: {
      compareYears?: [number, number];
      groupBy?: DimensionType;
    } = {}
  ): Promise<GeneratedQuery> {
    const startTime = Date.now();
    
    const resolved = await this.resolveAllEntities(entities);
    const { conditions, params } = this.buildWhereClause(resolved);
    
    const years = options.compareYears || [2023, 2024];
    const groupByCol = options.groupBy ? DIMENSION_TO_COLUMN[options.groupBy] : 'hfm_cost_group';
    
    params.push(years);
    const yearsParamIndex = params.length;
    
    const sql = `
      WITH yearly_spend AS (
        SELECT 
          ${groupByCol},
          fiscal_year,
          SUM(amount_yearly) as spend
        FROM fact_p2p_unified f
        WHERE fiscal_year = ANY($${yearsParamIndex})
        ${conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : ''}
        GROUP BY ${groupByCol}, fiscal_year
      )
      SELECT 
        ${groupByCol},
        MAX(CASE WHEN fiscal_year = ${years[0]} THEN spend ELSE 0 END) as spend_${years[0]},
        MAX(CASE WHEN fiscal_year = ${years[1]} THEN spend ELSE 0 END) as spend_${years[1]},
        MAX(CASE WHEN fiscal_year = ${years[1]} THEN spend ELSE 0 END) - 
          MAX(CASE WHEN fiscal_year = ${years[0]} THEN spend ELSE 0 END) as variance,
        ROUND(
          (MAX(CASE WHEN fiscal_year = ${years[1]} THEN spend ELSE 0 END) - 
           MAX(CASE WHEN fiscal_year = ${years[0]} THEN spend ELSE 0 END)) * 100.0 /
          NULLIF(MAX(CASE WHEN fiscal_year = ${years[0]} THEN spend ELSE 0 END), 0),
          2
        ) as variance_pct
      FROM yearly_spend
      GROUP BY ${groupByCol}
      ORDER BY ABS(variance) DESC
    `;
    
    const executionTimeMs = Date.now() - startTime;
    
    return {
      sql: sql.trim(),
      params,
      resolvedEntities: resolved,
      joinPath: ['fact_p2p_unified'],
      totalJoinCost: 0,
      whereConditions: conditions,
      executionTimeMs
    };
  }

  async buildHierarchyDrilldownQuery(
    startDimension: DimensionType,
    startValue: string,
    drilldownDimension: DimensionType,
    options: {
      fiscalYears?: number[];
      limit?: number;
    } = {}
  ): Promise<GeneratedQuery> {
    const startTime = Date.now();
    
    const startResolved = await entityResolutionService.resolve(startValue, startDimension);
    
    const entities: QueryEntities = {};
    if (startResolved.matchType !== 'none') {
      switch (startDimension) {
        case 'hfm_cost_group':
          entities.hfmCostGroups = [startResolved.canonicalValue];
          break;
        case 'hfm_entity':
          entities.hfmEntities = [startResolved.canonicalValue];
          break;
        case 'supplier':
          entities.suppliers = [startResolved.canonicalValue];
          break;
        case 'commodity':
          entities.commodities = [startResolved.canonicalValue];
          break;
        case 'fim_account':
          entities.fimAccounts = [startResolved.canonicalValue];
          break;
        default:
          break;
      }
    }
    
    if (options.fiscalYears) {
      entities.fiscalYears = options.fiscalYears;
    }
    
    const resolved = await this.resolveAllEntities(entities);
    const { conditions, params } = this.buildWhereClause(resolved);
    
    const drilldownCol = DIMENSION_TO_COLUMN[drilldownDimension];
    
    const sql = `
      SELECT 
        ${drilldownCol},
        SUM(amount_yearly) as total_spend,
        COUNT(*) as transaction_count,
        COUNT(DISTINCT supplier) as supplier_count,
        ROUND(SUM(amount_yearly) * 100.0 / SUM(SUM(amount_yearly)) OVER(), 2) as spend_share_pct
      FROM fact_p2p_unified f
      ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
      GROUP BY ${drilldownCol}
      ORDER BY total_spend DESC
      LIMIT ${options.limit || 20}
    `;
    
    const executionTimeMs = Date.now() - startTime;
    
    return {
      sql: sql.trim(),
      params,
      resolvedEntities: resolved,
      joinPath: ['fact_p2p_unified'],
      totalJoinCost: 0,
      whereConditions: conditions,
      executionTimeMs
    };
  }

  async executeQuery(generatedQuery: GeneratedQuery): Promise<{
    rows: any[];
    rowCount: number;
    executionTimeMs: number;
    sqlEvidence: string;
  }> {
    const startTime = Date.now();
    
    const client = await Database.getClient();
    try {
      const result = await client.query(generatedQuery.sql, generatedQuery.params);
      
      const executionTimeMs = Date.now() - startTime;
      
      const sqlWithParams = this.formatSqlWithParams(generatedQuery.sql, generatedQuery.params);
      
      return {
        rows: result.rows,
        rowCount: result.rowCount || 0,
        executionTimeMs,
        sqlEvidence: sqlWithParams
      };
    } finally {
      client.release();
    }
  }

  private formatSqlWithParams(sql: string, params: any[]): string {
    let formattedSql = sql;
    
    params.forEach((param, index) => {
      const placeholder = `$${index + 1}`;
      let replacement: string;
      
      if (Array.isArray(param)) {
        replacement = `ARRAY[${param.map(p => typeof p === 'string' ? `'${p}'` : p).join(', ')}]`;
      } else if (typeof param === 'string') {
        replacement = `'${param}'`;
      } else {
        replacement = String(param);
      }
      
      formattedSql = formattedSql.replace(placeholder, replacement);
    });
    
    return formattedSql;
  }

  setResolutionConfig(config: Partial<ResolutionConfig>): void {
    this.resolutionConfig = { ...this.resolutionConfig, ...config };
  }
}

export const graphQueryBuilder = new GraphQueryBuilder();
