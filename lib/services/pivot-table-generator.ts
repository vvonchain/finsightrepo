import { Database } from '../database'
import { COMMODITY_GROUPS, getCommodityGroup, groupCommodities } from '../config/commodity-grouping'

export interface PivotTableFilters {
  suppliers?: string[]
  commodities?: string[]
  categories?: string[]
  year?: number
  years?: number[]
  quarter?: string
  quarters?: string[]
  month?: number
  months?: number[]
  costCenters?: string[]
  locations?: string[]
  minAmount?: number
  maxAmount?: number
  startDate?: string
  endDate?: string
}

export interface PivotTableResult {
  headers: string[]
  rows: any[][]
  grandTotal: number
  validationStatus: 'MATCH' | 'MISMATCH'
  expectedBaseline: number
}

export class PivotTableGenerator {
  
  /**
   * Generate Year-Quarter Pivot from evidence data (in-memory aggregation)
   * Use this when evidence_data_json is already available to avoid re-querying
   */
  generateYearQuarterPivotFromData(
    evidenceData: any[],
    expectedBaseline: number
  ): PivotTableResult {
    // Group by year and quarter
    const yearQuarterMap = new Map<string, Map<string, number>>()
    
    for (const record of evidenceData) {
      if (record._summary_row) continue
      
      const year = String(record.year || record.Year || '')
      const quarter = String(record.quarter || record.Quarter || '')
      const amount = parseFloat(record.reporting_total || record.total || record.amount || 0)
      
      // Skip invalid records (missing data or NaN amounts)
      if (!year || !quarter || isNaN(amount) || amount === 0) continue
      
      if (!yearQuarterMap.has(year)) {
        yearQuarterMap.set(year, new Map())
      }
      
      const quarterMap = yearQuarterMap.get(year)!
      const normalizedQuarter = quarter.replace(/[^1-4]/g, '') // Extract just the number
      
      if (normalizedQuarter >= '1' && normalizedQuarter <= '4') {
        const current = quarterMap.get(normalizedQuarter) || 0
        quarterMap.set(normalizedQuarter, current + amount)
      }
    }
    
    // Build rows
    const rows: any[][] = []
    const sortedYears = Array.from(yearQuarterMap.keys()).sort()
    
    for (const year of sortedYears) {
      const quarterMap = yearQuarterMap.get(year)!
      const q1 = quarterMap.get('1') || 0
      const q2 = quarterMap.get('2') || 0
      const q3 = quarterMap.get('3') || 0
      const q4 = quarterMap.get('4') || 0
      const yearTotal = q1 + q2 + q3 + q4
      
      rows.push([year, q1, q2, q3, q4])
    }
    
    // Calculate grand total (sum all quarters from all rows)
    const grandTotal = rows.reduce((sum, row) => sum + row[1] + row[2] + row[3] + row[4], 0)
    
    // Validation with 2% tolerance (baseline is already total across all years)
    const tolerance = Math.max(expectedBaseline * 0.02, 100)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= tolerance ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Year', 'Q1', 'Q2', 'Q3', 'Q4'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Year-Quarter Pivot Table (database query version)
   * Returns rows with columns: [Year, Q1, Q2, Q3, Q4, Year Total]
   */
  async generateYearQuarterPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    const query = `
      WITH quarterly_data AS (
        SELECT 
          year,
          CASE 
            WHEN quarter IN ('Q1', '1') THEN 1
            WHEN quarter IN ('Q2', '2') THEN 2
            WHEN quarter IN ('Q3', '3') THEN 3
            WHEN quarter IN ('Q4', '4') THEN 4
            ELSE NULL
          END as quarter_num,
          SUM(reporting_total::numeric) as total_spend
        FROM baanspending
        ${whereClause}
        GROUP BY year, quarter_num
      ),
      pivoted AS (
        SELECT
          year,
          COALESCE(SUM(CASE WHEN quarter_num = 1 THEN total_spend ELSE 0 END), 0) as q1,
          COALESCE(SUM(CASE WHEN quarter_num = 2 THEN total_spend ELSE 0 END), 0) as q2,
          COALESCE(SUM(CASE WHEN quarter_num = 3 THEN total_spend ELSE 0 END), 0) as q3,
          COALESCE(SUM(CASE WHEN quarter_num = 4 THEN total_spend ELSE 0 END), 0) as q4
        FROM quarterly_data
        WHERE quarter_num IS NOT NULL
        GROUP BY year
        ORDER BY year
      )
      SELECT 
        year,
        q1,
        q2,
        q3,
        q4,
        (q1 + q2 + q3 + q4) as year_total
      FROM pivoted
      ORDER BY year
    `
    
    const result = await Database.query(query, params)
    const rows: any[][] = result.rows.map(row => [
      row.year,
      parseFloat(row.q1),
      parseFloat(row.q2),
      parseFloat(row.q3),
      parseFloat(row.q4)
    ])
    
    // Calculate grand totals (sum all quarters from all rows)
    const grandTotals = rows.reduce(
      (acc, row) => {
        acc[0] = 'Grand Total'
        acc[1] += row[1]
        acc[2] += row[2]
        acc[3] += row[3]
        acc[4] += row[4]
        return acc
      },
      ['Grand Total', 0, 0, 0, 0]
    )
    
    // Don't add Grand Total row to keep tables clean
    // rows.push(grandTotals)
    
    const grandTotal = parseFloat(grandTotals[1] as string) + parseFloat(grandTotals[2] as string) + parseFloat(grandTotals[3] as string) + parseFloat(grandTotals[4] as string)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Year', 'Q1', 'Q2', 'Q3', 'Q4'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Category Group Pivot from evidence data (in-memory aggregation)
   */
  generateCategoryGroupPivotFromData(
    evidenceData: any[],
    expectedBaseline: number
  ): PivotTableResult {
    // Group by commodity
    const commodityMap = new Map<string, { spend: number, count: number }>()
    
    for (const record of evidenceData) {
      if (record._summary_row) continue
      
      const commodity = String(record.commodity || record.Commodity || '')
      const amount = parseFloat(record.reporting_total || record.total || record.amount || 0)
      
      // Skip invalid records (missing commodity or NaN amounts)
      if (!commodity || isNaN(amount) || amount === 0) continue
      
      const current = commodityMap.get(commodity) || { spend: 0, count: 0 }
      commodityMap.set(commodity, {
        spend: current.spend + amount,
        count: current.count + 1
      })
    }
    
    // Calculate total for percentages
    const totalSpend = Array.from(commodityMap.values()).reduce((sum, v) => sum + v.spend, 0)
    
    // Group commodities
    const commodityData = Array.from(commodityMap.entries()).map(([commodity, data]) => ({
      commodity,
      spend: data.spend,
      transactionCount: data.count
    }))
    
    const groupedData = groupCommodities(commodityData, totalSpend)
    
    // Build rows
    const rows: any[][] = []
    for (const group of groupedData) {
      const commodityList = group.commodities.map(c => c.commodity).join(', ')
      rows.push([
        group.groupName,
        commodityList,
        group.subtotalSpend,
        group.subtotalTransactions,
        group.percentOfTotal
      ])
    }
    
    const grandTotal = rows.reduce((sum, row) => sum + row[2], 0)
    
    // Use 2% tolerance for validation (accommodates rounding and multi-year data)
    const tolerance = Math.max(expectedBaseline * 0.02, 100)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= tolerance ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Group Name', 'Commodities', 'Spend', 'Transactions', '% of Total'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Category Group Pivot Table (database query version)
   * Uses commodity-grouping.ts to group commodities
   * Returns rows with: [Group Name, Commodities, Spend, Transactions, % of Total]
   */
  async generateCategoryGroupPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    // Get all commodity data
    const query = `
      SELECT 
        commodity,
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      ${whereClause}
      GROUP BY commodity
      ORDER BY total_spend DESC
    `
    
    const result = await Database.query(query, params)
    
    // Calculate total spend for percentage calculations
    const totalSpend = result.rows.reduce((sum, row) => sum + parseFloat(row.total_spend), 0)
    
    // Group commodities using the grouping service
    const commodityData = result.rows.map(row => ({
      commodity: row.commodity,
      spend: parseFloat(row.total_spend),
      transactionCount: parseInt(row.transaction_count)
    }))
    
    const groupedData = groupCommodities(commodityData, totalSpend)
    
    // Build rows
    const rows: any[][] = []
    
    for (const group of groupedData) {
      // Add group header row
      const commodityList = group.commodities.map(c => c.commodity).join(', ')
      rows.push([
        group.groupName,
        commodityList,
        group.subtotalSpend,
        group.subtotalTransactions,
        group.percentOfTotal
      ])
    }
    
    // Add grand total row
    const grandTotal = rows.reduce((sum, row) => sum + row[2], 0)
    const totalTransactions = rows.reduce((sum, row) => sum + row[3], 0)
    
    // Don't add Grand Total row to keep tables clean
    // rows.push([
    //   'Grand Total',
    //   '',
    //   grandTotal,
    //   totalTransactions,
    //   100.0
    // ])
    
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Group Name', 'Commodities', 'Spend', 'Transactions', '% of Total'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Supplier Pivot from evidence data (in-memory aggregation)
   */
  generateSupplierPivotFromData(
    evidenceData: any[],
    expectedBaseline: number
  ): PivotTableResult {
    // Group by supplier
    const supplierMap = new Map<string, { spend: number, count: number }>()
    
    for (const record of evidenceData) {
      if (record._summary_row) continue
      
      const supplier = String(record.supplier || record.Supplier || '')
      const amount = parseFloat(record.reporting_total || record.total || record.amount || 0)
      
      // Skip invalid records (missing supplier or NaN amounts)
      if (!supplier || isNaN(amount) || amount === 0) continue
      
      const current = supplierMap.get(supplier) || { spend: 0, count: 0 }
      supplierMap.set(supplier, {
        spend: current.spend + amount,
        count: current.count + 1
      })
    }
    
    // Sort by spend and get top 20
    const sortedSuppliers = Array.from(supplierMap.entries())
      .sort((a, b) => b[1].spend - a[1].spend)
    
    const top20 = sortedSuppliers.slice(0, 20)
    const others = sortedSuppliers.slice(20)
    
    // Build rows
    const rows: any[][] = top20.map(([supplier, data]) => [
      supplier,
      data.spend,
      data.count,
      data.count > 0 ? data.spend / data.count : 0
    ])
    
    // Add "Others" row if applicable
    if (others.length > 0) {
      const othersSpend = others.reduce((sum, [_, data]) => sum + data.spend, 0)
      const othersCount = others.reduce((sum, [_, data]) => sum + data.count, 0)
      rows.push([
        'Others',
        othersSpend,
        othersCount,
        othersCount > 0 ? othersSpend / othersCount : 0
      ])
    }
    
    const grandTotal = rows.reduce((sum, row) => sum + row[1], 0)
    
    // Use 2% tolerance for validation
    const tolerance = Math.max(expectedBaseline * 0.02, 100)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= tolerance ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Supplier', 'Spend', 'Transactions', 'Avg Invoice'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Supplier Pivot Table (database query version)
   * Returns top 20 suppliers with [Supplier, Spend, Transactions, Avg Invoice]
   * Includes "Others" row for remaining suppliers
   */
  async generateSupplierPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    // Get top 20 suppliers
    const top20Query = `
      SELECT 
        supplier,
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count,
        AVG(reporting_total::numeric) as avg_invoice
      FROM baanspending
      ${whereClause}
      GROUP BY supplier
      ORDER BY total_spend DESC
      LIMIT 20
    `
    
    const top20Result = await Database.query(top20Query, params)
    
    // Get totals for "Others"
    const top20Suppliers = top20Result.rows.map(r => r.supplier)
    const { whereClause: othersWhere, params: othersParams } = this.buildWhereClause({
      ...filters,
      excludeSuppliers: top20Suppliers
    })
    
    const othersQuery = `
      SELECT 
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count,
        AVG(reporting_total::numeric) as avg_invoice
      FROM baanspending
      ${othersWhere}
      ${top20Suppliers.length > 0 ? `AND supplier NOT IN (${top20Suppliers.map((_, i) => `$${othersParams.length + i + 1}`).join(',')})` : ''}
    `
    
    const othersResult = await Database.query(
      othersQuery, 
      [...othersParams, ...top20Suppliers]
    )
    
    // Build rows
    const rows: any[][] = top20Result.rows.map(row => [
      row.supplier,
      parseFloat(row.total_spend),
      parseInt(row.transaction_count),
      parseFloat(row.avg_invoice)
    ])
    
    // Add "Others" row if applicable
    if (othersResult.rows[0] && parseFloat(othersResult.rows[0].total_spend || 0) > 0) {
      rows.push([
        'Others',
        parseFloat(othersResult.rows[0].total_spend),
        parseInt(othersResult.rows[0].transaction_count || 0),
        parseFloat(othersResult.rows[0].avg_invoice || 0)
      ])
    }
    
    // Calculate grand total but don't add row to keep tables clean
    const grandTotal = rows.reduce((sum, row) => sum + row[1], 0)
    const totalTransactions = rows.reduce((sum, row) => sum + row[2], 0)
    const avgInvoice = totalTransactions > 0 ? grandTotal / totalTransactions : 0
    
    // Don't add Grand Total row
    // rows.push([
    //   'Grand Total',
    //   grandTotal,
    //   totalTransactions,
    //   avgInvoice
    // ])
    
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Supplier', 'Spend', 'Transactions', 'Avg Invoice'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Cost Center Pivot Table
   * Groups by chart_of_accounts
   * Returns rows with: [Cost Center, Spend, Transactions]
   */
  async generateCostCenterPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    const query = `
      SELECT 
        COALESCE(chart_of_accounts, 'Unassigned') as cost_center,
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      ${whereClause}
      GROUP BY chart_of_accounts
      ORDER BY total_spend DESC
    `
    
    const result = await Database.query(query, params)
    
    const rows: any[][] = result.rows.map(row => [
      row.cost_center,
      parseFloat(row.total_spend),
      parseInt(row.transaction_count)
    ])
    
    // Calculate grand total but don't add row to keep tables clean
    const grandTotal = rows.reduce((sum, row) => sum + row[1], 0)
    const totalTransactions = rows.reduce((sum, row) => sum + row[2], 0)
    
    // Don't add Grand Total row
    // rows.push([
    //   'Grand Total',
    //   grandTotal,
    //   totalTransactions
    // ])
    
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Cost Center', 'Spend', 'Transactions'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Commodity Pivot from evidence data (in-memory aggregation)
   */
  generateCommodityPivotFromData(
    evidenceData: any[],
    expectedBaseline: number
  ): PivotTableResult {
    // Group by commodity
    const commodityMap = new Map<string, { spend: number, count: number }>()
    
    for (const record of evidenceData) {
      if (record._summary_row) continue
      
      const commodity = String(record.commodity || record.Commodity || '')
      const amount = parseFloat(record.reporting_total || record.total || record.amount || 0)
      
      // Skip invalid records (missing commodity or NaN amounts)
      if (!commodity || isNaN(amount) || amount === 0) continue
      
      const current = commodityMap.get(commodity) || { spend: 0, count: 0 }
      commodityMap.set(commodity, {
        spend: current.spend + amount,
        count: current.count + 1
      })
    }
    
    // Group by category
    const commoditiesByGroup = new Map<string, any[]>()
    
    for (const [commodity, data] of commodityMap.entries()) {
      const group = getCommodityGroup(commodity)
      const groupName = group ? group.groupName : 'Other'
      
      if (!commoditiesByGroup.has(groupName)) {
        commoditiesByGroup.set(groupName, [])
      }
      
      commoditiesByGroup.get(groupName)!.push({
        commodity,
        spend: data.spend,
        transactions: data.count
      })
    }
    
    // Build rows
    const rows: any[][] = []
    const sortedGroups = Array.from(commoditiesByGroup.entries())
      .map(([groupName, commodities]) => ({
        groupName,
        commodities,
        totalSpend: commodities.reduce((sum, c) => sum + c.spend, 0)
      }))
      .sort((a, b) => b.totalSpend - a.totalSpend)
    
    for (const { groupName, commodities } of sortedGroups) {
      for (const commodity of commodities) {
        rows.push([
          groupName,
          commodity.commodity,
          commodity.spend,
          commodity.transactions
        ])
      }
      
      const groupTotal = commodities.reduce((sum, c) => sum + c.spend, 0)
      const groupTransactions = commodities.reduce((sum, c) => sum + c.transactions, 0)
      rows.push([
        `${groupName} Subtotal`,
        '',
        groupTotal,
        groupTransactions
      ])
    }
    
    const grandTotal = rows
      .filter(row => !row[0].includes('Subtotal'))
      .reduce((sum, row) => sum + row[2], 0)
    
    // Use 2% tolerance for validation
    const tolerance = Math.max(expectedBaseline * 0.02, 100)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= tolerance ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Group', 'Commodity', 'Spend', 'Transactions'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Commodity Pivot Table (database query version)
   * Shows individual commodities with spend, grouped by category
   */
  async generateCommodityPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    const query = `
      SELECT 
        commodity,
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      ${whereClause}
      GROUP BY commodity
      ORDER BY total_spend DESC
    `
    
    const result = await Database.query(query, params)
    
    // Group commodities by category
    const commoditiesByGroup = new Map<string, any[]>()
    
    for (const row of result.rows) {
      const group = getCommodityGroup(row.commodity)
      const groupName = group ? group.groupName : 'Other'
      
      if (!commoditiesByGroup.has(groupName)) {
        commoditiesByGroup.set(groupName, [])
      }
      
      commoditiesByGroup.get(groupName)!.push({
        commodity: row.commodity,
        spend: parseFloat(row.total_spend),
        transactions: parseInt(row.transaction_count)
      })
    }
    
    // Build rows with group separators
    const rows: any[][] = []
    
    // Sort groups by total spend
    const sortedGroups = Array.from(commoditiesByGroup.entries())
      .map(([groupName, commodities]) => ({
        groupName,
        commodities,
        totalSpend: commodities.reduce((sum, c) => sum + c.spend, 0)
      }))
      .sort((a, b) => b.totalSpend - a.totalSpend)
    
    for (const { groupName, commodities } of sortedGroups) {
      // Add commodities in this group
      for (const commodity of commodities) {
        rows.push([
          groupName,
          commodity.commodity,
          commodity.spend,
          commodity.transactions
        ])
      }
      
      // Add subtotal row for group
      const groupTotal = commodities.reduce((sum, c) => sum + c.spend, 0)
      const groupTransactions = commodities.reduce((sum, c) => sum + c.transactions, 0)
      rows.push([
        `${groupName} Subtotal`,
        '',
        groupTotal,
        groupTransactions
      ])
    }
    
    // Calculate grand total but don't add row to keep tables clean
    const grandTotal = rows
      .filter(row => !row[0].includes('Subtotal'))
      .reduce((sum, row) => sum + row[2], 0)
    const totalTransactions = rows
      .filter(row => !row[0].includes('Subtotal'))
      .reduce((sum, row) => sum + row[3], 0)
    
    // Don't add Grand Total row
    // rows.push([
    //   'Grand Total',
    //   '',
    //   grandTotal,
    //   totalTransactions
    // ])
    
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Group', 'Commodity', 'Spend', 'Transactions'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Location Pivot Table
   * Groups by po_ship_to_city (location field)
   * Returns rows with: [Location, Spend, Transactions]
   */
  async generateLocationPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    const query = `
      SELECT 
        COALESCE(po_ship_to_city, 'Unknown Location') as location,
        SUM(reporting_total::numeric) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      ${whereClause}
      GROUP BY po_ship_to_city
      ORDER BY total_spend DESC
    `
    
    const result = await Database.query(query, params)
    
    const rows: any[][] = result.rows.map(row => [
      row.location,
      parseFloat(row.total_spend),
      parseInt(row.transaction_count)
    ])
    
    // Calculate grand total but don't add row to keep tables clean
    const grandTotal = rows.reduce((sum, row) => sum + row[1], 0)
    const totalTransactions = rows.reduce((sum, row) => sum + row[2], 0)
    
    // Don't add Grand Total row
    // rows.push([
    //   'Grand Total',
    //   grandTotal,
    //   totalTransactions
    // ])
    
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Location', 'Spend', 'Transactions'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Generate Monthly Trend Pivot Table
   * Shows monthly spend trends across years
   * Returns rows with: [Year, Jan, Feb, Mar, ..., Dec, Year Total]
   */
  async generateMonthlyTrendPivot(
    filters: PivotTableFilters,
    expectedBaseline: number
  ): Promise<PivotTableResult> {
    const { whereClause, params } = this.buildWhereClause(filters)
    
    const query = `
      WITH monthly_data AS (
        SELECT 
          year,
          month,
          SUM(reporting_total::numeric) as total_spend
        FROM baanspending
        ${whereClause}
        GROUP BY year, month
      ),
      pivoted AS (
        SELECT
          year,
          COALESCE(SUM(CASE WHEN month = 1 THEN total_spend ELSE 0 END), 0) as jan,
          COALESCE(SUM(CASE WHEN month = 2 THEN total_spend ELSE 0 END), 0) as feb,
          COALESCE(SUM(CASE WHEN month = 3 THEN total_spend ELSE 0 END), 0) as mar,
          COALESCE(SUM(CASE WHEN month = 4 THEN total_spend ELSE 0 END), 0) as apr,
          COALESCE(SUM(CASE WHEN month = 5 THEN total_spend ELSE 0 END), 0) as may,
          COALESCE(SUM(CASE WHEN month = 6 THEN total_spend ELSE 0 END), 0) as jun,
          COALESCE(SUM(CASE WHEN month = 7 THEN total_spend ELSE 0 END), 0) as jul,
          COALESCE(SUM(CASE WHEN month = 8 THEN total_spend ELSE 0 END), 0) as aug,
          COALESCE(SUM(CASE WHEN month = 9 THEN total_spend ELSE 0 END), 0) as sep,
          COALESCE(SUM(CASE WHEN month = 10 THEN total_spend ELSE 0 END), 0) as oct,
          COALESCE(SUM(CASE WHEN month = 11 THEN total_spend ELSE 0 END), 0) as nov,
          COALESCE(SUM(CASE WHEN month = 12 THEN total_spend ELSE 0 END), 0) as dec
        FROM monthly_data
        GROUP BY year
        ORDER BY year
      )
      SELECT 
        year,
        jan, feb, mar, apr, may, jun, jul, aug, sep, oct, nov, dec,
        (jan + feb + mar + apr + may + jun + jul + aug + sep + oct + nov + dec) as year_total
      FROM pivoted
      ORDER BY year
    `
    
    const result = await Database.query(query, params)
    
    const rows: any[][] = result.rows.map(row => [
      row.year,
      parseFloat(row.jan),
      parseFloat(row.feb),
      parseFloat(row.mar),
      parseFloat(row.apr),
      parseFloat(row.may),
      parseFloat(row.jun),
      parseFloat(row.jul),
      parseFloat(row.aug),
      parseFloat(row.sep),
      parseFloat(row.oct),
      parseFloat(row.nov),
      parseFloat(row.dec),
      parseFloat(row.year_total)
    ])
    
    // Calculate grand totals for each month
    const grandTotals = rows.reduce(
      (acc, row) => {
        acc[0] = 'Grand Total'
        for (let i = 1; i < row.length; i++) {
          acc[i] += row[i]
        }
        return acc
      },
      ['Grand Total', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    )
    
    // Don't add Grand Total row to keep tables clean
    // rows.push(grandTotals)
    
    const grandTotal = parseFloat(grandTotals[13] as string)
    const validationStatus = Math.abs(grandTotal - expectedBaseline) <= 1 ? 'MATCH' : 'MISMATCH'
    
    return {
      headers: ['Year', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Year Total'],
      rows,
      grandTotal,
      validationStatus,
      expectedBaseline
    }
  }

  /**
   * Build WHERE clause from filters
   * 
   * CRITICAL (ABHISHEK-5 FIX): This method ensures pivot tables only show data
   * matching the insight's evidence_filter_criteria. All filters from primary
   * evidence generation are applied here:
   * 
   * - Commodity/Category filters: Only show suppliers/data with those commodities
   * - Time period filters: Only show data from specified years/quarters/months
   * - Supplier filters: For SUPPLIER_FOCUSED insights, limit to specific suppliers
   * - Cost center filters: Limit to specific cost centers
   * 
   * This ensures supplier pivots on commodity-filtered insights only show suppliers
   * who have transactions in those commodities, matching the primary evidence CSV.
   */
  private buildWhereClause(filters: PivotTableFilters & { excludeSuppliers?: string[] }): { 
    whereClause: string
    params: any[] 
  } {
    const conditions: string[] = []
    const params: any[] = []
    let paramIndex = 1

    // Supplier filter (with ILIKE for partial matching)
    if (filters.suppliers && filters.suppliers.length > 0) {
      const supplierConditions = filters.suppliers.map(supplier => {
        const condition = `supplier ILIKE $${paramIndex}`
        params.push(`%${supplier}%`)
        paramIndex++
        return condition
      })
      conditions.push(`(${supplierConditions.join(' OR ')})`)
    }

    // Exclude suppliers (for "Others" calculation)
    if (filters.excludeSuppliers && filters.excludeSuppliers.length > 0) {
      const excludeConditions = filters.excludeSuppliers.map(supplier => {
        const condition = `supplier != $${paramIndex}`
        params.push(supplier)
        paramIndex++
        return condition
      })
      conditions.push(`(${excludeConditions.join(' AND ')})`)
    }

    // Commodity filter (with ILIKE for partial matching)
    if (filters.commodities && filters.commodities.length > 0) {
      const commodityConditions = filters.commodities.map(commodity => {
        const condition = `commodity ILIKE $${paramIndex}`
        params.push(`%${commodity}%`)
        paramIndex++
        return condition
      })
      conditions.push(`(${commodityConditions.join(' OR ')})`)
    }

    // Category filter (with ILIKE for partial matching)
    if (filters.categories && filters.categories.length > 0) {
      const categoryConditions = filters.categories.map(category => {
        const condition = `commodity ILIKE $${paramIndex}`
        params.push(`%${category}%`)
        paramIndex++
        return condition
      })
      conditions.push(`(${categoryConditions.join(' OR ')})`)
    }

    // Year filter
    if (filters.year) {
      conditions.push(`year = $${paramIndex}`)
      params.push(filters.year)
      paramIndex++
    }

    // Years filter
    if (filters.years && filters.years.length > 0) {
      conditions.push(`year = ANY($${paramIndex})`)
      params.push(filters.years)
      paramIndex++
    }

    // Quarter filter
    if (filters.quarter) {
      conditions.push(`quarter = $${paramIndex}`)
      params.push(filters.quarter)
      paramIndex++
    }

    // Quarters filter
    if (filters.quarters && filters.quarters.length > 0) {
      conditions.push(`quarter = ANY($${paramIndex})`)
      params.push(filters.quarters)
      paramIndex++
    }

    // Month filter
    if (filters.month) {
      conditions.push(`month = $${paramIndex}`)
      params.push(filters.month)
      paramIndex++
    }

    // Months filter
    if (filters.months && filters.months.length > 0) {
      conditions.push(`month = ANY($${paramIndex})`)
      params.push(filters.months)
      paramIndex++
    }

    // Cost centers filter
    if (filters.costCenters && filters.costCenters.length > 0) {
      conditions.push(`chart_of_accounts = ANY($${paramIndex})`)
      params.push(filters.costCenters)
      paramIndex++
    }

    // Locations filter
    if (filters.locations && filters.locations.length > 0) {
      conditions.push(`po_ship_to_city = ANY($${paramIndex})`)
      params.push(filters.locations)
      paramIndex++
    }

    // Min amount filter
    if (filters.minAmount !== undefined) {
      conditions.push(`reporting_total::numeric >= $${paramIndex}`)
      params.push(filters.minAmount)
      paramIndex++
    }

    // Max amount filter
    if (filters.maxAmount !== undefined) {
      conditions.push(`reporting_total::numeric <= $${paramIndex}`)
      params.push(filters.maxAmount)
      paramIndex++
    }

    // Date range filter
    if (filters.startDate) {
      conditions.push(`invoice_created_date >= $${paramIndex}`)
      params.push(filters.startDate)
      paramIndex++
    }

    if (filters.endDate) {
      conditions.push(`invoice_created_date <= $${paramIndex}`)
      params.push(filters.endDate)
      paramIndex++
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    
    return { whereClause, params }
  }
}

// Export singleton instance
export const pivotTableGenerator = new PivotTableGenerator()
