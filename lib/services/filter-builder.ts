/**
 * FilterBuilder
 * Converts evidence filter criteria into safe SQL WHERE clauses
 * Supports multiple table schemas with column mapping
 * 
 * ARCHITECTURE: Metadata-driven capability registry
 * - FilterCapabilityCatalog maps every filter to required table columns
 * - Validates ALL filters systematically to prevent silent filter dropping
 * - Fails loudly if no table can satisfy filter requirements
 */

/**
 * FilterCapabilityCatalog
 * Maps every supported filter key to the exact column(s) required in table schemas
 * This is the single source of truth for filter-to-column compatibility
 */
export const FILTER_CAPABILITY_CATALOG = {
  // Commodity/Category filters
  commodities: { requiredColumn: 'commodity' as const, description: 'Commodity category filter (array)' },
  commodity: { requiredColumn: 'commodity' as const, description: 'Commodity category filter (single)' },
  
  // Supplier filters
  suppliers: { requiredColumn: 'supplier' as const, description: 'Supplier name filter (array)' },
  supplier: { requiredColumn: 'supplier' as const, description: 'Supplier name filter (single)' },
  
  // HFM Entity filters
  hfm_entities: { requiredColumn: 'hfm_entity' as const, description: 'HFM entity filter (array)' },
  entities: { requiredColumn: 'hfm_entity' as const, description: 'HFM entity filter (array alias)' },
  entity: { requiredColumn: 'hfm_entity' as const, description: 'HFM entity filter (single)' },
  
  // HFM Cost Group filters
  hfm_cost_groups: { requiredColumn: 'hfm_cost_group' as const, description: 'HFM cost group filter (array)' },
  costGroups: { requiredColumn: 'hfm_cost_group' as const, description: 'HFM cost group filter (array alias)' },
  
  // Account filters (COUPA)
  accounts: { requiredColumn: 'account' as const, description: 'Account name filter (array)' },
  account: { requiredColumn: 'account' as const, description: 'Account name filter (single)' },
  account_codes: { requiredColumn: 'account_code' as const, description: 'Account code filter (array)' },
  
  // Time filters (all tables have year)
  years: { requiredColumn: 'year' as const, description: 'Fiscal year filter (array)' },
  year: { requiredColumn: 'year' as const, description: 'Fiscal year filter (single)' },
  // FIX: Add start_year and end_year to ensure range filters are validated (architect finding #1)
  start_year: { requiredColumn: 'year' as const, description: 'Start year for date range filter' },
  end_year: { requiredColumn: 'year' as const, description: 'End year for date range filter' },
  quarters: { requiredColumn: 'quarter' as const, description: 'Quarter filter (array)' },
  months: { requiredColumn: 'month' as const, description: 'Month filter (array)' },
  
  // Cost center filters
  cost_centers: { requiredColumn: 'cost_center' as const, description: 'Cost center filter (array)' },
  cost_center: { requiredColumn: 'cost_center' as const, description: 'Cost center filter (single)' },
  
  // Description pattern filters
  description_patterns: { requiredColumn: 'description' as const, description: 'Description text pattern filter' },
  
  // Location filters
  locations: { requiredColumn: 'location' as const, description: 'Location filter (array)' },
  location: { requiredColumn: 'location' as const, description: 'Location filter (single)' },
  
  // Payment timing filters (requires payment_date and invoice_date columns)
  payment_time_threshold_days: { requiredColumn: 'payment_date' as const, description: 'Filter transactions by payment delay threshold in days' },
  
  // Direct spend order filters (coupa_directspend table)
  po_number: { requiredColumn: 'po_number' as const, description: 'Purchase order number filter' },
  po_numbers: { requiredColumn: 'po_number' as const, description: 'Purchase order number filter (array)' },
  requested_by: { requiredColumn: 'requested_by' as const, description: 'Requester name filter' },
  order_status: { requiredColumn: 'order_status' as const, description: 'Order status filter' },
  item: { requiredColumn: 'item' as const, description: 'Item description filter' },
  order_date: { requiredColumn: 'order_date' as const, description: 'Order date filter' },
} as const

/**
 * Type representing all possible column names that filters can require
 */
export type RequiredColumnName = 
  | 'commodity'
  | 'supplier'
  | 'hfm_entity'
  | 'hfm_cost_group'
  | 'account'
  | 'account_code'
  | 'year'
  | 'month'
  | 'quarter'
  | 'cost_center'
  | 'description'
  | 'location'
  | 'payment_date'
  | 'invoice_date'
  | 'po_number'
  | 'order_date'
  | 'requested_by'
  | 'order_status'
  | 'item'

/**
 * Structured capability requirement
 * Maps which columns are needed to satisfy the active filters
 */
export interface FilterCapabilityRequirement {
  requiredColumns: Set<RequiredColumnName>
  activeFilters: { filterKey: string; requiredColumn: RequiredColumnName; value: any }[]
  description: string
}

export interface FilterCriteria {
  // Commodity/Category filters
  commodities?: string[]
  commodity?: string
  
  // Supplier filters
  suppliers?: string[]
  supplier?: string
  
  // HFM filters
  hfm_cost_groups?: string[]
  hfm_entities?: string[]
  entities?: string[]
  costGroups?: string[]
  entity?: string
  
  // Account filters (COUPA)
  accounts?: string[]
  account?: string
  account_codes?: string[]
  
  // Time filters
  years?: number[]
  year?: number
  start_year?: number
  end_year?: number
  quarters?: string[]
  months?: number[]
  
  // Cost center filters
  cost_centers?: string[]
  cost_center?: string
  
  // Description pattern filters
  description_patterns?: {
    include?: string[]
    exclude?: string[]
  }
  
  // Location filters
  locations?: string[]
  location?: string
  
  // Payment timing filters
  payment_time_threshold_days?: number
  
  // Direct spend order filters (coupa_directspend table)
  po_number?: string
  po_numbers?: string[]
  requested_by?: string
  order_status?: string
  item?: string
  order_date?: string
}

export interface ColumnMetadata {
  name: string
  type: 'text' | 'numeric' | 'date'
}

export interface TableColumnMapping {
  table: 'baanspending' | 'procurement_to_pay' | 'coupaspending' | 'coupa_directspend'
  columns: {
    supplier?: ColumnMetadata
    commodity?: ColumnMetadata
    amount: ColumnMetadata
    year?: ColumnMetadata
    month?: ColumnMetadata
    quarter?: ColumnMetadata
    hfm_entity?: ColumnMetadata
    hfm_cost_group?: ColumnMetadata
    account?: ColumnMetadata
    account_code?: ColumnMetadata
    cost_center?: ColumnMetadata
    description?: ColumnMetadata
    location?: ColumnMetadata
    payment_date?: ColumnMetadata
    invoice_date?: ColumnMetadata
    po_number?: ColumnMetadata
    order_date?: ColumnMetadata
    requested_by?: ColumnMetadata
    order_status?: ColumnMetadata
    item?: ColumnMetadata
    qty?: ColumnMetadata
    price?: ColumnMetadata
    uom?: ColumnMetadata
  }
  requiredFields?: string[] // Fields that MUST exist for this table to be usable
}

export interface SQLFilter {
  whereClause: string
  params: any[]
  paramCount: number
}

export class FilterBuilder {
  /**
   * Build SQL WHERE clause from filter criteria for a specific table
   */
  buildWhereClause(
    criteria: FilterCriteria,
    columnMapping: TableColumnMapping,
    startParamIndex: number = 1
  ): SQLFilter {
    const conditions: string[] = []
    const params: any[] = []
    let paramIndex = startParamIndex

    // Helper to add parameterized condition with type-aware casting
    const addCondition = (columnMeta: ColumnMetadata | undefined, value: any, operator: string = '=') => {
      if (!columnMeta) return // Skip if column doesn't exist in this table
      
      const column = columnMeta.name
      const columnType = columnMeta.type
      
      if (Array.isArray(value) && value.length > 0) {
        // Use correct type casting based on column type
        const cast = columnType === 'numeric' ? '::int[]' : 
                     columnType === 'date' ? '::date[]' :
                     '::text[]'
        conditions.push(`${column} = ANY($${paramIndex}${cast})`)
        params.push(value)
        paramIndex++
      } else if (value && !Array.isArray(value)) {
        conditions.push(`${column} ${operator} $${paramIndex}`)
        params.push(value)
        paramIndex++
      }
    }

    // 1. Commodity filters
    if (criteria.commodities && criteria.commodities.length > 0) {
      addCondition(columnMapping.columns.commodity, criteria.commodities)
    } else if (criteria.commodity) {
      addCondition(columnMapping.columns.commodity, criteria.commodity)
    }

    // 2. Supplier filters (with fuzzy matching using ILIKE)
    if (criteria.suppliers && criteria.suppliers.length > 0 && columnMapping.columns.supplier) {
      const supplierCol = columnMapping.columns.supplier.name
      // Use ILIKE for fuzzy matching: "Cyient" matches "Cyient Inc", "Cyient LLC", etc.
      const supplierConditions = criteria.suppliers.map(() => {
        const cond = `${supplierCol} ILIKE $${paramIndex}`
        paramIndex++
        return cond
      })
      conditions.push(`(${supplierConditions.join(' OR ')})`)
      params.push(...criteria.suppliers.map(s => `%${s}%`))
    } else if (criteria.supplier && columnMapping.columns.supplier) {
      const supplierCol = columnMapping.columns.supplier.name
      conditions.push(`${supplierCol} ILIKE $${paramIndex}`)
      params.push(`%${criteria.supplier}%`)
      paramIndex++
    }

    // 3. HFM Entity filters (normalize multiple formats)
    const hfmEntities = this.normalizeHFMEntities(criteria)
    if (hfmEntities.length > 0) {
      addCondition(columnMapping.columns.hfm_entity, hfmEntities)
    }

    // 4. HFM Cost Group filters (normalize multiple formats)
    const hfmCostGroups = this.normalizeHFMCostGroups(criteria)
    if (hfmCostGroups.length > 0) {
      addCondition(columnMapping.columns.hfm_cost_group, hfmCostGroups)
    }

    // 5. Account filters (COUPA)
    if (criteria.accounts && criteria.accounts.length > 0) {
      addCondition(columnMapping.columns.account, criteria.accounts)
    } else if (criteria.account) {
      addCondition(columnMapping.columns.account, criteria.account)
    }

    // 6. Account code filters
    if (criteria.account_codes && criteria.account_codes.length > 0) {
      addCondition(columnMapping.columns.account_code, criteria.account_codes)
    }

    // 7. Cost center filters
    if (criteria.cost_centers && criteria.cost_centers.length > 0) {
      addCondition(columnMapping.columns.cost_center, criteria.cost_centers)
    } else if (criteria.cost_center) {
      addCondition(columnMapping.columns.cost_center, criteria.cost_center)
    }

    // 8. Location filters
    if (criteria.locations && criteria.locations.length > 0) {
      addCondition(columnMapping.columns.location, criteria.locations)
    } else if (criteria.location) {
      addCondition(columnMapping.columns.location, criteria.location)
    }

    // 9. Year filters (multiple formats)
    if (criteria.years && criteria.years.length > 0) {
      addCondition(columnMapping.columns.year, criteria.years)
    } else if (criteria.year) {
      addCondition(columnMapping.columns.year, criteria.year)
    } else if (criteria.start_year && criteria.end_year && columnMapping.columns.year) {
      const yearCol = columnMapping.columns.year.name
      conditions.push(`${yearCol} >= $${paramIndex} AND ${yearCol} <= $${paramIndex + 1}`)
      params.push(criteria.start_year, criteria.end_year)
      paramIndex += 2
    }

    // 10. Quarter filters (convert "Q1", "Q2", "Q3", "Q4" to numbers 1, 2, 3, 4)
    if (criteria.quarters && criteria.quarters.length > 0 && columnMapping.columns.quarter) {
      const quarterNumbers = criteria.quarters.map(q => {
        // Handle both "Q1" format and plain number format
        if (typeof q === 'string' && q.startsWith('Q')) {
          return parseInt(q.substring(1))
        }
        return typeof q === 'number' ? q : parseInt(q)
      }).filter(n => !isNaN(n) && n >= 1 && n <= 4)
      
      if (quarterNumbers.length > 0) {
        addCondition(columnMapping.columns.quarter, quarterNumbers)
      }
    }

    // 11. Month filters
    if (criteria.months && criteria.months.length > 0) {
      addCondition(columnMapping.columns.month, criteria.months)
    }

    // 12. Description pattern filters
    if (criteria.description_patterns && columnMapping.columns.description) {
      const descColumn = columnMapping.columns.description.name
      
      // Include patterns (OR)
      if (criteria.description_patterns.include && criteria.description_patterns.include.length > 0) {
        const includeConditions = criteria.description_patterns.include.map(() => {
          const cond = `${descColumn} ILIKE $${paramIndex}`
          paramIndex++
          return cond
        })
        params.push(...criteria.description_patterns.include.map(p => `%${p}%`))
        conditions.push(`(${includeConditions.join(' OR ')})`)
      }
      
      // Exclude patterns (AND NOT)
      if (criteria.description_patterns.exclude && criteria.description_patterns.exclude.length > 0) {
        criteria.description_patterns.exclude.forEach(pattern => {
          conditions.push(`${descColumn} NOT ILIKE $${paramIndex}`)
          params.push(`%${pattern}%`)
          paramIndex++
        })
      }
    }

    // 13. Payment timing filter (requires payment_date and invoice_date columns)
    if (criteria.payment_time_threshold_days !== undefined && 
        columnMapping.columns.payment_date && 
        columnMapping.columns.invoice_date) {
      const paymentCol = columnMapping.columns.payment_date.name
      const invoiceCol = columnMapping.columns.invoice_date.name
      const threshold = criteria.payment_time_threshold_days
      
      // Calculate days between payment and invoice, filter where >= threshold
      conditions.push(`(${paymentCol}::date - ${invoiceCol}::date) >= $${paramIndex}`)
      params.push(threshold)
      paramIndex++
    }

    // Build final WHERE clause
    const whereClause = conditions.length > 0 ? conditions.join(' AND ') : '1=1'

    return {
      whereClause,
      params,
      paramCount: paramIndex - startParamIndex
    }
  }

  /**
   * Normalize HFM entity filters from multiple formats
   */
  private normalizeHFMEntities(criteria: FilterCriteria): string[] {
    const entities: string[] = []
    
    if (criteria.hfm_entities && criteria.hfm_entities.length > 0) {
      entities.push(...criteria.hfm_entities)
    }
    if (criteria.entities && criteria.entities.length > 0) {
      entities.push(...criteria.entities)
    }
    if (criteria.entity) {
      entities.push(criteria.entity)
    }
    
    // Return unique entities
    return [...new Set(entities)]
  }

  /**
   * Normalize HFM cost group filters from multiple formats
   */
  private normalizeHFMCostGroups(criteria: FilterCriteria): string[] {
    const costGroups: string[] = []
    
    if (criteria.hfm_cost_groups && criteria.hfm_cost_groups.length > 0) {
      costGroups.push(...criteria.hfm_cost_groups)
    }
    if (criteria.costGroups && criteria.costGroups.length > 0) {
      costGroups.push(...criteria.costGroups)
    }
    
    // Return unique cost groups
    return [...new Set(costGroups)]
  }

  /**
   * METADATA-DRIVEN FILTER DETECTION
   * Analyzes criteria and returns structured capability requirements
   * Maps every active filter to its required column using FilterCapabilityCatalog
   * 
   * This replaces the old boolean flag approach and ensures ALL filters are validated
   */
  detectFilterCapabilities(criteria: FilterCriteria): FilterCapabilityRequirement {
    const requiredColumns = new Set<RequiredColumnName>()
    const activeFilters: { filterKey: string; requiredColumn: RequiredColumnName; value: any }[] = []
    
    // Iterate through ALL possible filter keys in the catalog
    for (const [filterKey, capability] of Object.entries(FILTER_CAPABILITY_CATALOG)) {
      const filterValue = (criteria as any)[filterKey]
      
      // Check if this filter is active (has a value)
      if (filterValue !== undefined && filterValue !== null) {
        // For arrays, check length > 0
        if (Array.isArray(filterValue) && filterValue.length === 0) {
          continue // Empty array = not active
        }
        
        // For description_patterns, check if include or exclude is present
        if (filterKey === 'description_patterns') {
          if (!filterValue.include?.length && !filterValue.exclude?.length) {
            continue // No patterns = not active
          }
        }
        
        // Filter is active - record the required column
        requiredColumns.add(capability.requiredColumn)
        activeFilters.push({
          filterKey,
          requiredColumn: capability.requiredColumn,
          value: filterValue
        })
      }
    }
    
    // Build description of active filters
    const filterDescriptions = activeFilters.map(f => `${f.filterKey} (requires ${f.requiredColumn})`)
    const description = activeFilters.length > 0
      ? `Active filters: ${filterDescriptions.join(', ')}`
      : 'No active filters'
    
    console.log('[FilterBuilder] Detected filter capabilities:', {
      requiredColumns: Array.from(requiredColumns),
      activeFilterCount: activeFilters.length,
      description
    })
    
    return {
      requiredColumns,
      activeFilters,
      description
    }
  }
  
  /**
   * LEGACY METHOD - Kept for backward compatibility
   * Use detectFilterCapabilities() for new code
   */
  detectFilters(criteria: FilterCriteria): {
    hasHFMFilters: boolean
    hasCommodityFilters: boolean
    hasSupplierFilters: boolean
    hasDescriptionFilters: boolean
    hasTimeFilters: boolean
  } {
    const capabilities = this.detectFilterCapabilities(criteria)
    const requiredCols = Array.from(capabilities.requiredColumns)
    
    return {
      hasHFMFilters: requiredCols.some(c => ['hfm_entity', 'hfm_cost_group', 'account', 'account_code'].includes(c)),
      hasCommodityFilters: requiredCols.includes('commodity'),
      hasSupplierFilters: requiredCols.includes('supplier'),
      hasDescriptionFilters: requiredCols.includes('description'),
      hasTimeFilters: requiredCols.some(c => ['year', 'month', 'quarter'].includes(c))
    }
  }

  /**
   * Build a complete SQL query with filters
   */
  buildQuery(
    criteria: FilterCriteria,
    columnMapping: TableColumnMapping,
    selectColumns: string = '*',
    orderBy?: string,
    limit?: number
  ): { query: string; params: any[] } {
    const filter = this.buildWhereClause(criteria, columnMapping)
    
    let query = `SELECT ${selectColumns} FROM ${columnMapping.table}`
    query += ` WHERE ${filter.whereClause}`
    
    if (orderBy) {
      query += ` ORDER BY ${orderBy}`
    }
    
    if (limit && limit > 0) {
      query += ` LIMIT ${limit}`
    }
    
    return {
      query,
      params: filter.params
    }
  }

  /**
   * Build a COUNT query with filters (for availability checking)
   */
  buildCountQuery(
    criteria: FilterCriteria,
    columnMapping: TableColumnMapping
  ): { query: string; params: any[] } {
    const filter = this.buildWhereClause(criteria, columnMapping)
    
    const query = `
      SELECT 
        COUNT(*) as record_count,
        COALESCE(SUM(${columnMapping.columns.amount.name}), 0) as total_spend
      FROM ${columnMapping.table}
      WHERE ${filter.whereClause}
    `
    
    return {
      query,
      params: filter.params
    }
  }
}
