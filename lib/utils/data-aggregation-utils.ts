/**
 * Shared data aggregation utilities for consistent counting across exports
 * Prevents data mismatch bugs between different export formats (PDF, CSV, UI)
 * 
 * BUG-015 FIX: All export formats (PDF, CSV, UI) must use these shared utilities
 * to ensure consistent supplier/commodity/entity counts across all user-facing outputs.
 */

export interface EvidenceRow {
  supplier?: string
  commodity?: string
  hfm_entity?: string
  hfm_cost_group?: string
  _summary_row?: boolean
  [key: string]: any
}

export class DataAggregationUtils {
  /**
   * Count unique suppliers from evidence data rows
   * Used by PDF generator, CSV export, and UI components for consistency
   * 
   * Filters out:
   * - Null/undefined values
   * - Empty strings
   * - 'unknown' supplier names (case-insensitive)
   * - Summary rows (rows with _summary_row === true)
   * 
   * @param evidenceData - Array of evidence data rows
   * @param filterSummaryRows - Whether to filter out summary rows (default: true)
   * @returns Count of unique suppliers
   */
  static countUniqueSuppliers(evidenceData: EvidenceRow[], filterSummaryRows: boolean = true): number {
    const dataToCount = filterSummaryRows
      ? evidenceData.filter(row => !row._summary_row)
      : evidenceData

    const uniqueSuppliers = new Set(
      dataToCount
        .map(row => row.supplier)
        .filter(s => s && s.trim() && s.toLowerCase() !== 'unknown')
    )
    return uniqueSuppliers.size
  }

  /**
   * Count unique commodities from evidence data rows
   * 
   * @param evidenceData - Array of evidence data rows
   * @param filterSummaryRows - Whether to filter out summary rows (default: true)
   * @returns Count of unique commodities
   */
  static countUniqueCommodities(evidenceData: EvidenceRow[], filterSummaryRows: boolean = true): number {
    const dataToCount = filterSummaryRows
      ? evidenceData.filter(row => !row._summary_row)
      : evidenceData

    const uniqueCommodities = new Set(
      dataToCount
        .map(row => row.commodity)
        .filter(c => c && c.trim() && c.toLowerCase() !== 'unknown')
    )
    return uniqueCommodities.size
  }

  /**
   * Count unique HFM entities from evidence data rows
   * 
   * @param evidenceData - Array of evidence data rows
   * @param filterSummaryRows - Whether to filter out summary rows (default: true)
   * @returns Count of unique HFM entities
   */
  static countUniqueHfmEntities(evidenceData: EvidenceRow[], filterSummaryRows: boolean = true): number {
    const dataToCount = filterSummaryRows
      ? evidenceData.filter(row => !row._summary_row)
      : evidenceData

    const uniqueEntities = new Set(
      dataToCount
        .map(row => row.hfm_entity)
        .filter(e => e && e.trim())
    )
    return uniqueEntities.size
  }

  /**
   * Get all unique suppliers as sorted array
   * 
   * @param evidenceData - Array of evidence data rows
   * @param filterSummaryRows - Whether to filter out summary rows (default: true)
   * @returns Sorted array of unique supplier names
   */
  static getUniqueSuppliers(evidenceData: EvidenceRow[], filterSummaryRows: boolean = true): string[] {
    const dataToCount = filterSummaryRows
      ? evidenceData.filter(row => !row._summary_row)
      : evidenceData

    const uniqueSuppliers = new Set(
      dataToCount
        .map(row => row.supplier)
        .filter((s): s is string => !!s && s.trim() !== '' && s.toLowerCase() !== 'unknown')
    )
    return Array.from(uniqueSuppliers).sort()
  }

  /**
   * Get all unique commodities as sorted array
   * 
   * @param evidenceData - Array of evidence data rows
   * @param filterSummaryRows - Whether to filter out summary rows (default: true)
   * @returns Sorted array of unique commodity names
   */
  static getUniqueCommodities(evidenceData: EvidenceRow[], filterSummaryRows: boolean = true): string[] {
    const dataToCount = filterSummaryRows
      ? evidenceData.filter(row => !row._summary_row)
      : evidenceData

    const uniqueCommodities = new Set(
      dataToCount
        .map(row => row.commodity)
        .filter((c): c is string => !!c && c.trim() !== '' && c.toLowerCase() !== 'unknown')
    )
    return Array.from(uniqueCommodities).sort()
  }

  /**
   * Filter evidence data to exclude summary rows
   * 
   * @param evidenceData - Array of evidence data rows
   * @returns Evidence data with summary rows removed
   */
  static filterSummaryRows(evidenceData: EvidenceRow[]): EvidenceRow[] {
    return evidenceData.filter(row => !row._summary_row)
  }

  /**
   * Get only summary rows from evidence data
   * 
   * @param evidenceData - Array of evidence data rows
   * @returns Only the summary rows
   */
  static getSummaryRows(evidenceData: EvidenceRow[]): EvidenceRow[] {
    return evidenceData.filter(row => row._summary_row === true)
  }
}
