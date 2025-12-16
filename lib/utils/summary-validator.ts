import Database from '@/lib/database'

export interface ValidationResult {
  isValid: boolean
  expectedValue?: number
  actualValue?: number
  discrepancyPercentage?: number
  source: string
  message: string
}

export class SummaryValidator {
  
  /**
   * Validate supplier spend against summary table
   */
  static async validateSupplierSpend(
    supplierName: string, 
    reportedSpend: number,
    fiscalYear?: number
  ): Promise<ValidationResult> {
    const client = await Database.getClient()
    
    try {
      // Clean supplier name for matching
      const cleanName = supplierName.toUpperCase().replace(/_[A-Z]{2}_\d+$/, '')
      
      let query = `
        SELECT SUM(total_spend) as expected_total, SUM(transaction_count) as expected_count
        FROM supplier_spend_summary
        WHERE supplier_clean LIKE $1
      `
      const params = [`%${cleanName}%`]
      
      if (fiscalYear) {
        query += ` AND fiscal_year = $2`
        params.push(fiscalYear.toString())
      }
      
      const result = await client.query(query, params)
      
      if (result.rows.length === 0 || !result.rows[0].expected_total) {
        return {
          isValid: false,
          source: 'supplier_spend_summary',
          message: `No summary data found for supplier: ${supplierName}`
        }
      }
      
      const expectedTotal = parseFloat(result.rows[0].expected_total)
      const discrepancy = Math.abs(reportedSpend - expectedTotal)
      const discrepancyPct = (discrepancy / expectedTotal) * 100
      
      return {
        isValid: discrepancyPct <= 5, // 5% tolerance
        expectedValue: expectedTotal,
        actualValue: reportedSpend,
        discrepancyPercentage: discrepancyPct,
        source: 'supplier_spend_summary',
        message: discrepancyPct > 5 
          ? `Discrepancy: Expected $${expectedTotal.toFixed(2)}, got $${reportedSpend.toFixed(2)} (${discrepancyPct.toFixed(1)}% diff)`
          : `Validated`
      }
      
    } catch (error) {
      console.error('[SummaryValidator] Error:', error)
      return {
        isValid: false,
        source: 'supplier_spend_summary',
        message: `Validation error: ${error}`
      }
    }
  }
  
  /**
   * Validate HFM entity spend against summary table
   */
  static async validateHFMEntitySpend(
    hfmEntity: string,
    reportedSpend: number,
    fiscalYear?: number
  ): Promise<ValidationResult> {
    const client = await Database.getClient()
    
    try {
      let query = `
        SELECT SUM(total_spend) as expected_total, SUM(transaction_count) as expected_count
        FROM hfm_entity_spend_summary
        WHERE hfm_entity = $1
      `
      const params = [hfmEntity]
      
      if (fiscalYear) {
        query += ` AND fiscal_year = $2`
        params.push(fiscalYear.toString())
      }
      
      const result = await client.query(query, params)
      
      if (result.rows.length === 0 || !result.rows[0].expected_total) {
        return {
          isValid: false,
          source: 'hfm_entity_spend_summary',
          message: `No summary data found for HFM entity: ${hfmEntity}`
        }
      }
      
      const expectedTotal = parseFloat(result.rows[0].expected_total)
      const discrepancy = Math.abs(reportedSpend - expectedTotal)
      const discrepancyPct = (discrepancy / expectedTotal) * 100
      
      return {
        isValid: discrepancyPct <= 5,
        expectedValue: expectedTotal,
        actualValue: reportedSpend,
        discrepancyPercentage: discrepancyPct,
        source: 'hfm_entity_spend_summary',
        message: discrepancyPct > 5
          ? `Discrepancy: Expected $${expectedTotal.toFixed(2)}, got $${reportedSpend.toFixed(2)} (${discrepancyPct.toFixed(1)}% diff)`
          : `Validated`
      }
      
    } catch (error) {
      console.error('[SummaryValidator] Error:', error)
      return {
        isValid: false,
        source: 'hfm_entity_spend_summary',
        message: `Validation error: ${error}`
      }
    }
  }
  
  /**
   * Validate P2P match rate
   */
  static async validateP2PMatchRate(reportedRate: number, fiscalYear?: number): Promise<ValidationResult> {
    const client = await Database.getClient()
    
    try {
      let query = `
        SELECT 
          SUM(total_records) as total_records,
          SUM(matched_records) as matched_records,
          ROUND(100.0 * SUM(matched_records) / NULLIF(SUM(total_records), 0), 2) as expected_match_rate
        FROM p2p_match_metrics_summary
      `
      const params: string[] = []
      
      if (fiscalYear) {
        query += ` WHERE fiscal_year = $1`
        params.push(fiscalYear.toString())
      }
      
      const result = await client.query(query, params)
      
      if (result.rows.length === 0 || !result.rows[0].expected_match_rate) {
        return {
          isValid: false,
          source: 'p2p_match_metrics_summary',
          message: 'No P2P match rate data found'
        }
      }
      
      const expectedRate = parseFloat(result.rows[0].expected_match_rate)
      const discrepancy = Math.abs(reportedRate - expectedRate)
      
      return {
        isValid: discrepancy <= 2, // 2 percentage point tolerance
        expectedValue: expectedRate,
        actualValue: reportedRate,
        discrepancyPercentage: discrepancy,
        source: 'p2p_match_metrics_summary',
        message: discrepancy > 2
          ? `Discrepancy: Expected ${expectedRate}%, got ${reportedRate}% (${discrepancy.toFixed(1)} point diff)`
          : `Validated`
      }
      
    } catch (error) {
      console.error('[SummaryValidator] Error:', error)
      return {
        isValid: false,
        source: 'p2p_match_metrics_summary',
        message: `Validation error: ${error}`
      }
    }
  }
  
  /**
   * Check if cost center has data
   */
  static async validateCostCenterExists(costCenter: string): Promise<ValidationResult> {
    const client = await Database.getClient()
    
    try {
      const query = `
        SELECT SUM(transaction_count) as total_count
        FROM cost_center_spend_summary
        WHERE cost_center_code = $1
      `
      const result = await client.query(query, [costCenter])
      
      const hasData = result.rows.length > 0 && result.rows[0].total_count > 0
      
      return {
        isValid: hasData,
        source: 'cost_center_spend_summary',
        message: hasData
          ? `Cost center ${costCenter} has data`
          : `No data found for cost center ${costCenter}. This cost center may not exist in the dataset.`
      }
      
    } catch (error) {
      console.error('[SummaryValidator] Error:', error)
      return {
        isValid: false,
        source: 'cost_center_spend_summary',
        message: `Validation error: ${error}`
      }
    }
  }
}
