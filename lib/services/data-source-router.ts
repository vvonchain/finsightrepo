/**
 * DataSourceRouter
 * Intelligently selects the optimal data source (baanspending, procurement_to_pay, or coupaspending)
 * based on filter criteria and data availability
 */

import { Database } from '../database'
import { 
  FilterBuilder, 
  FilterCriteria, 
  TableColumnMapping,
  FilterCapabilityRequirement,
  RequiredColumnName
} from './filter-builder'

export interface DataSourceSelection {
  table: 'baanspending' | 'procurement_to_pay' | 'coupaspending' | 'coupa_directspend'
  columnMapping: TableColumnMapping
  evidenceType: string
  recordCount: number
  totalSpend: number
  selectionReason: string
}

export interface DataAvailability {
  table: string
  recordCount: number
  totalSpend: number
}

export class DataSourceRouter {
  private filterBuilder: FilterBuilder

  // Table schema metadata - defines column mappings for each table
  // FIX: Updated to use ColumnMetadata with type information (architect finding #1)
  // FIX: Added missing location to procurement_to_pay, marked missing fields (architect finding #3)
  private static readonly TABLE_SCHEMAS: Record<string, TableColumnMapping> = {
    baanspending: {
      table: 'baanspending',
      columns: {
        supplier: { name: 'supplier', type: 'text' },
        commodity: { name: 'commodity', type: 'text' },
        amount: { name: 'reporting_total', type: 'numeric' },
        year: { name: 'year', type: 'numeric' },
        month: { name: 'month', type: 'numeric' },
        quarter: { name: 'quarter', type: 'text' },
        cost_center: { name: 'chart_of_accounts', type: 'text' },
        description: { name: 'description', type: 'text' },
        location: { name: 'location', type: 'text' }
      },
      requiredFields: ['supplier', 'commodity'] // baanspending requires supplier + commodity
    },
    procurement_to_pay: {
      table: 'procurement_to_pay',
      columns: {
        supplier: { name: 'baan_supplier', type: 'text' },
        commodity: { name: 'baan_commodity', type: 'text' },
        amount: { name: 'baan_reporting_total', type: 'numeric' },
        year: { name: 'baan_year', type: 'numeric' },
        month: { name: 'baan_month', type: 'numeric' },
        quarter: { name: 'baan_quarter', type: 'text' },
        hfm_entity: { name: 'coupa_hfm_entity', type: 'text' },
        hfm_cost_group: { name: 'coupa_hfm_cost_group', type: 'text' },
        account: { name: 'coupa_account', type: 'text' },
        account_code: { name: 'coupa_account_code', type: 'text' },
        cost_center: { name: 'coupa_cost_center', type: 'text' },
        description: { name: 'baan_description', type: 'text' },
        location: { name: 'baan_po_ship_to_city', type: 'text' } // FIX: Added missing location
      },
      requiredFields: [] // P2P can handle any filter combination
    },
    coupaspending: {
      table: 'coupaspending',
      columns: {
        // Note: coupaspending does NOT have supplier/commodity columns
        amount: { name: 'amount', type: 'numeric' },
        year: { name: 'fiscal_year_number', type: 'numeric' },
        hfm_entity: { name: 'hfm_entity', type: 'text' },
        hfm_cost_group: { name: 'hfm_cost_group', type: 'text' },
        account: { name: 'account', type: 'text' },
        account_code: { name: 'account_code', type: 'text' },
        cost_center: { name: 'cost_center', type: 'text' },
        location: { name: 'location', type: 'text' }
      },
      requiredFields: ['hfm_entity', 'hfm_cost_group'] // FIX: coupaspending requires HFM filters
    },
    coupa_directspend: {
      table: 'coupa_directspend',
      columns: {
        // Direct spend order line data - separate from spending tables
        po_number: { name: 'po_number', type: 'text' },
        order_date: { name: 'order_date', type: 'date' },
        requested_by: { name: 'requested_by', type: 'text' },
        account: { name: 'account', type: 'text' },
        supplier: { name: 'supplier', type: 'text' },
        order_status: { name: 'order_status', type: 'text' },
        item: { name: 'item', type: 'text' },
        qty: { name: 'qty', type: 'numeric' },
        price: { name: 'price', type: 'numeric' },
        amount: { name: 'line_total', type: 'numeric' },
        uom: { name: 'uom', type: 'text' }
      },
      requiredFields: [] // Direct spend can handle any filter combination
    }
  }

  constructor() {
    this.filterBuilder = new FilterBuilder()
  }

  /**
   * Select the optimal data source based on filter criteria
   * 
   * Selection Logic:
   * 1. If HFM filters exist → Use procurement_to_pay (has both BAAN + COUPA with HFM hierarchy)
   * 2. Else check data availability across tables that can satisfy required fields
   * 3. Use table with most matching records
   * 4. Fallback to procurement_to_pay (richest dataset)
   */
  async selectDataSource(criteria: FilterCriteria): Promise<DataSourceSelection> {
    console.log('[DataSourceRouter] Selecting optimal data source for criteria:', criteria)

    // NEW: Detect filter capabilities using metadata-driven approach
    const capabilities = this.filterBuilder.detectFilterCapabilities(criteria)
    console.log('[DataSourceRouter] Filter capabilities:', capabilities.description)
    
    // PREFLIGHT VALIDATION: Ensure at least one table can satisfy ALL filters
    const compatibilityResults = this.validateTableCompatibility(capabilities)
    if (compatibilityResults.compatibleTables.length === 0) {
      // FIX: Enhanced error messaging with active filter keys (architect finding #3)
      const activeFilterKeys = capabilities.activeFilters.map(f => f.filterKey).join(', ')
      const error = `FILTER VALIDATION FAILED: No table can satisfy all requested filters.\n\n` +
        `Active filters: ${activeFilterKeys}\n` +
        `Required columns: ${Array.from(capabilities.requiredColumns).join(', ')}\n\n` +
        `Incompatible tables:\n${compatibilityResults.incompatibleTables.map(r => 
          `  - ${r.table}: ${r.reason}`
        ).join('\n')}\n\n` +
        `TIP: Check if your filter combination requires columns that exist in different tables only.`
      console.error('[DataSourceRouter]', error)
      throw new Error(error)
    }
    
    console.log('[DataSourceRouter] Compatible tables:', compatibilityResults.compatibleTables.map(t => t.table))

    // LEGACY: Also get boolean flags for backward compatibility with routing logic
    const filterAnalysis = this.filterBuilder.detectFilters(criteria)
    console.log('[DataSourceRouter] Filter analysis (legacy):', filterAnalysis)

    // Rule 1: Smart HFM routing based on presence of Baan dimensions
    if (filterAnalysis.hasHFMFilters) {
      const hasBaanDimensions = filterAnalysis.hasSupplierFilters || filterAnalysis.hasCommodityFilters
      
      if (hasBaanDimensions) {
        // Mixed: HFM + Baan dimensions → Use procurement_to_pay (bridge table)
        console.log('[DataSourceRouter] HFM + Baan dimensions detected → Using procurement_to_pay')
        
        const availability = await this.checkDataAvailability(
          criteria,
          DataSourceRouter.TABLE_SCHEMAS.procurement_to_pay
        )

        return {
          table: 'procurement_to_pay',
          columnMapping: DataSourceRouter.TABLE_SCHEMAS.procurement_to_pay,
          evidenceType: 'procurement_to_pay',
          recordCount: availability.recordCount,
          totalSpend: availability.totalSpend,
          selectionReason: 'HFM + Baan filters present - procurement_to_pay provides BAAN+COUPA reconciliation'
        }
      } else {
        // HFM-only (no suppliers/commodities) → Use coupaspending (pure Coupa data)
        console.log('[DataSourceRouter] HFM-only filters detected → Using coupaspending')
        
        const availability = await this.checkDataAvailability(
          criteria,
          DataSourceRouter.TABLE_SCHEMAS.coupaspending
        )

        return {
          table: 'coupaspending',
          columnMapping: DataSourceRouter.TABLE_SCHEMAS.coupaspending,
          evidenceType: 'coupaspending',
          recordCount: availability.recordCount,
          totalSpend: availability.totalSpend,
          selectionReason: 'HFM-only filters (no Baan dimensions) - coupaspending provides pure Coupa financial data'
        }
      }
    }

    // Rule 2: Check availability across tables that can satisfy filter requirements
    console.log('[DataSourceRouter] No HFM filters - checking data availability across compatible tables')

    // NEW: Use only the tables validated as compatible by comprehensive capability check
    const availabilityChecks = await Promise.all(
      compatibilityResults.compatibleTables.map(schema => this.checkDataAvailability(criteria, schema))
    )

    console.log('[DataSourceRouter] Availability results:', availabilityChecks)

    // Find table with most records
    const bestSource = availabilityChecks.reduce((best, current) => {
      if (current.recordCount > best.recordCount) return current
      if (current.recordCount === best.recordCount && current.totalSpend > best.totalSpend) return current
      return best
    })

    console.log('[DataSourceRouter] Best source:', bestSource.table, {
      records: bestSource.recordCount,
      spend: bestSource.totalSpend
    })

    // Rule 3: Fallback to procurement_to_pay if no data found anywhere
    if (bestSource.recordCount === 0) {
      console.log('[DataSourceRouter] No data found in any compatible table - defaulting to procurement_to_pay')
      
      return {
        table: 'procurement_to_pay',
        columnMapping: DataSourceRouter.TABLE_SCHEMAS.procurement_to_pay,
        evidenceType: 'procurement_to_pay',
        recordCount: 0,
        totalSpend: 0,
        selectionReason: 'Fallback - no matching data found in any compatible table, using procurement_to_pay as default'
      }
    }

    // Return the best source
    const tableMapping = DataSourceRouter.TABLE_SCHEMAS[bestSource.table]
    
    return {
      table: bestSource.table as any,
      columnMapping: tableMapping,
      evidenceType: bestSource.table === 'baanspending' ? 'baanspending' : 
                     bestSource.table === 'procurement_to_pay' ? 'procurement_to_pay' :
                     'coupaspending',
      recordCount: bestSource.recordCount,
      totalSpend: bestSource.totalSpend,
      selectionReason: `Data availability - ${bestSource.table} has ${bestSource.recordCount} matching records with $${bestSource.totalSpend.toLocaleString()} spend`
    }
  }

  /**
   * COMPREHENSIVE TABLE COMPATIBILITY VALIDATION
   * Validates that tables can satisfy ALL required filter columns
   * Uses metadata-driven approach to prevent silent filter dropping
   */
  private validateTableCompatibility(capabilities: FilterCapabilityRequirement): {
    compatibleTables: TableColumnMapping[]
    incompatibleTables: { table: string; missingColumns: RequiredColumnName[]; reason: string }[]
  } {
    const compatibleTables: TableColumnMapping[] = []
    const incompatibleTables: { table: string; missingColumns: RequiredColumnName[]; reason: string }[] = []
    
    // Check each table schema against required columns
    for (const [tableName, tableSchema] of Object.entries(DataSourceRouter.TABLE_SCHEMAS)) {
      const missingColumns: RequiredColumnName[] = []
      const incompatibilityReasons: string[] = []
      
      // Validate that table has ALL required columns
      for (const requiredColumn of capabilities.requiredColumns) {
        if (!tableSchema.columns[requiredColumn]) {
          missingColumns.push(requiredColumn)
        }
      }
      
      // FIX: Enforce requiredFields metadata (architect finding #2)
      // Some tables have mandatory fields that must be filtered (e.g., baanspending needs supplier or commodity)
      if (tableSchema.requiredFields && tableSchema.requiredFields.length > 0) {
        const hasRequiredFields = tableSchema.requiredFields.some(field => 
          capabilities.requiredColumns.has(field as RequiredColumnName)
        )
        if (!hasRequiredFields) {
          incompatibilityReasons.push(
            `Table requires at least one of: ${tableSchema.requiredFields.join(', ')} (none provided)`
          )
        }
      }
      
      if (missingColumns.length === 0 && incompatibilityReasons.length === 0) {
        // Table can satisfy all filters
        compatibleTables.push(tableSchema)
        console.log(`[DataSourceRouter] ✓ ${tableName} is compatible - has all required columns`)
      } else {
        // Table is missing required columns or doesn't meet requiredFields constraint
        const reason = [
          missingColumns.length > 0 ? `Missing columns: ${missingColumns.join(', ')}` : '',
          ...incompatibilityReasons
        ].filter(Boolean).join('; ')
        
        incompatibleTables.push({ 
          table: tableName, 
          missingColumns,
          reason
        })
        console.log(`[DataSourceRouter] ✗ ${tableName} is NOT compatible - ${reason}`)
      }
    }
    
    return { compatibleTables, incompatibleTables }
  }
  
  /**
   * LEGACY METHOD - Kept for backward compatibility
   * Use validateTableCompatibility() for new code
   */
  private canTableSatisfyFilters(
    tableSchema: TableColumnMapping,
    filterAnalysis: {
      hasHFMFilters: boolean
      hasCommodityFilters: boolean
      hasSupplierFilters: boolean
      hasDescriptionFilters: boolean
      hasTimeFilters: boolean
    }
  ): boolean {
    // Check if table has required columns for the active filters
    
    // If HFM filters are needed, table must have HFM columns
    if (filterAnalysis.hasHFMFilters) {
      if (!tableSchema.columns.hfm_entity && !tableSchema.columns.hfm_cost_group && !tableSchema.columns.account) {
        console.log(`[DataSourceRouter] ${tableSchema.table} missing HFM columns`)
        return false
      }
    }
    
    // If commodity filters are needed, table must have commodity column
    if (filterAnalysis.hasCommodityFilters) {
      if (!tableSchema.columns.commodity) {
        console.log(`[DataSourceRouter] ${tableSchema.table} missing commodity column`)
        return false
      }
    }
    
    // If supplier filters are needed, table must have supplier column
    if (filterAnalysis.hasSupplierFilters) {
      if (!tableSchema.columns.supplier) {
        console.log(`[DataSourceRouter] ${tableSchema.table} missing supplier column`)
        return false
      }
    }
    
    // All checks passed
    return true
  }

  /**
   * Check data availability for a specific table with given filters
   */
  private async checkDataAvailability(
    criteria: FilterCriteria,
    columnMapping: TableColumnMapping
  ): Promise<DataAvailability> {
    try {
      const { query, params } = this.filterBuilder.buildCountQuery(criteria, columnMapping)
      
      console.log(`[DataSourceRouter] Checking availability in ${columnMapping.table}:`, {
        query: query.replace(/\s+/g, ' ').trim(),
        params
      })

      const result = await Database.query(query, params)
      
      const recordCount = parseInt(result.rows[0]?.record_count || '0')
      const totalSpend = parseFloat(result.rows[0]?.total_spend || '0')

      console.log(`[DataSourceRouter] ${columnMapping.table} availability:`, {
        recordCount,
        totalSpend
      })

      return {
        table: columnMapping.table,
        recordCount,
        totalSpend
      }
    } catch (error) {
      console.error(`[DataSourceRouter] Error checking availability for ${columnMapping.table}:`, error)
      return {
        table: columnMapping.table,
        recordCount: 0,
        totalSpend: 0
      }
    }
  }

  /**
   * Get column mapping for a specific table
   */
  static getColumnMapping(table: 'baanspending' | 'procurement_to_pay' | 'coupaspending'): TableColumnMapping {
    return DataSourceRouter.TABLE_SCHEMAS[table]
  }

  /**
   * Get all available table schemas
   */
  static getAllSchemas(): Record<string, TableColumnMapping> {
    return DataSourceRouter.TABLE_SCHEMAS
  }

  /**
   * Test data source selection with specific criteria (for debugging)
   */
  async testSelection(criteria: FilterCriteria): Promise<void> {
    console.log('\n╔════════════════════════════════════════════════════════════╗')
    console.log('║          DATA SOURCE ROUTER - TEST SELECTION              ║')
    console.log('╚════════════════════════════════════════════════════════════╝\n')
    
    console.log('Filter Criteria:', JSON.stringify(criteria, null, 2))
    
    const selection = await this.selectDataSource(criteria)
    
    console.log('\n📊 SELECTION RESULT:')
    console.log('──────────────────────────────────────────────────────────')
    console.log(`Table:          ${selection.table}`)
    console.log(`Evidence Type:  ${selection.evidenceType}`)
    console.log(`Record Count:   ${selection.recordCount.toLocaleString()}`)
    console.log(`Total Spend:    $${selection.totalSpend.toLocaleString()}`)
    console.log(`Reason:         ${selection.selectionReason}`)
    console.log('──────────────────────────────────────────────────────────\n')
  }
}
