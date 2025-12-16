/**
 * Column Inclusion Service
 * 
 * Intelligently determines which columns to include in evidence tables based on:
 * - Hierarchical relationships (cost_group → hfm_entity)
 * - Temporal dimensions (year for multi-year data, quarter for quarterly)
 * - Cross-dimensional context (supplier ↔ commodity)
 * 
 * Ensures CFO-grade evidence tables show complete context
 */

export interface ColumnInclusionContext {
  requestedDimensions: string[];
  filters?: {
    commodity?: string;
    supplier?: string;
    hfmEntity?: string;
    hfmCostGroup?: string;
    costCenter?: string;
    [key: string]: any;
  };
  hasTemporalData?: boolean;
  granularity?: 'yearly' | 'quarterly' | 'monthly';
  factTable?: string;
}

export interface ColumnInclusionResult {
  requiredColumns: string[];
  optionalColumns: string[];
  pivotDimensions: string[];
  reasoning: string;
}

export class ColumnInclusionService {
  /**
   * 3-tier HFM hierarchy: Entity → Cost Group → Cost Center
   */
  private static HFM_HIERARCHY = {
    hfm_entity: { level: 1, children: ['hfm_cost_group'], parents: [] },
    hfm_cost_group: { level: 2, children: ['cost_center'], parents: ['hfm_entity'] },
    cost_center: { level: 3, children: [], parents: ['hfm_cost_group', 'hfm_entity'] }
  };

  /**
   * Cross-dimensional relationships
   */
  private static CROSS_DIMENSION_PAIRS = [
    { primary: 'supplier', complement: 'commodity' },
    { primary: 'commodity', complement: 'supplier' },
    { primary: 'hfm_cost_group', complement: 'cost_center' },
    { primary: 'fim_account', complement: 'account' }
  ];

  /**
   * Temporal columns by granularity
   */
  private static TEMPORAL_COLUMNS = {
    yearly: ['fiscal_year'],
    quarterly: ['fiscal_year', 'fiscal_quarter'],
    monthly: ['fiscal_year', 'fiscal_period']
  };

  /**
   * Fact table specific column mappings
   */
  private static FACT_TABLE_COLUMNS: Record<string, string[]> = {
    baanspending: ['supplier', 'commodity', 'year', 'quarter', 'month', 'reporting_total'],
    coupaspending: ['hfm_entity', 'hfm_cost_group', 'cost_center', 'fim_account', 'account', 'fiscal_year_number', 'total_amount'],
    baan_coupa_matched: [
      'baan_supplier', 'baan_commodity', 'baan_year',
      'coupa_hfm_entity', 'coupa_hfm_cost_group', 'coupa_cost_center',
      'matched_total'
    ],
    fact_full_hierarchy: ['hfm_entity', 'hfm_cost_group', 'cost_center', 'supplier', 'commodity', 'fiscal_year', 'total_spend']
  };

  /**
   * Determine which columns to include in evidence tables
   */
  static determineColumns(context: ColumnInclusionContext): ColumnInclusionResult {
    const requiredColumns: Set<string> = new Set();
    const optionalColumns: Set<string> = new Set();
    const pivotDimensions: Set<string> = new Set();
    const reasoning: string[] = [];

    // 1. Add explicitly requested dimensions
    for (const dim of context.requestedDimensions) {
      const normalized = this.normalizeDimensionName(dim);
      requiredColumns.add(normalized);
      pivotDimensions.add(normalized);
      reasoning.push(`Including ${normalized} (explicitly requested)`);
    }

    // 2. Add hierarchical parent/child columns
    const hierarchicalColumns = this.addHierarchicalColumns(
      context.requestedDimensions,
      context.factTable
    );
    hierarchicalColumns.forEach(col => {
      requiredColumns.add(col.column);
      reasoning.push(col.reasoning);
    });

    // 3. Add temporal columns based on data availability
    const temporalColumns = this.addTemporalColumns(
      context.granularity || 'yearly',
      context.hasTemporalData !== false
    );
    temporalColumns.forEach(col => {
      requiredColumns.add(col.column);
      reasoning.push(col.reasoning);
    });

    // 4. Add cross-dimensional context columns
    const crossDimColumns = this.addCrossDimensionalColumns(
      context.requestedDimensions,
      context.filters
    );
    crossDimColumns.forEach(col => {
      optionalColumns.add(col.column);
      reasoning.push(col.reasoning);
    });

    // 5. Add spend/amount column (always required)
    const spendColumn = this.getSpendColumn(context.factTable || 'baanspending');
    requiredColumns.add(spendColumn);
    reasoning.push(`Including ${spendColumn} (spend measure)`);

    // 6. Add transaction count for verification
    optionalColumns.add('transaction_count');

    return {
      requiredColumns: Array.from(requiredColumns),
      optionalColumns: Array.from(optionalColumns),
      pivotDimensions: Array.from(pivotDimensions),
      reasoning: reasoning.join('; ')
    };
  }

  /**
   * Add hierarchical parent/child columns
   */
  private static addHierarchicalColumns(
    requestedDims: string[],
    factTable?: string
  ): Array<{ column: string; reasoning: string }> {
    const columns: Array<{ column: string; reasoning: string }> = [];
    
    for (const dim of requestedDims) {
      const normalized = this.normalizeDimensionName(dim);
      
      // Check if this dimension has hierarchical relationships
      const hierarchy = this.HFM_HIERARCHY[normalized as keyof typeof this.HFM_HIERARCHY];
      
      if (hierarchy) {
        // Add parent columns (roll-up)
        hierarchy.parents.forEach(parent => {
          columns.push({
            column: parent,
            reasoning: `Including ${parent} (parent of ${normalized} in HFM hierarchy)`
          });
        });
        
        // Add child columns if not too granular
        if (normalized === 'hfm_entity' || normalized === 'hfm_cost_group') {
          hierarchy.children.forEach(child => {
            columns.push({
              column: child,
              reasoning: `Including ${child} (child of ${normalized} for drill-down)`
            });
          });
        }
      }
    }
    
    return columns;
  }

  /**
   * Add temporal columns based on granularity
   */
  private static addTemporalColumns(
    granularity: 'yearly' | 'quarterly' | 'monthly',
    hasTemporalData: boolean
  ): Array<{ column: string; reasoning: string }> {
    if (!hasTemporalData) {
      return [];
    }

    const columns = this.TEMPORAL_COLUMNS[granularity] || this.TEMPORAL_COLUMNS.yearly;
    
    return columns.map(col => ({
      column: col,
      reasoning: `Including ${col} (temporal dimension for ${granularity} analysis)`
    }));
  }

  /**
   * Add cross-dimensional context columns
   */
  private static addCrossDimensionalColumns(
    requestedDims: string[],
    filters?: Record<string, any>
  ): Array<{ column: string; reasoning: string }> {
    const columns: Array<{ column: string; reasoning: string }> = [];
    
    for (const pair of this.CROSS_DIMENSION_PAIRS) {
      const normalized = requestedDims.map(d => this.normalizeDimensionName(d));
      
      // If primary dimension is requested or filtered, add complement
      if (normalized.includes(pair.primary) || filters?.[pair.primary]) {
        if (!normalized.includes(pair.complement)) {
          columns.push({
            column: pair.complement,
            reasoning: `Including ${pair.complement} (cross-dimensional context for ${pair.primary})`
          });
        }
      }
    }
    
    return columns;
  }

  /**
   * Get appropriate spend column name for fact table
   */
  private static getSpendColumn(factTable: string): string {
    const spendColumns: Record<string, string> = {
      baanspending: 'reporting_total',
      coupaspending: 'total_amount',
      baan_coupa_matched: 'matched_total',
      fact_full_hierarchy: 'total_spend'
    };
    
    return spendColumns[factTable] || 'total_spend';
  }

  /**
   * Normalize dimension names to canonical form
   */
  private static normalizeDimensionName(dimension: string): string {
    const mapping: Record<string, string> = {
      entity: 'hfm_entity',
      'cost group': 'hfm_cost_group',
      'cost_group': 'hfm_cost_group',
      costgroup: 'hfm_cost_group',
      'cost center': 'cost_center',
      costcenter: 'cost_center',
      year: 'fiscal_year',
      quarter: 'fiscal_quarter',
      month: 'fiscal_period',
      account: 'account',
      fim_account: 'fim_account',
      supplier: 'supplier',
      commodity: 'commodity'
    };
    
    return mapping[dimension.toLowerCase()] || dimension.toLowerCase();
  }

  /**
   * Get columns available in a specific fact table
   */
  static getAvailableColumns(factTable: string): string[] {
    return this.FACT_TABLE_COLUMNS[factTable] || [];
  }

  /**
   * Validate that requested columns exist in fact table
   */
  static validateColumns(
    requestedColumns: string[],
    factTable: string
  ): { valid: string[]; invalid: string[] } {
    const available = this.getAvailableColumns(factTable);
    const valid: string[] = [];
    const invalid: string[] = [];
    
    for (const col of requestedColumns) {
      if (available.includes(col)) {
        valid.push(col);
      } else {
        invalid.push(col);
      }
    }
    
    return { valid, invalid };
  }
}
