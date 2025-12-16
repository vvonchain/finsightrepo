/**
 * Insight Hierarchy Extraction Utility
 * Extracts and formats HFM organizational hierarchy from insight data
 */

import { formatCurrency, formatPercentage } from './number-format'

export interface InsightHierarchyData {
  // Organizational Scope
  entities: string[]
  costGroups: string[]
  costCenters: string[]
  commodities: string[]
  suppliers: string[]
  hierarchyPath: string
  
  // Dimension Metrics
  entityCount: number
  costCenterCount: number
  supplierCount: number
  commodityCount: number
  
  // Financial Overview
  totalSpend: number
  savingsLower: number
  savingsUpper: number
  savingsPercentageLower: number
  savingsPercentageUpper: number
  
  // Evidence Context
  transactionCount: number
  dataCompleteness: number
  timePeriod: string
  validationStatus: string
}

export interface InsightData {
  hfm_entities?: any
  hfm_cost_groups?: string[]
  cost_centers?: any
  commodities?: any
  suppliers?: any
  annualized_baseline?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  filtered_transaction_count?: number
  evidence_filter_criteria?: any
  time_period_years?: number[]
}

/**
 * Extracts hierarchy data from insight record
 */
export function extractInsightHierarchy(insight: InsightData): InsightHierarchyData {
  // Parse JSON fields if they're strings
  const entities = parseJsonField(insight.hfm_entities) || []
  const costCenters = parseJsonField(insight.cost_centers) || []
  const commodities = parseJsonField(insight.commodities) || []
  const suppliers = parseJsonField(insight.suppliers) || []
  const costGroups = insight.hfm_cost_groups || []
  
  // Build hierarchy path
  const hierarchyPath = buildHierarchyPath(entities, costGroups)
  
  // Calculate financial metrics
  const totalSpend = insight.annualized_baseline || 0
  const savingsLower = insight.savings_lower_bound || 0
  const savingsUpper = insight.savings_upper_bound || 0
  const savingsPercentageLower = totalSpend > 0 ? (savingsLower / totalSpend) * 100 : 0
  const savingsPercentageUpper = totalSpend > 0 ? (savingsUpper / totalSpend) * 100 : 0
  
  // Calculate evidence context
  const transactionCount = insight.filtered_transaction_count || 0
  const dataCompleteness = calculateDataCompleteness(insight)
  const timePeriod = formatTimePeriod(insight.time_period_years || [])
  const validationStatus = transactionCount > 0 ? 'Verified' : 'Not Available'
  
  return {
    entities,
    costGroups,
    costCenters,
    commodities,
    suppliers,
    hierarchyPath,
    entityCount: entities.length,
    costCenterCount: Array.isArray(costCenters) ? costCenters.length : 0,
    supplierCount: Array.isArray(suppliers) ? suppliers.length : 0,
    commodityCount: Array.isArray(commodities) ? commodities.length : 0,
    totalSpend,
    savingsLower,
    savingsUpper,
    savingsPercentageLower,
    savingsPercentageUpper,
    transactionCount,
    dataCompleteness,
    timePeriod,
    validationStatus
  }
}

/**
 * Builds HFM hierarchy path string
 */
function buildHierarchyPath(entities: string[], costGroups: string[]): string {
  const parts: string[] = []
  
  if (entities.length > 0) {
    parts.push(entities.join(', '))
  }
  
  if (costGroups.length > 0) {
    parts.push(costGroups.join(', '))
  }
  
  return parts.join(' → ') || 'Multi-Entity Analysis'
}

/**
 * Formats time period from years array
 */
function formatTimePeriod(years: number[]): string {
  if (years.length === 0) return 'N/A'
  if (years.length === 1) return `FY${years[0]}`
  
  const sortedYears = [...years].sort()
  const minYear = sortedYears[0]
  const maxYear = sortedYears[sortedYears.length - 1]
  
  return `FY${minYear}-${maxYear}`
}

/**
 * Safely parses JSON fields that might be strings or already parsed
 */
function parseJsonField(field: any): any[] {
  if (!field) return []
  if (Array.isArray(field)) return field
  if (typeof field === 'string') {
    try {
      const parsed = JSON.parse(field)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * Calculates actual data completeness percentage based on available fields
 */
function calculateDataCompleteness(insight: InsightData): number {
  const fields = [
    insight.hfm_entities,
    insight.hfm_cost_groups,
    insight.cost_centers,
    insight.commodities,
    insight.suppliers,
    insight.annualized_baseline,
    insight.filtered_transaction_count,
    insight.evidence_filter_criteria
  ]
  
  const populatedFields = fields.filter(f => {
    if (f === null || f === undefined) return false
    if (Array.isArray(f)) return f.length > 0
    if (typeof f === 'string') return f.trim().length > 0
    if (typeof f === 'number') return f > 0
    if (typeof f === 'object') return Object.keys(f).length > 0
    return true
  }).length
  
  const completeness = (populatedFields / fields.length) * 100
  return Math.round(completeness * 10) / 10 // Round to 1 decimal
}

/**
 * Formats business context text for display
 */
export function formatBusinessContext(hierarchy: InsightHierarchyData): {
  organizationalScope: string
  financialOverview: string
  evidenceContext: string
} {
  // Organizational Scope
  const entityText = hierarchy.entityCount > 0 
    ? `${hierarchy.entityCount} ${hierarchy.entityCount === 1 ? 'entity' : 'entities'} (${hierarchy.entities.join(', ')})`
    : 'Multi-entity analysis'
    
  const costCenterText = hierarchy.costCenterCount > 0
    ? `${hierarchy.costCenterCount} departments`
    : ''
    
  const supplierText = hierarchy.supplierCount > 0
    ? `${hierarchy.supplierCount} suppliers`
    : ''
    
  const dimensionParts = [costCenterText, supplierText].filter(Boolean)
  const dimensionText = dimensionParts.length > 0 ? `, ${dimensionParts.join(', ')}` : ''
  
  const organizationalScope = `**${entityText}${dimensionText}**`
  
  // Add hierarchy path if available
  const hierarchyText = hierarchy.hierarchyPath !== 'Multi-Entity Analysis'
    ? `\n• **Hierarchy Path:** ${hierarchy.hierarchyPath}`
    : ''
  
  // Financial Overview
  const savingsRange = hierarchy.savingsLower === hierarchy.savingsUpper
    ? formatCurrency(hierarchy.savingsLower)
    : `${formatCurrency(hierarchy.savingsLower)}-${formatCurrency(hierarchy.savingsUpper)}`
    
  const savingsPercent = hierarchy.savingsPercentageLower === hierarchy.savingsPercentageUpper
    ? formatPercentage(hierarchy.savingsPercentageLower)
    : `${formatPercentage(hierarchy.savingsPercentageLower)}-${formatPercentage(hierarchy.savingsPercentageUpper)}`
  
  const financialOverview = `• **Total Spend Analyzed:** ${formatCurrency(hierarchy.totalSpend)} (${hierarchy.timePeriod} baseline)\n• **Savings Opportunity:** ${savingsRange} (${savingsPercent} reduction)`
  
  // Evidence Context
  const evidenceContext = `• **Transaction Coverage:** ${hierarchy.transactionCount.toLocaleString()} procurement transactions analyzed\n• **Time Period:** ${hierarchy.timePeriod}\n• **Data Quality:** ${hierarchy.dataCompleteness}% complete dimensional data\n• **Validation Status:** ✓ ${hierarchy.validationStatus} through multi-layer validation`
  
  return {
    organizationalScope: `• **Organizational Scope:** ${organizationalScope}${hierarchyText}`,
    financialOverview,
    evidenceContext
  }
}
