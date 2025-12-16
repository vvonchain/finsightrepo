/**
 * SQL Plan Inspector
 * 
 * Validates SQL execution plans before execution to catch:
 * - Parameter index misalignment (gaps, duplicates, wrong order)
 * - Missing required columns for aggregation queries
 * - Table/column compatibility issues
 * - Comparison queries without proper metrics
 * 
 * Acts as a guardrail to prevent runtime SQL errors and improve query quality.
 */

export interface SQLPlan {
  sql: string;
  params: any[];
  table: string;
  queryType: 'aggregation' | 'comparison' | 'temporal' | 'ranking' | 'simple';
  expectedColumns?: string[];
  comparisonDimensions?: string[];
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
  fixedPlan?: SQLPlan;
}

export class SQLPlanInspector {
  static validate(plan: SQLPlan): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestions: string[] = [];

    this.validateParameterAlignment(plan.sql, plan.params, errors, warnings);
    this.validateTableColumns(plan.sql, plan.table, errors, warnings);
    this.validateAggregationConsistency(plan.sql, plan.queryType, errors, suggestions);
    this.validateComparisonMetrics(plan.sql, plan.queryType, plan.comparisonDimensions, warnings, suggestions);

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      suggestions
    };
  }

  private static validateParameterAlignment(
    sql: string, 
    params: any[], 
    errors: string[], 
    warnings: string[]
  ): void {
    const placeholders = sql.match(/\$(\d+)/g) || [];
    const usedIndices = new Set<number>();
    let maxIndex = 0;

    for (const placeholder of placeholders) {
      const index = parseInt(placeholder.substring(1));
      usedIndices.add(index);
      maxIndex = Math.max(maxIndex, index);
    }

    if (maxIndex !== params.length) {
      errors.push(
        `Parameter count mismatch: SQL uses up to $${maxIndex} but ${params.length} params provided`
      );
    }

    for (let i = 1; i <= maxIndex; i++) {
      if (!usedIndices.has(i)) {
        warnings.push(`Parameter gap: $${i} is not used in SQL but exists in sequence`);
      }
    }

    for (const index of usedIndices) {
      if (index > params.length) {
        errors.push(`Parameter $${index} referenced but only ${params.length} params provided`);
      }
    }

    for (let i = 0; i < params.length; i++) {
      if (params[i] === undefined) {
        errors.push(`Parameter at index ${i} is undefined`);
      }
    }
  }

  private static validateTableColumns(
    sql: string, 
    table: string, 
    errors: string[], 
    warnings: string[]
  ): void {
    const baanspendingColumns = [
      'id', 'year', 'month', 'quarter', 'supplier', 'commodity', 
      'reporting_total', 'location', 'chart_of_accounts', 'description',
      'invoice_number', 'invoice_created_date', 'accounting_currency', 'po_ship_to_city'
    ];

    const coupaspendingColumns = [
      'id', 'fiscal_year_number', 'fiscal_year_month', 'fiscal_quarter_number',
      'fiscal_day', 'hfm_entity', 'hfm_cost_group', 'fim_account', 'account',
      'cost_center', 'amount', 'reference', 'transaction_type_code'
    ];

    const matchedColumns = [
      'baan_supplier', 'baan_commodity', 'baan_year', 'baan_quarter', 
      'baan_reporting_total', 'coupa_hfm_entity', 'coupa_hfm_cost_group',
      'coupa_cost_center', 'coupa_amount', 'coupa_fiscal_year', 'is_matched'
    ];

    let expectedColumns: string[];
    switch (table) {
      case 'baanspending':
        expectedColumns = baanspendingColumns;
        if (sql.includes('hfm_entity') && !sql.includes('baan_coupa_matched')) {
          errors.push('baanspending does not have hfm_entity column - use coupaspending or baan_coupa_matched');
        }
        if (sql.includes('hfm_cost_group') && !sql.includes('baan_coupa_matched')) {
          errors.push('baanspending does not have hfm_cost_group column - use coupaspending or baan_coupa_matched');
        }
        break;
      case 'coupaspending':
        expectedColumns = coupaspendingColumns;
        if (sql.includes('supplier') && !sql.includes('baan_coupa_matched')) {
          errors.push('coupaspending does not have supplier column - use baanspending or baan_coupa_matched');
        }
        if (sql.includes('commodity') && !sql.includes('baan_coupa_matched')) {
          errors.push('coupaspending does not have commodity column - use baanspending or baan_coupa_matched');
        }
        break;
      case 'baan_coupa_matched':
        expectedColumns = matchedColumns;
        break;
      default:
        return;
    }
  }

  private static validateAggregationConsistency(
    sql: string,
    queryType: string,
    errors: string[],
    suggestions: string[]
  ): void {
    const hasGroupBy = /GROUP\s+BY/i.test(sql);
    const hasAggregates = /SUM\s*\(|COUNT\s*\(|AVG\s*\(|MAX\s*\(|MIN\s*\(/i.test(sql);

    if (hasAggregates && !hasGroupBy) {
      const normalizedSql = sql.replace(/\s+/g, ' ');
      const selectMatch = normalizedSql.match(/SELECT\s+(.*?)\s+FROM/i);
      if (selectMatch) {
        const selectClause = selectMatch[1];
        const nonAggFields = selectClause
          .split(',')
          .filter(field => !/SUM|COUNT|AVG|MAX|MIN|\*/i.test(field))
          .map(f => f.trim())
          .filter(f => f.length > 0 && !f.includes('('));

        if (nonAggFields.length > 0) {
          errors.push(
            `SELECT has non-aggregated fields without GROUP BY: ${nonAggFields.join(', ')}`
          );
        }
      }
    }

    if (queryType === 'ranking' && hasGroupBy) {
      const normalizedSql = sql.replace(/\s+/g, ' ');
      const groupByMatch = normalizedSql.match(/GROUP\s+BY\s+(.+?)(?:HAVING|ORDER|LIMIT|$)/i);
      if (groupByMatch) {
        const groupByFields = groupByMatch[1].toLowerCase();
        if (groupByFields.includes('entity') && groupByFields.includes('supplier')) {
          suggestions.push(
            'Ranking query groups by both entity and supplier - consider grouping by supplier only for true ranking'
          );
        }
      }
    }
  }

  private static validateComparisonMetrics(
    sql: string,
    queryType: string,
    comparisonDimensions: string[] | undefined,
    warnings: string[],
    suggestions: string[]
  ): void {
    if (queryType !== 'comparison') return;

    const hasDeltaCalc = /\-\s*(?:SUM|total|amount)/i.test(sql) || 
                          /(?:SUM|total|amount)\s*\-/i.test(sql);
    const hasPercentCalc = /\/\s*(?:SUM|total|amount)/i.test(sql) ||
                            /\* 100/i.test(sql) ||
                            /ROUND\s*\(/i.test(sql);

    if (!hasDeltaCalc) {
      suggestions.push('Comparison query missing delta calculation (year1 - year2)');
    }

    if (!hasPercentCalc) {
      suggestions.push('Comparison query missing percentage change calculation');
    }

    if (comparisonDimensions && comparisonDimensions.length >= 2) {
      const hasOrderByDelta = /ORDER\s+BY.*(?:delta|change|diff|variance)/i.test(sql);
      if (!hasOrderByDelta) {
        warnings.push('Comparison query should ORDER BY delta/variance for meaningful ranking');
      }
    }
  }

  static fixParameterAlignment(plan: SQLPlan): SQLPlan {
    const placeholders = plan.sql.match(/\$(\d+)/g) || [];
    const usedIndices = new Set<number>();

    for (const placeholder of placeholders) {
      usedIndices.add(parseInt(placeholder.substring(1)));
    }

    const sortedIndices = Array.from(usedIndices).sort((a, b) => a - b);
    
    if (sortedIndices.length === 0) {
      return plan;
    }

    const reindexMap = new Map<number, number>();
    sortedIndices.forEach((oldIndex, i) => {
      reindexMap.set(oldIndex, i + 1);
    });

    let fixedSql = plan.sql;
    const sortedEntries = Array.from(reindexMap.entries()).sort((a, b) => b[0] - a[0]);
    for (const [oldIndex, newIndex] of sortedEntries) {
      const regex = new RegExp(`\\$${oldIndex}(?![0-9])`, 'g');
      fixedSql = fixedSql.replace(regex, `$TEMP_${newIndex}`);
    }
    fixedSql = fixedSql.replace(/\$TEMP_/g, '$');

    const newParams: any[] = [];
    for (const oldIndex of sortedIndices) {
      if (oldIndex <= plan.params.length) {
        newParams.push(plan.params[oldIndex - 1]);
      }
    }

    return {
      ...plan,
      sql: fixedSql,
      params: newParams
    };
  }

  static buildComparisonMetrics(
    baseAlias: string,
    year1: number,
    year2: number
  ): string {
    return `
      ,SUM(CASE WHEN fiscal_year_number = ${year1} THEN ${baseAlias} ELSE 0 END) as year1_total
      ,SUM(CASE WHEN fiscal_year_number = ${year2} THEN ${baseAlias} ELSE 0 END) as year2_total
      ,SUM(CASE WHEN fiscal_year_number = ${year2} THEN ${baseAlias} ELSE 0 END) - 
       SUM(CASE WHEN fiscal_year_number = ${year1} THEN ${baseAlias} ELSE 0 END) as yoy_delta
      ,CASE 
         WHEN SUM(CASE WHEN fiscal_year_number = ${year1} THEN ${baseAlias} ELSE 0 END) = 0 THEN NULL
         ELSE ROUND(
           ((SUM(CASE WHEN fiscal_year_number = ${year2} THEN ${baseAlias} ELSE 0 END) - 
             SUM(CASE WHEN fiscal_year_number = ${year1} THEN ${baseAlias} ELSE 0 END)) / 
            NULLIF(SUM(CASE WHEN fiscal_year_number = ${year1} THEN ${baseAlias} ELSE 0 END), 0)) * 100
         , 2)
       END as yoy_percent_change
    `;
  }

  static buildShareOfTotal(
    amountAlias: string,
    groupByField: string
  ): string {
    return `
      ,ROUND(
        SUM(${amountAlias}) * 100.0 / 
        NULLIF(SUM(SUM(${amountAlias})) OVER (), 0)
      , 2) as share_of_total_pct
    `;
  }
}

export const sqlPlanInspector = new SQLPlanInspector();
