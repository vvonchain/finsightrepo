/**
 * Pivot Table Generators
 * Generates strategic pivot tables from evidence transaction data
 */

import Papa from 'papaparse'

export interface EvidenceTransaction {
  p2p_transaction_id: string
  supplier: string
  commodity: string
  fiscal_year: number
  fiscal_quarter: number
  fiscal_month: number
  fiscal_day: string
  amount_yearly: number
  amount_quarterly: number
  amount_monthly: number
  hfm_entity: string
  hfm_cost_group: string
  fim_account?: string
  cost_center?: string
  payment_terms?: string
  data_source: string
}

export interface PivotRow {
  [key: string]: string | number
}

export interface PivotTable {
  headers: string[]
  rows: PivotRow[]
  totalRow: PivotRow
  totalLabel: string
}

/**
 * Generate Yearly Pivot Table
 */
export function generateYearlyPivot(transactions: EvidenceTransaction[]): PivotTable {
  const yearlyData = new Map<number, { total: number, count: number }>()
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_yearly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const existing = yearlyData.get(tx.fiscal_year) || { total: 0, count: 0 }
    yearlyData.set(tx.fiscal_year, {
      total: existing.total + amount,
      count: existing.count + 1
    })
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_yearly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = []
  let grandTotal = 0
  let grandCount = 0
  
  Array.from(yearlyData.entries())
    .sort((a, b) => a[0] - b[0])
    .forEach(([year, data]) => {
      rows.push({
        fiscal_year: year,
        total_spend: data.total,
        transaction_count: data.count,
        avg_transaction: data.total / data.count
      })
      grandTotal += data.total
      grandCount += data.count
    })
  
  return {
    headers: ['Fiscal Year', 'Total Spend', 'Transaction Count', 'Avg Transaction'],
    rows,
    totalRow: {
      fiscal_year: '═══ GRAND TOTAL ═══',
      total_spend: grandTotal,
      transaction_count: grandCount,
      avg_transaction: grandTotal / grandCount
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate Supplier Pivot Table (Top 20)
 */
export function generateSupplierPivot(transactions: EvidenceTransaction[]): PivotTable {
  const supplierData = new Map<string, { total: number, count: number }>()
  let grandTotal = 0
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_yearly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const existing = supplierData.get(tx.supplier) || { total: 0, count: 0 }
    supplierData.set(tx.supplier, {
      total: existing.total + amount,
      count: existing.count + 1
    })
    grandTotal += amount
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_yearly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = Array.from(supplierData.entries())
    .map(([supplier, data]) => ({
      supplier_name: supplier,
      total_spend: data.total,
      transaction_count: data.count,
      pct_of_total: (data.total / grandTotal) * 100
    }))
    .sort((a, b) => (b.total_spend as number) - (a.total_spend as number))
    .slice(0, 20)
  
  const totalSpend = rows.reduce((sum, row) => sum + (row.total_spend as number), 0)
  const totalCount = rows.reduce((sum, row) => sum + (row.transaction_count as number), 0)
  
  return {
    headers: ['Supplier Name', 'Total Spend', 'Transaction Count', '% of Total'],
    rows,
    totalRow: {
      supplier_name: '═══ GRAND TOTAL (Top 20) ═══',
      total_spend: totalSpend,
      transaction_count: totalCount,
      pct_of_total: (totalSpend / grandTotal) * 100
    },
    totalLabel: 'Top 20 Total'
  }
}

/**
 * Generate Commodity Pivot Table
 */
export function generateCommodityPivot(transactions: EvidenceTransaction[]): PivotTable {
  const commodityData = new Map<string, { total: number, count: number }>()
  let grandTotal = 0
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_yearly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const existing = commodityData.get(tx.commodity) || { total: 0, count: 0 }
    commodityData.set(tx.commodity, {
      total: existing.total + amount,
      count: existing.count + 1
    })
    grandTotal += amount
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_yearly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = Array.from(commodityData.entries())
    .map(([commodity, data]) => ({
      commodity: commodity,
      total_spend: data.total,
      transaction_count: data.count,
      pct_of_total: (data.total / grandTotal) * 100
    }))
    .sort((a, b) => (b.total_spend as number) - (a.total_spend as number))
  
  const totalSpend = rows.reduce((sum, row) => sum + (row.total_spend as number), 0)
  const totalCount = rows.reduce((sum, row) => sum + (row.transaction_count as number), 0)
  
  return {
    headers: ['Commodity', 'Total Spend', 'Transaction Count', '% of Total'],
    rows,
    totalRow: {
      commodity: '═══ GRAND TOTAL ═══',
      total_spend: totalSpend,
      transaction_count: totalCount,
      pct_of_total: 100
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate Cost Group Pivot Table
 */
export function generateCostGroupPivot(transactions: EvidenceTransaction[]): PivotTable {
  const costGroupData = new Map<string, { total: number, count: number }>()
  let grandTotal = 0
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_yearly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const existing = costGroupData.get(tx.hfm_cost_group) || { total: 0, count: 0 }
    costGroupData.set(tx.hfm_cost_group, {
      total: existing.total + amount,
      count: existing.count + 1
    })
    grandTotal += amount
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_yearly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = Array.from(costGroupData.entries())
    .map(([costGroup, data]) => ({
      cost_group: costGroup,
      total_spend: data.total,
      transaction_count: data.count,
      pct_of_total: (data.total / grandTotal) * 100
    }))
    .sort((a, b) => (b.total_spend as number) - (a.total_spend as number))
  
  const totalSpend = rows.reduce((sum, row) => sum + (row.total_spend as number), 0)
  const totalCount = rows.reduce((sum, row) => sum + (row.transaction_count as number), 0)
  
  return {
    headers: ['Cost Group', 'Total Spend', 'Transaction Count', '% of Total'],
    rows,
    totalRow: {
      cost_group: '═══ GRAND TOTAL ═══',
      total_spend: totalSpend,
      transaction_count: totalCount,
      pct_of_total: 100
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate Quarterly Pivot Table
 */
export function generateQuarterlyPivot(transactions: EvidenceTransaction[]): PivotTable {
  const quarterlyData = new Map<string, { total: number, count: number }>()
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_quarterly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const key = `FY${tx.fiscal_year} Q${tx.fiscal_quarter}`
    const existing = quarterlyData.get(key) || { total: 0, count: 0 }
    quarterlyData.set(key, {
      total: existing.total + amount,
      count: existing.count + 1
    })
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_quarterly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = []
  let grandTotal = 0
  let grandCount = 0
  
  Array.from(quarterlyData.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([quarter, data]) => {
      rows.push({
        fiscal_quarter: quarter,
        total_spend: data.total,
        transaction_count: data.count,
        avg_transaction: data.total / data.count
      })
      grandTotal += data.total
      grandCount += data.count
    })
  
  return {
    headers: ['Fiscal Quarter', 'Total Spend', 'Transaction Count', 'Avg Transaction'],
    rows,
    totalRow: {
      fiscal_quarter: '═══ GRAND TOTAL ═══',
      total_spend: grandTotal,
      transaction_count: grandCount,
      avg_transaction: grandTotal / grandCount
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate Monthly Pivot Table
 */
export function generateMonthlyPivot(transactions: EvidenceTransaction[]): PivotTable {
  const monthlyData = new Map<string, { total: number, count: number }>()
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_monthly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const key = `${monthNames[tx.fiscal_month - 1]} ${tx.fiscal_year}`
    const existing = monthlyData.get(key) || { total: 0, count: 0 }
    monthlyData.set(key, {
      total: existing.total + amount,
      count: existing.count + 1
    })
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_monthly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = []
  let grandTotal = 0
  let grandCount = 0
  
  Array.from(monthlyData.entries())
    .sort((a, b) => {
      const [aMonth, aYear] = a[0].split(' ')
      const [bMonth, bYear] = b[0].split(' ')
      if (aYear !== bYear) return parseInt(aYear) - parseInt(bYear)
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      return monthNames.indexOf(aMonth) - monthNames.indexOf(bMonth)
    })
    .forEach(([month, data]) => {
      rows.push({
        fiscal_month: month,
        total_spend: data.total,
        transaction_count: data.count,
        avg_transaction: data.total / data.count
      })
      grandTotal += data.total
      grandCount += data.count
    })
  
  return {
    headers: ['Fiscal Month', 'Total Spend', 'Transaction Count', 'Avg Transaction'],
    rows,
    totalRow: {
      fiscal_month: '═══ GRAND TOTAL ═══',
      total_spend: grandTotal,
      transaction_count: grandCount,
      avg_transaction: grandTotal / grandCount
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate Payment Terms Pivot Table
 */
export function generatePaymentTermsPivot(transactions: EvidenceTransaction[]): PivotTable {
  const termsData = new Map<string, { total: number, count: number }>()
  let grandTotal = 0
  const invalidRows: string[] = []
  
  transactions.forEach(tx => {
    const amount = parseFloat(String(tx.amount_yearly))
    if (isNaN(amount)) {
      invalidRows.push(tx.p2p_transaction_id || 'unknown')
      return
    }
    const terms = tx.payment_terms || 'Not Specified'
    const existing = termsData.get(terms) || { total: 0, count: 0 }
    termsData.set(terms, {
      total: existing.total + amount,
      count: existing.count + 1
    })
    grandTotal += amount
  })
  
  // FAIL-FAST: Throw error if any invalid amounts found
  if (invalidRows.length > 0) {
    throw new Error(`Pivot generation failed: ${invalidRows.length} transactions have invalid amount_yearly. Invalid invoices: ${invalidRows.slice(0, 5).join(', ')}`)
  }
  
  const rows: PivotRow[] = Array.from(termsData.entries())
    .map(([terms, data]) => ({
      payment_terms: terms,
      total_spend: data.total,
      transaction_count: data.count,
      pct_of_total: (data.total / grandTotal) * 100,
      potential_discount: terms.includes('2%') ? data.total * 0.02 : 0
    }))
    .sort((a, b) => (b.total_spend as number) - (a.total_spend as number))
  
  const totalSpend = rows.reduce((sum, row) => sum + (row.total_spend as number), 0)
  const totalCount = rows.reduce((sum, row) => sum + (row.transaction_count as number), 0)
  const totalDiscount = rows.reduce((sum, row) => sum + (row.potential_discount as number), 0)
  
  return {
    headers: ['Payment Terms', 'Total Spend', 'Transaction Count', '% of Total', 'Potential Discount (2%)'],
    rows,
    totalRow: {
      payment_terms: '═══ GRAND TOTAL ═══',
      total_spend: totalSpend,
      transaction_count: totalCount,
      pct_of_total: 100,
      potential_discount: totalDiscount
    },
    totalLabel: 'Grand Total'
  }
}

/**
 * Generate pivot table based on type
 */
export function generatePivot(
  type: 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms',
  transactions: EvidenceTransaction[]
): PivotTable {
  switch (type) {
    case 'yearly':
      return generateYearlyPivot(transactions)
    case 'supplier':
      return generateSupplierPivot(transactions)
    case 'commodity':
      return generateCommodityPivot(transactions)
    case 'cost_group':
      return generateCostGroupPivot(transactions)
    case 'quarterly':
      return generateQuarterlyPivot(transactions)
    case 'monthly':
      return generateMonthlyPivot(transactions)
    case 'payment_terms':
      return generatePaymentTermsPivot(transactions)
    default:
      throw new Error(`Unknown pivot type: ${type}`)
  }
}

/**
 * Convert pivot table to CSV format using PapaParse for robust encoding
 */
export function pivotToCSV(pivot: PivotTable): string {
  // Combine data rows and total row
  const allRows = [...pivot.rows, pivot.totalRow]
  
  // Convert to proper CSV format with PapaParse
  return Papa.unparse(allRows, {
    quotes: true,
    header: true
  })
}

/**
 * Generate both strategic pivot tables as CSV strings
 */
export async function generatePivotTables(
  transactions: any[],
  strategicPivots: {
    pivot1: { type: 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms', rationale: string }
    pivot2: { type: 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms', rationale: string }
  }
): Promise<{ pivot1Csv: string; pivot2Csv: string }> {
  // Generate first pivot
  const pivot1Table = generatePivot(strategicPivots.pivot1.type, transactions)
  const pivot1Csv = pivotToCSV(pivot1Table)
  
  // Generate second pivot
  const pivot2Table = generatePivot(strategicPivots.pivot2.type, transactions)
  const pivot2Csv = pivotToCSV(pivot2Table)
  
  return { pivot1Csv, pivot2Csv }
}

/**
 * Generate pivot from SQL results and return as array of rows
 * Used by EvidenceGenerator for predefined SQL queries
 */
export function generatePivotFromSQL(
  transactions: any[],
  pivotType: string
): PivotRow[] | null {
  if (!transactions || transactions.length === 0) {
    return null
  }
  
  try {
    const normalizedType = pivotType as 'yearly' | 'supplier' | 'commodity' | 'cost_group' | 'quarterly' | 'monthly' | 'payment_terms'
    const pivotTable = generatePivot(normalizedType, transactions)
    
    // Return rows including the grand total
    return [...pivotTable.rows, pivotTable.totalRow]
  } catch (error) {
    console.error(`[generatePivotFromSQL] Error generating ${pivotType} pivot:`, error)
    return null
  }
}
