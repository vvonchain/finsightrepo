import { Database } from './database'
import { 
  DataSource, 
  BaanRecord, 
  CoupaRecord, 
  QueryResult, 
  ValidationResult,
  SupplierValidation,
  DateRangeValidation,
  AmountValidation,
  DatasetRouting 
} from './types/data-models'

export interface BaanDataSummary {
  totalSpend: number
  totalRecords: number
  uniqueSuppliers: number
  dateRange: {
    earliest: string
    latest: string
  }
  topSuppliers: Array<{
    supplier: string
    totalSpend: number
    recordCount: number
  }>
  spendByYear: Array<{
    year: number
    totalSpend: number
  }>
  spendByQuarter: Array<{
    quarter: string
    totalSpend: number
  }>
}

export class DataRetrieval {
  static async getBaanSummary(): Promise<BaanDataSummary> {
    try {
      // Get overall statistics
      const statsResult = await Database.query(`
        SELECT 
          SUM(reporting_total) as total_spend,
          COUNT(*) as total_records,
          COUNT(DISTINCT supplier) as unique_suppliers,
          MIN(invoice_created_date) as earliest_date,
          MAX(invoice_created_date) as latest_date
        FROM baanspending
      `)

      // Get top 10 suppliers
      const topSuppliersResult = await Database.query(`
        SELECT 
          supplier,
          SUM(reporting_total) as total_spend,
          COUNT(*) as record_count
        FROM baanspending
        GROUP BY supplier
        ORDER BY total_spend DESC
        LIMIT 10
      `)

      // Get spend by year
      const yearlySpendResult = await Database.query(`
        SELECT 
          year,
          SUM(reporting_total) as total_spend
        FROM baanspending
        WHERE year IS NOT NULL
        GROUP BY year
        ORDER BY year
      `)

      // Get spend by quarter
      const quarterlySpendResult = await Database.query(`
        SELECT 
          quarter_year,
          SUM(reporting_total) as total_spend
        FROM baanspending
        WHERE quarter_year IS NOT NULL
        GROUP BY quarter_year
        ORDER BY quarter_year
        LIMIT 8
      `)

      const stats = statsResult.rows[0]

      return {
        totalSpend: parseFloat(stats.total_spend || '0'),
        totalRecords: parseInt(stats.total_records || '0'),
        uniqueSuppliers: parseInt(stats.unique_suppliers || '0'),
        dateRange: {
          earliest: stats.earliest_date,
          latest: stats.latest_date
        },
        topSuppliers: topSuppliersResult.rows.map((row: any) => ({
          supplier: row.supplier,
          totalSpend: parseFloat(row.total_spend),
          recordCount: parseInt(row.record_count)
        })),
        spendByYear: yearlySpendResult.rows.map((row: any) => ({
          year: parseInt(row.year),
          totalSpend: parseFloat(row.total_spend)
        })),
        spendByQuarter: quarterlySpendResult.rows.map((row: any) => ({
          quarter: row.quarter_year,
          totalSpend: parseFloat(row.total_spend)
        }))
      }
    } catch (error) {
      console.error('Error retrieving Baan summary:', error)
      throw error
    }
  }

  static async queryBaanData(question: string): Promise<any> {
    try {
      // Determine what type of query to run based on keywords
      const lowerQuestion = question.toLowerCase()

      // Total spend query
      if (lowerQuestion.includes('total spend') || lowerQuestion.includes('how much')) {
        const result = await Database.query(`
          SELECT 
            SUM(reporting_total) as total_spend,
            COUNT(*) as record_count
          FROM baanspending
        `)
        return {
          type: 'total_spend',
          data: result.rows[0]
        }
      }

      // Top suppliers query
      if (lowerQuestion.includes('top supplier') || lowerQuestion.includes('supplier') && lowerQuestion.includes('spend')) {
        const limit = lowerQuestion.match(/top (\d+)/) ? parseInt(lowerQuestion.match(/top (\d+)/)?.[1] || '5') : 5
        const result = await Database.query(`
          SELECT 
            supplier,
            SUM(reporting_total) as total_spend,
            COUNT(*) as record_count,
            ROUND(SUM(reporting_total) * 100.0 / (SELECT SUM(reporting_total) FROM baanspending), 2) as spend_percentage
          FROM baanspending
          GROUP BY supplier
          ORDER BY total_spend DESC
          LIMIT $1
        `, [limit])
        return {
          type: 'top_suppliers',
          data: result.rows
        }
      }

      // Commodity/category query
      if (lowerQuestion.includes('commodity') || lowerQuestion.includes('category')) {
        const result = await Database.query(`
          SELECT 
            commodity,
            SUM(reporting_total) as total_spend,
            COUNT(*) as record_count
          FROM baanspending
          WHERE commodity IS NOT NULL
          GROUP BY commodity
          ORDER BY total_spend DESC
          LIMIT 10
        `)
        return {
          type: 'commodities',
          data: result.rows
        }
      }

      // Year-specific query
      if (lowerQuestion.includes('2025') || lowerQuestion.includes('2024') || lowerQuestion.includes('2023')) {
        const year = lowerQuestion.match(/(202[3-5])/)?.[1]
        const result = await Database.query(`
          SELECT 
            SUM(reporting_total) as total_spend,
            COUNT(*) as record_count,
            COUNT(DISTINCT supplier) as unique_suppliers
          FROM baanspending
          WHERE year = $1
        `, [year])
        return {
          type: 'year_data',
          year: year,
          data: result.rows[0]
        }
      }

      // Purchase order count
      if (lowerQuestion.includes('purchase order') || lowerQuestion.includes('po ') || lowerQuestion.includes('orders')) {
        const result = await Database.query(`
          SELECT 
            COUNT(DISTINCT invoice_number) as total_pos,
            SUM(reporting_total) as total_spend,
            AVG(reporting_total) as avg_po_value
          FROM baanspending
        `)
        return {
          type: 'purchase_orders',
          data: result.rows[0]
        }
      }

      // Average spend query
      if (lowerQuestion.includes('average') || lowerQuestion.includes('avg')) {
        const result = await Database.query(`
          SELECT 
            AVG(reporting_total) as average_transaction,
            SUM(reporting_total) / COUNT(DISTINCT supplier) as average_per_supplier
          FROM baanspending
        `)
        return {
          type: 'averages',
          data: result.rows[0]
        }
      }

      // Default: return summary
      return await this.getBaanSummary()
    } catch (error) {
      console.error('Error querying Baan data:', error)
      throw error
    }
  }

  static formatDataForAI(queryResult: any): string {
    if (!queryResult) return 'No data available.'

    switch (queryResult.type) {
      case 'total_spend':
        return `Total Spend: $${queryResult.data.total_spend?.toLocaleString() || 0} across ${queryResult.data.record_count?.toLocaleString() || 0} records`

      case 'top_suppliers':
        return `Top Suppliers by Spend:\n${queryResult.data.map((s: any, i: number) => 
          `${i + 1}. ${s.supplier}: $${parseFloat(s.total_spend).toLocaleString()} (${s.spend_percentage}% of total, ${s.record_count} records)`
        ).join('\n')}`

      case 'commodities':
        return `Top Commodities by Spend:\n${queryResult.data.map((c: any, i: number) => 
          `${i + 1}. ${c.commodity}: $${parseFloat(c.total_spend).toLocaleString()} (${c.record_count} records)`
        ).join('\n')}`

      case 'year_data':
        return `${queryResult.year} Data: Total Spend $${queryResult.data.total_spend?.toLocaleString() || 0}, ${queryResult.data.record_count?.toLocaleString() || 0} records, ${queryResult.data.unique_suppliers} unique suppliers`

      case 'purchase_orders':
        return `Purchase Orders: ${queryResult.data.total_pos?.toLocaleString() || 0} total POs, Total Spend $${queryResult.data.total_spend?.toLocaleString() || 0}, Average PO Value $${parseFloat(queryResult.data.avg_po_value || 0).toLocaleString()}`

      case 'averages':
        return `Averages: Average Transaction $${parseFloat(queryResult.data.average_transaction || 0).toLocaleString()}, Average Spend per Supplier $${parseFloat(queryResult.data.average_per_supplier || 0).toLocaleString()}`

      default:
        // Format summary data
        if (queryResult.totalSpend !== undefined) {
          const summary = queryResult as BaanDataSummary
          return `Baan Procurement Data Summary:
- Total Spend: $${summary.totalSpend.toLocaleString()}
- Total Records: ${summary.totalRecords.toLocaleString()}
- Unique Suppliers: ${summary.uniqueSuppliers}
- Date Range: ${summary.dateRange.earliest} to ${summary.dateRange.latest}

Top 10 Suppliers:
${summary.topSuppliers.map((s, i) => `${i + 1}. ${s.supplier}: $${s.totalSpend.toLocaleString()}`).join('\n')}

Spend by Year:
${summary.spendByYear.map(y => `${y.year}: $${y.totalSpend.toLocaleString()}`).join('\n')}`
        }
        return JSON.stringify(queryResult, null, 2)
    }
  }
}

/**
 * Unified Data Retrieval Service
 * 
 * Provides a unified interface for querying both Baan and Coupa datasets with:
 * - Dataset routing based on query analysis
 * - Schema validation for data integrity
 * - Unified query interface supporting both datasets
 */
export class DataRetrievalService {
  /**
   * Determine which dataset (Coupa, Baan, or Combined) to use based on the query
   */
  static determineCoupaDataset(query: string): DatasetRouting {
    const lowerQuery = query.toLowerCase()
    
    // Coupa-specific keywords
    const coupaKeywords = ['fiscal year', 'hfm entity', 'cost group', 'fim account', 'account code', 'cost center']
    const coupaScore = coupaKeywords.filter(keyword => lowerQuery.includes(keyword)).length
    
    // Baan-specific keywords
    const baanKeywords = ['supplier', 'commodity', 'invoice', 'purchase order', 'po ship', 'quarter']
    const baanScore = baanKeywords.filter(keyword => lowerQuery.includes(keyword)).length
    
    if (coupaScore > baanScore) {
      return {
        dataset: DataSource.COUPA,
        confidence: Math.min(coupaScore / coupaKeywords.length * 100, 100),
        reasoning: `Query contains Coupa-specific terms: ${coupaKeywords.filter(k => lowerQuery.includes(k)).join(', ')}`
      }
    } else if (baanScore > coupaScore) {
      return {
        dataset: DataSource.BAAN,
        confidence: Math.min(baanScore / baanKeywords.length * 100, 100),
        reasoning: `Query contains Baan-specific terms: ${baanKeywords.filter(k => lowerQuery.includes(k)).join(', ')}`
      }
    } else {
      return {
        dataset: DataSource.COMBINED,
        confidence: 50,
        reasoning: 'Query does not clearly indicate a specific dataset, using combined analysis'
      }
    }
  }

  /**
   * Query Baan dataset
   */
  static async queryBaanData(question: string): Promise<QueryResult<BaanRecord>> {
    const startTime = Date.now()
    try {
      const lowerQuestion = question.toLowerCase()
      
      let query = ''
      let params: any[] = []
      
      // Top suppliers query
      if (lowerQuestion.includes('top supplier') || (lowerQuestion.includes('supplier') && lowerQuestion.includes('spend'))) {
        const limit = lowerQuestion.match(/top (\d+)/) ? parseInt(lowerQuestion.match(/top (\d+)/)?.[1] || '10') : 10
        query = `
          SELECT 
            supplier,
            SUM(reporting_total) as total_spend,
            COUNT(*) as record_count
          FROM baanspending
          WHERE supplier IS NOT NULL
          GROUP BY supplier
          ORDER BY total_spend DESC
          LIMIT $1
        `
        params = [limit]
      }
      // Year-specific query
      else if (lowerQuestion.includes('2023') || lowerQuestion.includes('2024') || lowerQuestion.includes('2025')) {
        const year = lowerQuestion.match(/(202[3-5])/)?.[1]
        query = `
          SELECT *
          FROM baanspending
          WHERE year = $1
          LIMIT 100
        `
        params = [year]
      }
      // Default: return recent records
      else {
        query = `
          SELECT *
          FROM baanspending
          ORDER BY invoice_created_date DESC
          LIMIT 100
        `
      }
      
      const result = await Database.query(query, params)
      
      return {
        success: true,
        data: result.rows as BaanRecord[],
        count: result.rows.length,
        source: DataSource.BAAN,
        query: query,
        executionTime: Date.now() - startTime
      }
    } catch (error) {
      console.error('Error querying Baan data:', error)
      return {
        success: false,
        data: [],
        count: 0,
        source: DataSource.BAAN,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Query Coupa dataset
   */
  static async queryCoupaData(question: string): Promise<QueryResult<CoupaRecord>> {
    const startTime = Date.now()
    try {
      const lowerQuestion = question.toLowerCase()
      
      let query = ''
      let params: any[] = []
      
      // Account-based query
      if (lowerQuestion.includes('account') || lowerQuestion.includes('expense')) {
        query = `
          SELECT 
            account,
            account_code,
            SUM(amount) as total_amount,
            COUNT(*) as record_count
          FROM coupaspending
          WHERE account IS NOT NULL
          GROUP BY account, account_code
          ORDER BY total_amount DESC
          LIMIT 20
        `
      }
      // Cost center query
      else if (lowerQuestion.includes('cost center')) {
        query = `
          SELECT 
            cost_center,
            cost_center_code,
            SUM(amount) as total_amount,
            COUNT(*) as record_count
          FROM coupaspending
          WHERE cost_center IS NOT NULL
          GROUP BY cost_center, cost_center_code
          ORDER BY total_amount DESC
          LIMIT 20
        `
      }
      // Fiscal year query
      else if (lowerQuestion.includes('2023') || lowerQuestion.includes('2024') || lowerQuestion.includes('2025')) {
        const year = lowerQuestion.match(/(202[3-5])/)?.[1]
        query = `
          SELECT *
          FROM coupaspending
          WHERE fiscal_year_number = $1
          LIMIT 100
        `
        params = [year]
      }
      // Default: return recent records
      else {
        query = `
          SELECT *
          FROM coupaspending
          ORDER BY fiscal_day DESC
          LIMIT 100
        `
      }
      
      const result = await Database.query(query, params)
      
      return {
        success: true,
        data: result.rows as CoupaRecord[],
        count: result.rows.length,
        source: DataSource.COUPA,
        query: query,
        executionTime: Date.now() - startTime
      }
    } catch (error) {
      console.error('Error querying Coupa data:', error)
      return {
        success: false,
        data: [],
        count: 0,
        source: DataSource.COUPA,
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime: Date.now() - startTime
      }
    }
  }

  /**
   * Validate supplier name against known suppliers in the database
   */
  static async validateSupplierName(supplierName: string): Promise<SupplierValidation> {
    try {
      const result = await Database.query(`
        SELECT DISTINCT supplier
        FROM baanspending
        WHERE LOWER(supplier) = LOWER($1)
        LIMIT 1
      `, [supplierName])
      
      if (result.rows.length > 0) {
        return {
          isValid: true,
          canonicalValue: result.rows[0].supplier
        }
      }
      
      // Try fuzzy match
      const fuzzyResult = await Database.query(`
        SELECT DISTINCT supplier
        FROM baanspending
        WHERE LOWER(supplier) LIKE LOWER($1)
        LIMIT 5
      `, [`%${supplierName}%`])
      
      if (fuzzyResult.rows.length > 0) {
        return {
          isValid: false,
          error: 'Supplier name not found exactly',
          suggestions: fuzzyResult.rows.map(r => r.supplier)
        }
      }
      
      return {
        isValid: false,
        error: 'Supplier name not found in database'
      }
    } catch (error) {
      return {
        isValid: false,
        error: error instanceof Error ? error.message : 'Validation error'
      }
    }
  }

  /**
   * Validate and normalize date range
   */
  static validateDateRange(startDate: string, endDate: string): DateRangeValidation {
    try {
      const start = new Date(startDate)
      const end = new Date(endDate)
      
      if (isNaN(start.getTime())) {
        return {
          isValid: false,
          error: 'Invalid start date format'
        }
      }
      
      if (isNaN(end.getTime())) {
        return {
          isValid: false,
          error: 'Invalid end date format'
        }
      }
      
      if (start > end) {
        return {
          isValid: false,
          error: 'Start date must be before end date'
        }
      }
      
      return {
        isValid: true,
        canonicalValue: {
          startDate: start,
          endDate: end
        }
      }
    } catch (error) {
      return {
        isValid: false,
        error: error instanceof Error ? error.message : 'Date validation error'
      }
    }
  }

  /**
   * Validate and normalize amount
   */
  static validateAmount(amountStr: string): AmountValidation {
    try {
      // Remove currency symbols and commas
      const cleaned = amountStr.replace(/[$,\s]/g, '')
      const amount = parseFloat(cleaned)
      
      if (isNaN(amount)) {
        return {
          isValid: false,
          error: 'Invalid amount format'
        }
      }
      
      if (amount < 0) {
        return {
          isValid: false,
          error: 'Amount cannot be negative'
        }
      }
      
      return {
        isValid: true,
        canonicalValue: amount
      }
    } catch (error) {
      return {
        isValid: false,
        error: error instanceof Error ? error.message : 'Amount validation error'
      }
    }
  }

  /**
   * Unified query interface supporting both Baan and Coupa datasets
   */
  static async query(question: string, dataset?: DataSource): Promise<QueryResult> {
    // Determine dataset if not specified
    const routing = dataset ? 
      { dataset, confidence: 100, reasoning: 'Dataset explicitly specified' } : 
      this.determineCoupaDataset(question)
    
    console.log(`Routing to ${routing.dataset} dataset (confidence: ${routing.confidence}%)`)
    
    // Route to appropriate dataset
    if (routing.dataset === DataSource.BAAN) {
      return this.queryBaanData(question)
    } else if (routing.dataset === DataSource.COUPA) {
      return this.queryCoupaData(question)
    } else {
      // Combined query - run both and merge results
      const [baanResult, coupaResult] = await Promise.all([
        this.queryBaanData(question),
        this.queryCoupaData(question)
      ])
      
      return {
        success: baanResult.success && coupaResult.success,
        data: [...baanResult.data, ...coupaResult.data],
        count: baanResult.count + coupaResult.count,
        source: DataSource.COMBINED,
        executionTime: Math.max(baanResult.executionTime || 0, coupaResult.executionTime || 0),
        error: baanResult.error || coupaResult.error
      }
    }
  }
}
