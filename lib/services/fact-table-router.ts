/**
 * Fact Table Router
 * 
 * Intelligently selects optimal fact table(s) based on requested dimensions
 * Routes queries to baanspending, coupaspending, or baan_coupa_matched
 */

import { getCommodityPreferredTable } from '@/lib/config/commodity-normalization';

export interface FactTableSelection {
  tables: string[]
  primary: string
  requiresJoin: boolean
  crossDimensional: boolean
}

export interface FactTableSelectionOptions {
  requestedDimensions: string[]
  filters?: {
    commodity?: string
    supplier?: string
    [key: string]: any
  }
}

export class FactTableRouter {
  /**
   * Select appropriate fact tables based on requested dimensions and filters
   * 
   * @param options - Dimensions and optional filters
   * @returns FactTableSelection with table routing information
   */
  static selectFactTables(
    optionsOrDimensions: FactTableSelectionOptions | string[]
  ): FactTableSelection {
    // Support legacy array format for backward compatibility
    const options: FactTableSelectionOptions = Array.isArray(optionsOrDimensions)
      ? { requestedDimensions: optionsOrDimensions }
      : optionsOrDimensions;
    
    const { requestedDimensions, filters } = options;
    const dims = requestedDimensions.map(d => d.toLowerCase())
    
    // Check for commodity-specific table preference
    if (filters?.commodity) {
      const preferredTable = getCommodityPreferredTable(filters.commodity);
      if (preferredTable === 'baanspending') {
        // Force baanspending for commodities like "Professional Services"
        return {
          tables: ['baanspending'],
          primary: 'baanspending',
          requiresJoin: false,
          crossDimensional: false
        };
      }
    }
    
    // Baan dimensions: supplier, commodity
    const hasBaanDims = dims.some(d => 
      d.includes('supplier') || 
      d.includes('commodity')
    )
    
    // Coupa dimensions: hfm_entity, hfm_cost_group, cost_center, fim_account
    const hasCoupaDims = dims.some(d => 
      d.includes('hfm_entity') || 
      d.includes('hfm_cost_group') || 
      d.includes('cost_center') || 
      d.includes('fim_account') ||
      d.includes('account')
    )
    
    // Cross-dimensional query: needs both Baan and Coupa dimensions
    if (hasBaanDims && hasCoupaDims) {
      return {
        tables: ['baan_coupa_matched'],
        primary: 'baan_coupa_matched',
        requiresJoin: false,
        crossDimensional: true
      }
    }
    
    // Baan-only query
    if (hasBaanDims && !hasCoupaDims) {
      return {
        tables: ['baanspending'],
        primary: 'baanspending',
        requiresJoin: false,
        crossDimensional: false
      }
    }
    
    // Coupa-only query
    if (hasCoupaDims && !hasBaanDims) {
      return {
        tables: ['coupaspending'],
        primary: 'coupaspending',
        requiresJoin: false,
        crossDimensional: false
      }
    }
    
    // Default: use unified fact table or coupaspending
    return {
      tables: ['coupaspending'],
      primary: 'coupaspending',
      requiresJoin: false,
      crossDimensional: false
    }
  }
  
  /**
   * Check if a dimension exists in a specific fact table
   */
  static hasDimension(table: string, dimension: string): boolean {
    const dim = dimension.toLowerCase()
    
    const baanDimensions = ['supplier', 'commodity', 'year', 'quarter', 'month', 'location']
    const coupaDimensions = ['hfm_entity', 'hfm_cost_group', 'cost_center', 'fim_account', 'account', 'fiscal_year_number']
    const matchedDimensions = [
      'baan_supplier', 'baan_commodity', 
      'coupa_hfm_entity', 'coupa_hfm_cost_group', 'coupa_cost_center'
    ]
    
    if (table === 'baanspending') {
      return baanDimensions.some(d => dim.includes(d))
    }
    
    if (table === 'coupaspending') {
      return coupaDimensions.some(d => dim.includes(d))
    }
    
    if (table === 'baan_coupa_matched') {
      return matchedDimensions.some(d => dim.includes(d)) ||
             baanDimensions.some(d => dim.includes(d)) ||
             coupaDimensions.some(d => dim.includes(d))
    }
    
    return false
  }
}
