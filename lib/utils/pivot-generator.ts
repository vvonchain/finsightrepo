/**
 * Pivot Table Generator - Intelligent dimension selection and aggregation
 * 
 * This utility analyzes insight context to determine the most relevant pivot dimensions
 * and generates aggregated pivot tables from filtered transaction data.
 */

import { formatCurrency, formatNumber, formatPercentage } from './number-format'

/**
 * Helper function to convert month number to month name
 */
function getMonthName(monthNumber: number | string): string {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]
  const monthIndex = typeof monthNumber === 'string' ? parseInt(monthNumber, 10) : monthNumber
  return monthNames[monthIndex - 1] || 'Unknown Month'
}

export interface Transaction {
  supplier?: string
  commodity?: string
  fiscal_year?: number
  fiscal_quarter?: string
  fiscal_month?: string
  amount?: number
  hfm_cost_group?: string
  hfm_entity?: string
  [key: string]: any
}

export interface PivotRow {
  dimension: string
  transactionCount: number
  totalAmount: number
  percentage: number
  averageTransaction: number
}

export interface PivotTable {
  dimension: string
  label: string
  rows: PivotRow[]
  total: {
    transactionCount: number
    totalAmount: number
  }
}

export type PivotDimension = 'bySupplier' | 'byCommodity' | 'byQuarter' | 'byMonth' | 'byCostCenter' | 'byEntity' | 'byAccount'

interface InsightContext {
  title: string
  category?: string
  insight_filter_type?: string
  evidence_filter_criteria?: any
}

/**
 * Selects validation-focused pivot dimensions based on evidence_filter_criteria
 * Returns max 2 pivots that validate the filtered data
 */
export function selectPivotDimensions(insight: InsightContext): PivotDimension[] {
  const { evidence_filter_criteria } = insight
  
  // If no evidence_filter_criteria, use default
  if (!evidence_filter_criteria || typeof evidence_filter_criteria !== 'object') {
    return ['bySupplier', 'byMonth']
  }
  
  const criteria = evidence_filter_criteria
  
  // Check for multiple suppliers filter
  if (criteria.suppliers && Array.isArray(criteria.suppliers) && criteria.suppliers.length > 1) {
    return ['bySupplier', 'byMonth']
  }
  
  // Check for single supplier filter
  if (criteria.supplier || (criteria.suppliers && Array.isArray(criteria.suppliers) && criteria.suppliers.length === 1)) {
    return ['byMonth', 'byEntity']
  }
  
  // Check for multiple commodities filter
  if (criteria.commodities && Array.isArray(criteria.commodities) && criteria.commodities.length > 1) {
    return ['byCommodity', 'bySupplier']
  }
  
  // Check for single commodity filter
  if (criteria.commodity || (criteria.commodities && Array.isArray(criteria.commodities) && criteria.commodities.length === 1)) {
    return ['bySupplier', 'byQuarter']
  }
  
  // Check for multiple accounts filter
  if (criteria.accounts && Array.isArray(criteria.accounts) && criteria.accounts.length > 1) {
    return ['byAccount', 'bySupplier']
  }
  
  // Check for multiple entities filter
  if (criteria.entities && Array.isArray(criteria.entities) && criteria.entities.length > 1) {
    return ['byEntity', 'byCostCenter']
  }
  
  // Check for multiple cost groups filter
  if (criteria.cost_groups && Array.isArray(criteria.cost_groups) && criteria.cost_groups.length > 1) {
    return ['byCostCenter', 'bySupplier']
  }
  
  // Check for temporal filter (Q4, specific months)
  if (criteria.fiscal_quarter || criteria.fiscal_quarters || criteria.months) {
    return ['byMonth', 'byCostCenter']
  }
  
  // Default: Top 10 Suppliers + Monthly Trend
  return ['bySupplier', 'byMonth']
}

/**
 * Aggregates transactions by supplier
 */
export function aggregateBySupplier(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const supplier = tx.baan_supplier || tx.supplier || tx.Supplier || tx.supplier_name || 'Unknown Supplier'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(supplier)) {
      groups.set(supplier, { count: 0, total: 0 })
    }
    
    const group = groups.get(supplier)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by total amount descending
  rows.sort((a, b) => b.totalAmount - a.totalAmount)
  
  return rows
}

/**
 * Aggregates transactions by commodity
 */
export function aggregateByCommodity(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const commodity = tx.baan_commodity || tx.commodity || tx.Commodity || tx.category || 'Unknown Commodity'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(commodity)) {
      groups.set(commodity, { count: 0, total: 0 })
    }
    
    const group = groups.get(commodity)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by total amount descending
  rows.sort((a, b) => b.totalAmount - a.totalAmount)
  
  return rows
}

/**
 * Aggregates transactions by quarter
 */
export function aggregateByQuarter(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const quarter = tx.baan_quarter || 
      (tx.coupa_fiscal_quarter_number ? `Q${tx.coupa_fiscal_quarter_number}` : null) || 
      tx.fiscal_quarter || 
      tx.Quarter || 
      tx.quarter ||
      'Unknown Quarter'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(quarter)) {
      groups.set(quarter, { count: 0, total: 0 })
    }
    
    const group = groups.get(quarter)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by quarter chronologically
  const quarterOrder = ['Q1', 'Q2', 'Q3', 'Q4']
  rows.sort((a, b) => {
    const aIndex = quarterOrder.findIndex(q => a.dimension.includes(q))
    const bIndex = quarterOrder.findIndex(q => b.dimension.includes(q))
    if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
    return a.dimension.localeCompare(b.dimension)
  })
  
  return rows
}

/**
 * Aggregates transactions by month
 */
export function aggregateByMonth(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const month = (tx.baan_month ? getMonthName(tx.baan_month) : null) ||
      (tx.month ? getMonthName(tx.month) : null) ||
      tx.coupa_fiscal_year_month || 
      tx.fiscal_month || 
      tx.Month || 
      'Unknown Month'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(month)) {
      groups.set(month, { count: 0, total: 0 })
    }
    
    const group = groups.get(month)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by month chronologically
  const monthOrder = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]
  rows.sort((a, b) => {
    const aIndex = monthOrder.findIndex(m => a.dimension.includes(m))
    const bIndex = monthOrder.findIndex(m => b.dimension.includes(m))
    if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
    return a.dimension.localeCompare(b.dimension)
  })
  
  return rows
}

/**
 * Aggregates transactions by cost center
 */
export function aggregateByCostCenter(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const costCenter = tx.coupa_hfm_cost_group || tx.hfm_cost_group || tx.cost_center || tx.cost_group || 'Unknown Cost Center'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(costCenter)) {
      groups.set(costCenter, { count: 0, total: 0 })
    }
    
    const group = groups.get(costCenter)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by total amount descending
  rows.sort((a, b) => b.totalAmount - a.totalAmount)
  
  return rows
}

/**
 * Aggregates transactions by entity
 */
export function aggregateByEntity(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const entity = tx.coupa_hfm_entity || tx.hfm_entity || tx.entity || tx.Entity || 'Unknown Entity'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(entity)) {
      groups.set(entity, { count: 0, total: 0 })
    }
    
    const group = groups.get(entity)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by total amount descending
  rows.sort((a, b) => b.totalAmount - a.totalAmount)
  
  return rows
}

/**
 * Aggregates transactions by account
 */
export function aggregateByAccount(transactions: Transaction[]): PivotRow[] {
  const groups = new Map<string, { count: number; total: number }>()
  
  transactions.forEach(tx => {
    const account = tx.coupa_account || tx.coupa_fim_account || tx.account || tx.Account || tx.fim_account || 'Unknown Account'
    const amount = parseFloat(String(
      tx.reporting_total ||
      tx.coupa_amount || 
      tx.baan_reporting_total || 
      tx.amount || 
      tx.Amount || 
      tx.spend_amount || 
      (tx as any)['Spend Amount'] || 
      0
    ))
    
    // Skip transactions with 0 or invalid amounts
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(account)) {
      groups.set(account, { count: 0, total: 0 })
    }
    
    const group = groups.get(account)!
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows: PivotRow[] = Array.from(groups.entries())
    .map(([dimension, data]) => ({
      dimension,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
      averageTransaction: data.count > 0 ? data.total / data.count : 0
    }))
    .filter(row => row.totalAmount > 0 && row.transactionCount > 0) // Filter out 0 values
  
  // Sort by total amount descending
  rows.sort((a, b) => b.totalAmount - a.totalAmount)
  
  return rows
}

/**
 * Generates a pivot table for a specific dimension
 */
export function generatePivotTable(
  transactions: Transaction[],
  dimension: PivotDimension
): PivotTable {
  let rows: PivotRow[] = []
  let label = ''
  
  switch (dimension) {
    case 'bySupplier':
      rows = aggregateBySupplier(transactions)
      label = 'Top 10 Suppliers'
      break
    case 'byCommodity':
      rows = aggregateByCommodity(transactions)
      label = 'Spend by Commodity'
      break
    case 'byQuarter':
      rows = aggregateByQuarter(transactions)
      label = 'Quarterly Trend'
      break
    case 'byMonth':
      rows = aggregateByMonth(transactions)
      label = 'Monthly Trend'
      break
    case 'byCostCenter':
      rows = aggregateByCostCenter(transactions)
      label = 'Spend by Cost Center'
      break
    case 'byEntity':
      rows = aggregateByEntity(transactions)
      label = 'Spend by Entity'
      break
    case 'byAccount':
      rows = aggregateByAccount(transactions)
      label = 'Spend by Account'
      break
  }
  
  const total = {
    transactionCount: rows.reduce((sum, row) => sum + row.transactionCount, 0),
    totalAmount: rows.reduce((sum, row) => sum + row.totalAmount, 0)
  }
  
  return {
    dimension,
    label,
    rows,
    total
  }
}

/**
 * Generates all relevant pivot tables for an insight
 */
export function generatePivotTables(
  transactions: Transaction[],
  insightContext: InsightContext
): PivotTable[] {
  if (!transactions || transactions.length === 0) {
    return []
  }
  
  const dimensions = selectPivotDimensions(insightContext)
  
  return dimensions.map(dimension => generatePivotTable(transactions, dimension))
}
