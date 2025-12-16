/**
 * Table Capability Registry
 * 
 * Central registry defining which dimensions exist in which tables.
 * Used to enforce correct table selection BEFORE SQL generation.
 * 
 * ARCHITECTURAL FIX: Prevents dimension loss by validating requested
 * dimensions against table capabilities before routing.
 */

export type DimensionName = 
  | 'supplier' 
  | 'commodity' 
  | 'hfm_entity' 
  | 'hfm_cost_group' 
  | 'cost_center' 
  | 'fim_account'
  | 'fiscal_year'
  | 'fiscal_quarter'
  | 'fiscal_month';

export type TableName = 'baanspending' | 'coupaspending' | 'baan_coupa_matched';

export interface TableCapability {
  table: TableName;
  dimensions: DimensionName[];
  spendColumn: string;
  yearColumn: string;
  quarterColumn?: string;
  monthColumn?: string;
  description: string;
}

export interface DimensionRequirement {
  dimension: DimensionName;
  required: boolean;
  extractedValue?: string;
}

export interface TableRoutingResult {
  table: TableName;
  dimensions: DimensionName[];
  missingDimensions: DimensionName[];
  warnings: string[];
  confidence: number;
}

/**
 * Central registry of table capabilities
 * Each table's available dimensions are explicitly defined here
 */
export const TABLE_CAPABILITIES: Record<TableName, TableCapability> = {
  baanspending: {
    table: 'baanspending',
    dimensions: ['supplier', 'commodity', 'fiscal_year', 'fiscal_quarter', 'fiscal_month'],
    spendColumn: 'reporting_total',
    yearColumn: 'year',
    quarterColumn: 'quarter',
    monthColumn: 'month',
    description: 'Baan source data with supplier and commodity dimensions'
  },
  coupaspending: {
    table: 'coupaspending',
    dimensions: ['hfm_entity', 'hfm_cost_group', 'cost_center', 'fim_account', 'fiscal_year', 'fiscal_quarter', 'fiscal_month'],
    spendColumn: 'amount',
    yearColumn: 'fiscal_year_number',
    quarterColumn: 'fiscal_quarter_number',
    monthColumn: 'fiscal_year_month',
    description: 'Coupa source data with HFM hierarchy dimensions'
  },
  baan_coupa_matched: {
    table: 'baan_coupa_matched',
    dimensions: ['supplier', 'commodity', 'hfm_entity', 'hfm_cost_group', 'cost_center', 'fiscal_year', 'fiscal_quarter'],
    spendColumn: 'baan_reporting_total',
    yearColumn: 'baan_year',
    quarterColumn: 'baan_quarter',
    description: 'Matched records linking Baan and Coupa dimensions (cross-dimensional)'
  }
};

/**
 * Dimension aliases for query parsing
 */
const DIMENSION_ALIASES: Record<string, DimensionName> = {
  'supplier': 'supplier',
  'vendor': 'supplier',
  'suppliers': 'supplier',
  'vendors': 'supplier',
  'commodity': 'commodity',
  'commodities': 'commodity',
  'category': 'commodity',
  'categories': 'commodity',
  'entity': 'hfm_entity',
  'entities': 'hfm_entity',
  'hfm entity': 'hfm_entity',
  'hfm_entity': 'hfm_entity',
  'cost group': 'hfm_cost_group',
  'cost_group': 'hfm_cost_group',
  'costgroup': 'hfm_cost_group',
  'overhead': 'hfm_cost_group',
  'manufacturing overhead': 'hfm_cost_group',
  'service overhead': 'hfm_cost_group',
  'r&d': 'hfm_cost_group',
  'g&a': 'hfm_cost_group',
  'selling': 'hfm_cost_group',
  'cost center': 'cost_center',
  'cost_center': 'cost_center',
  'costcenter': 'cost_center',
  'account': 'fim_account',
  'fim account': 'fim_account',
  'fim_account': 'fim_account',
  'professional services': 'commodity',
  'it services': 'commodity',
  'year': 'fiscal_year',
  'fiscal year': 'fiscal_year',
  'yearly': 'fiscal_year',
  'annual': 'fiscal_year',
  'quarter': 'fiscal_quarter',
  'quarterly': 'fiscal_quarter',
  'q1': 'fiscal_quarter',
  'q2': 'fiscal_quarter',
  'q3': 'fiscal_quarter',
  'q4': 'fiscal_quarter',
  'month': 'fiscal_month',
  'monthly': 'fiscal_month'
};

export class TableCapabilityRegistry {
  
  /**
   * Extract required dimensions from a query
   */
  static extractRequiredDimensions(query: string): DimensionRequirement[] {
    const normalizedQuery = query.toLowerCase();
    const requirements: DimensionRequirement[] = [];
    const foundDimensions = new Set<DimensionName>();
    
    // Check for each dimension alias in the query
    for (const [alias, dimension] of Object.entries(DIMENSION_ALIASES)) {
      if (normalizedQuery.includes(alias) && !foundDimensions.has(dimension)) {
        foundDimensions.add(dimension);
        requirements.push({
          dimension,
          required: true
        });
      }
    }
    
    // Special patterns for dimension extraction
    const patterns: { pattern: RegExp; dimension: DimensionName }[] = [
      { pattern: /\bby\s+supplier/i, dimension: 'supplier' },
      { pattern: /supplier\s+breakdown/i, dimension: 'supplier' },
      { pattern: /top\s+\d*\s*suppliers?/i, dimension: 'supplier' },
      { pattern: /\bby\s+commodit/i, dimension: 'commodity' },
      { pattern: /commodit\s+breakdown/i, dimension: 'commodity' },
      { pattern: /top\s+\d*\s*commodit/i, dimension: 'commodity' },
      { pattern: /\bby\s+entit/i, dimension: 'hfm_entity' },
      { pattern: /entit\s+breakdown/i, dimension: 'hfm_entity' },
      { pattern: /across\s+entit/i, dimension: 'hfm_entity' },
      { pattern: /\bby\s+cost\s+group/i, dimension: 'hfm_cost_group' },
      { pattern: /cost\s+group\s+breakdown/i, dimension: 'hfm_cost_group' },
      { pattern: /\bby\s+cost\s+center/i, dimension: 'cost_center' },
      { pattern: /cost\s+center\s+breakdown/i, dimension: 'cost_center' },
      { pattern: /\bby\s+account/i, dimension: 'fim_account' },
      { pattern: /account\s+breakdown/i, dimension: 'fim_account' },
      { pattern: /\bby\s+month/i, dimension: 'fiscal_month' },
      { pattern: /monthly\s+(?:trend|variance|breakdown)/i, dimension: 'fiscal_month' },
      { pattern: /\bby\s+quarter/i, dimension: 'fiscal_quarter' },
      { pattern: /quarterly\s+(?:trend|variance|breakdown)/i, dimension: 'fiscal_quarter' },
      { pattern: /q[1-4]\s+(?:vs|versus|compared?\s+to)\s+q[1-4]/i, dimension: 'fiscal_quarter' },
      { pattern: /\bby\s+(?:fiscal\s+)?year/i, dimension: 'fiscal_year' },
      { pattern: /(?:20\d{2})\s+(?:vs|versus|compared?\s+to)\s+(?:20\d{2})/i, dimension: 'fiscal_year' },
      { pattern: /yoy|year.over.year/i, dimension: 'fiscal_year' }
    ];
    
    for (const { pattern, dimension } of patterns) {
      if (pattern.test(normalizedQuery) && !foundDimensions.has(dimension)) {
        foundDimensions.add(dimension);
        requirements.push({
          dimension,
          required: true
        });
      }
    }
    
    return requirements;
  }
  
  /**
   * Select the best table based on required dimensions
   */
  static selectTable(requirements: DimensionRequirement[]): TableRoutingResult {
    const requiredDimensions = requirements
      .filter(r => r.required)
      .map(r => r.dimension);
    
    // Check if we need cross-dimensional (both Baan and Coupa dimensions)
    const needsBaan = requiredDimensions.some(d => 
      ['supplier', 'commodity'].includes(d)
    );
    const needsCoupa = requiredDimensions.some(d => 
      ['hfm_entity', 'hfm_cost_group', 'cost_center', 'fim_account'].includes(d)
    );
    
    // Cross-dimensional query
    if (needsBaan && needsCoupa) {
      const capability = TABLE_CAPABILITIES.baan_coupa_matched;
      const missingDimensions = requiredDimensions.filter(d => 
        !capability.dimensions.includes(d)
      );
      
      return {
        table: 'baan_coupa_matched',
        dimensions: requiredDimensions,
        missingDimensions,
        warnings: missingDimensions.length > 0 
          ? [`Dimensions not available in baan_coupa_matched: ${missingDimensions.join(', ')}`]
          : [],
        confidence: missingDimensions.length === 0 ? 0.95 : 0.7
      };
    }
    
    // Baan-only query (supplier/commodity)
    if (needsBaan) {
      const capability = TABLE_CAPABILITIES.baanspending;
      const missingDimensions = requiredDimensions.filter(d => 
        !capability.dimensions.includes(d)
      );
      
      return {
        table: 'baanspending',
        dimensions: requiredDimensions,
        missingDimensions,
        warnings: missingDimensions.length > 0 
          ? [`Dimensions not available in baanspending: ${missingDimensions.join(', ')}`]
          : [],
        confidence: missingDimensions.length === 0 ? 0.95 : 0.7
      };
    }
    
    // Coupa query (HFM hierarchy)
    if (needsCoupa) {
      const capability = TABLE_CAPABILITIES.coupaspending;
      const missingDimensions = requiredDimensions.filter(d => 
        !capability.dimensions.includes(d)
      );
      
      return {
        table: 'coupaspending',
        dimensions: requiredDimensions,
        missingDimensions,
        warnings: missingDimensions.length > 0 
          ? [`Dimensions not available in coupaspending: ${missingDimensions.join(', ')}`]
          : [],
        confidence: missingDimensions.length === 0 ? 0.95 : 0.7
      };
    }
    
    // Default to coupaspending for temporal-only queries
    return {
      table: 'coupaspending',
      dimensions: requiredDimensions,
      missingDimensions: [],
      warnings: [],
      confidence: 0.8
    };
  }
  
  /**
   * Get column name for a dimension in a specific table
   */
  static getColumnName(table: TableName, dimension: DimensionName): string | null {
    const columnMappings: Record<TableName, Partial<Record<DimensionName, string>>> = {
      baanspending: {
        supplier: 'supplier',
        commodity: 'commodity',
        fiscal_year: 'year',
        fiscal_quarter: 'quarter',
        fiscal_month: 'month'
      },
      coupaspending: {
        hfm_entity: 'hfm_entity',
        hfm_cost_group: 'hfm_cost_group',
        cost_center: 'cost_center',
        fim_account: 'fim_account',
        fiscal_year: 'fiscal_year_number',
        fiscal_quarter: 'fiscal_quarter_number',
        fiscal_month: 'fiscal_year_month'
      },
      baan_coupa_matched: {
        supplier: 'baan_supplier',
        commodity: 'baan_commodity',
        hfm_entity: 'coupa_hfm_entity',
        hfm_cost_group: 'coupa_hfm_cost_group',
        cost_center: 'coupa_cost_center',
        fiscal_year: 'baan_year',
        fiscal_quarter: 'baan_quarter'
      }
    };
    
    return columnMappings[table][dimension] || null;
  }
  
  /**
   * Check if a table has a specific dimension
   */
  static hasDimension(table: TableName, dimension: DimensionName): boolean {
    return TABLE_CAPABILITIES[table].dimensions.includes(dimension);
  }
  
  /**
   * Check if requested temporal granularity is available in a table
   */
  static hasTemporalGranularity(
    table: TableName, 
    granularity: 'yearly' | 'quarterly' | 'monthly'
  ): boolean {
    const capability = TABLE_CAPABILITIES[table];
    
    switch (granularity) {
      case 'yearly':
        return !!capability.yearColumn;
      case 'quarterly':
        return !!capability.quarterColumn;
      case 'monthly':
        return !!capability.monthColumn;
      default:
        return false;
    }
  }
  
  /**
   * Validate that all required dimensions are available in a table
   * Returns list of missing dimensions
   */
  static validateDimensions(
    table: TableName, 
    requiredDimensions: DimensionName[]
  ): DimensionName[] {
    const capability = TABLE_CAPABILITIES[table];
    return requiredDimensions.filter(d => !capability.dimensions.includes(d));
  }
  
  /**
   * Get SQL column mappings for building queries
   */
  static getSQLColumns(table: TableName, dimensions: DimensionName[]): Record<string, string> {
    const columns: Record<string, string> = {};
    
    for (const dimension of dimensions) {
      const column = this.getColumnName(table, dimension);
      if (column) {
        columns[dimension] = column;
      }
    }
    
    // Always include spend and year columns
    const capability = TABLE_CAPABILITIES[table];
    columns['spend'] = capability.spendColumn;
    columns['year'] = capability.yearColumn;
    
    return columns;
  }
}
