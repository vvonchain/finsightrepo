/**
 * Table Capability Validator
 * Centralized validation for table-specific capabilities (month/quarter/commodity filtering)
 * Prevents routing queries to tables that don't support required temporal granularity
 * Created: 2025-11-15
 */

import { TemporalQueryEnhancer } from './temporal-query-enhancer'

export class TableCapabilityValidator {
  /**
   * Check if table supports month-level filtering
   * Delegates to TemporalQueryEnhancer for consistent behavior
   */
  static supportsMonths(tableName: string): boolean {
    return TemporalQueryEnhancer.tableSupportsMonthFiltering(tableName)
  }
  
  /**
   * Check if table supports quarter-level filtering
   * Tables with fiscal_quarter_number column
   */
  static supportsQuarters(tableName: string): boolean {
    const quarterTables = ['procurement_to_pay', 'baanspending', 'dimensional_trends']
    return quarterTables.includes(tableName)
  }
  
  /**
   * Check if table supports commodity filtering
   * Tables with commodity-related columns
   */
  static supportsCommodities(tableName: string): boolean {
    const commodityTables = ['procurement_to_pay', 'baanspending', 'commodity_spend_summary']
    return commodityTables.includes(tableName)
  }
  
  /**
   * Get all capabilities for a given table
   * Returns array of supported features for debugging/logging
   */
  static getCapabilities(tableName: string): string[] {
    const caps: string[] = []
    if (this.supportsMonths(tableName)) caps.push('months')
    if (this.supportsQuarters(tableName)) caps.push('quarters')
    if (this.supportsCommodities(tableName)) caps.push('commodities')
    return caps
  }
}
