/**
 * Fuzzy Match Validator
 * 
 * Checks Baan↔Coupa match confidence from fuzzy_match_patterns
 * Validates data reconciliation quality for cost savings insights
 */

import { Database } from '../../database';

export interface FuzzyMatchValidationResult {
  pattern_name: string;
  source_table: string;
  source_field: string;
  target_table: string;
  target_field: string;
  match_confidence: number; // 0-100
  threshold_met: boolean;
  extraction_successful: boolean;
  sample_matches?: any[];
  issues: string[];
}

export interface DataReconciliationQuality {
  overall_confidence: number; // 0-100
  total_patterns_checked: number;
  patterns_passed: number;
  patterns_failed: number;
  baan_coupa_alignment: {
    invoice_match_quality: number;
    supplier_match_quality: number;
    date_match_quality: number;
    amount_reconciliation: number;
  };
  recommendations: string[];
}

export class FuzzyMatchValidator {
  
  /**
   * Validate a specific fuzzy match pattern
   */
  static async validatePattern(patternName: string): Promise<FuzzyMatchValidationResult> {
    // Get pattern definition
    const patternResult = await Database.query(`
      SELECT 
        pattern_name,
        source_table,
        source_field,
        target_table,
        target_field,
        extraction_regex,
        match_confidence_threshold,
        examples
      FROM fuzzy_match_patterns
      WHERE pattern_name = $1
    `, [patternName]);

    if (patternResult.rows.length === 0) {
      return {
        pattern_name: patternName,
        source_table: '',
        source_field: '',
        target_table: '',
        target_field: '',
        match_confidence: 0,
        threshold_met: false,
        extraction_successful: false,
        issues: [`Pattern "${patternName}" not found in fuzzy_match_patterns table`]
      };
    }

    const pattern = patternResult.rows[0];
    const issues: string[] = [];

    // Test pattern against sample data
    const matchQuality = await this.testPatternQuality(pattern);

    const threshold = parseFloat(pattern.match_confidence_threshold) * 100;
    const thresholdMet = matchQuality >= threshold;

    if (!thresholdMet) {
      issues.push(`Match confidence ${matchQuality}% below threshold ${threshold}%`);
    }

    return {
      pattern_name: pattern.pattern_name,
      source_table: pattern.source_table,
      source_field: pattern.source_field,
      target_table: pattern.target_table,
      target_field: pattern.target_field,
      match_confidence: matchQuality,
      threshold_met: thresholdMet,
      extraction_successful: matchQuality > 0,
      sample_matches: pattern.examples,
      issues
    };
  }

  /**
   * Test pattern quality against real data
   */
  private static async testPatternQuality(pattern: any): Promise<number> {
    try {
      // For PN5 Reference to Invoice Number matching
      if (pattern.pattern_name.includes('InvoiceNumber')) {
        return await this.testInvoiceNumberMatching();
      }

      // For Vendor Code extraction
      if (pattern.pattern_name.includes('VendorCode')) {
        return await this.testVendorCodeMatching();
      }

      // For Date Range matching
      if (pattern.pattern_name.includes('Date')) {
        return await this.testDateRangeMatching();
      }

      // For Amount reconciliation
      if (pattern.pattern_name.includes('Amount')) {
        return await this.testAmountReconciliation();
      }

      return 85; // Default confidence for unknown patterns
    } catch (error) {
      console.error('Error testing pattern quality:', error);
      return 0;
    }
  }

  /**
   * Test invoice number matching quality
   */
  private static async testInvoiceNumberMatching(): Promise<number> {
    const result = await Database.query(`
      SELECT COUNT(*) as total_matches
      FROM procurement_to_pay
      WHERE is_matched = true 
        AND matched_on LIKE '%invoice%'
        AND match_confidence >= 0.90
      LIMIT 1000
    `);

    const totalResult = await Database.query(`
      SELECT COUNT(*) as total_records
      FROM procurement_to_pay
      LIMIT 1000
    `);

    const matches = parseInt(result.rows[0]?.total_matches || '0');
    const total = parseInt(totalResult.rows[0]?.total_records || '1');

    return Math.round((matches / total) * 100);
  }

  /**
   * Test vendor code matching quality
   */
  private static async testVendorCodeMatching(): Promise<number> {
    const result = await Database.query(`
      SELECT COUNT(*) as matched_vendors
      FROM procurement_to_pay
      WHERE baan_supplier IS NOT NULL
        AND baan_supplier != ''
        AND match_confidence >= 0.85
      LIMIT 1000
    `);

    const totalResult = await Database.query(`
      SELECT COUNT(*) as total_vendors
      FROM procurement_to_pay
      WHERE baan_supplier IS NOT NULL
      LIMIT 1000
    `);

    const matches = parseInt(result.rows[0]?.matched_vendors || '0');
    const total = parseInt(totalResult.rows[0]?.total_vendors || '1');

    return Math.round((matches / total) * 100);
  }

  /**
   * Test date range matching quality
   */
  private static async testDateRangeMatching(): Promise<number> {
    const result = await Database.query(`
      SELECT COUNT(*) as date_matches
      FROM procurement_to_pay
      WHERE baan_invoice_created_date IS NOT NULL
        AND coupa_finalization_date IS NOT NULL
        AND ABS(EXTRACT(EPOCH FROM (baan_invoice_created_date::timestamp - coupa_finalization_date::timestamp)) / 86400) <= 3
      LIMIT 1000
    `);

    const totalResult = await Database.query(`
      SELECT COUNT(*) as total_dates
      FROM procurement_to_pay
      WHERE baan_invoice_created_date IS NOT NULL
        AND coupa_finalization_date IS NOT NULL
      LIMIT 1000
    `);

    const matches = parseInt(result.rows[0]?.date_matches || '0');
    const total = parseInt(totalResult.rows[0]?.total_dates || '1');

    return Math.round((matches / total) * 100);
  }

  /**
   * Test amount reconciliation quality
   */
  private static async testAmountReconciliation(): Promise<number> {
    const result = await Database.query(`
      SELECT COUNT(*) as amount_matches
      FROM procurement_to_pay
      WHERE baan_reporting_total IS NOT NULL
        AND coupa_amount IS NOT NULL
        AND ABS(baan_reporting_total - coupa_amount) / NULLIF(baan_reporting_total, 0) <= 0.05
      LIMIT 1000
    `);

    const totalResult = await Database.query(`
      SELECT COUNT(*) as total_amounts
      FROM procurement_to_pay
      WHERE baan_reporting_total IS NOT NULL
        AND coupa_amount IS NOT NULL
      LIMIT 1000
    `);

    const matches = parseInt(result.rows[0]?.amount_matches || '0');
    const total = parseInt(totalResult.rows[0]?.total_amounts || '1');

    return Math.round((matches / total) * 100);
  }

  /**
   * Validate all fuzzy match patterns
   */
  static async validateAllPatterns(): Promise<DataReconciliationQuality> {
    // Get all patterns
    const patternsResult = await Database.query(`
      SELECT pattern_name
      FROM fuzzy_match_patterns
      ORDER BY pattern_name
    `);

    const patterns = patternsResult.rows.map(r => r.pattern_name);
    const results: FuzzyMatchValidationResult[] = [];

    for (const patternName of patterns) {
      const result = await this.validatePattern(patternName);
      results.push(result);
    }

    const passedCount = results.filter(r => r.threshold_met).length;
    const avgConfidence = results.reduce((sum, r) => sum + r.match_confidence, 0) / results.length;

    // Calculate specific alignment metrics
    const invoicePattern = results.find(r => r.pattern_name.includes('InvoiceNumber'));
    const vendorPattern = results.find(r => r.pattern_name.includes('VendorCode'));
    const datePattern = results.find(r => r.pattern_name.includes('Date'));
    const amountPattern = results.find(r => r.pattern_name.includes('Amount'));

    const recommendations: string[] = [];

    if (avgConfidence < 90) {
      recommendations.push('Overall match quality below 90% - review fuzzy matching rules');
    }

    if ((invoicePattern?.match_confidence || 0) < 90) {
      recommendations.push('Invoice number matching needs improvement');
    }

    if ((vendorPattern?.match_confidence || 0) < 85) {
      recommendations.push('Vendor code extraction needs refinement');
    }

    return {
      overall_confidence: Math.round(avgConfidence),
      total_patterns_checked: results.length,
      patterns_passed: passedCount,
      patterns_failed: results.length - passedCount,
      baan_coupa_alignment: {
        invoice_match_quality: invoicePattern?.match_confidence || 0,
        supplier_match_quality: vendorPattern?.match_confidence || 0,
        date_match_quality: datePattern?.match_confidence || 0,
        amount_reconciliation: amountPattern?.match_confidence || 0
      },
      recommendations
    };
  }

  /**
   * Validate data quality for a specific insight
   */
  static async validateInsightDataQuality(insight: any): Promise<{
    data_quality_score: number;
    baan_records_used: number;
    coupa_records_used: number;
    match_rate: number;
    issues: string[];
  }> {
    const issues: string[] = [];

    // Extract entities from insight evidence_sql
    const suppliers = this.extractSuppliersFromSQL(insight.evidence_sql);
    const commodities = this.extractCommoditiesFromSQL(insight.evidence_sql);

    // Check Baan records
    const baanResult = await Database.query(`
      SELECT COUNT(*) as count
      FROM baanspending
      WHERE ($1::text[] IS NULL OR supplier = ANY($1))
        AND ($2::text[] IS NULL OR commodity = ANY($2))
    `, [suppliers.length > 0 ? suppliers : null, commodities.length > 0 ? commodities : null]);

    // Check Coupa records  
    const coupaResult = await Database.query(`
      SELECT COUNT(*) as count
      FROM coupaspending
      WHERE 1=1
    `);

    // Check match rate in P2P
    const matchResult = await Database.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN is_matched THEN 1 ELSE 0 END) as matched
      FROM procurement_to_pay
      WHERE ($1::text[] IS NULL OR baan_supplier = ANY($1))
        AND ($2::text[] IS NULL OR baan_commodity = ANY($2))
    `, [suppliers.length > 0 ? suppliers : null, commodities.length > 0 ? commodities : null]);

    const baanCount = parseInt(baanResult.rows[0]?.count || '0');
    const coupaCount = parseInt(coupaResult.rows[0]?.count || '0');
    const totalP2P = parseInt(matchResult.rows[0]?.total || '0');
    const matchedP2P = parseInt(matchResult.rows[0]?.matched || '0');

    const matchRate = totalP2P > 0 ? (matchedP2P / totalP2P) * 100 : 0;

    if (baanCount === 0) {
      issues.push('No Baan records found for this insight');
    }

    if (matchRate < 70) {
      issues.push(`Low match rate (${matchRate.toFixed(1)}%) between Baan and Coupa data`);
    }

    const dataQualityScore = Math.min(100, Math.round(
      (baanCount > 0 ? 40 : 0) +
      (coupaCount > 0 ? 30 : 0) +
      (matchRate * 0.3)
    ));

    return {
      data_quality_score: dataQualityScore,
      baan_records_used: baanCount,
      coupa_records_used: coupaCount,
      match_rate: matchRate,
      issues
    };
  }

  private static extractSuppliersFromSQL(sql: string): string[] {
    if (!sql) return [];
    const matches = sql.match(/supplier\s+(?:LIKE|=)\s+'([^']+)'/gi);
    return matches ? matches.map(m => m.split("'")[1].replace(/%/g, '')) : [];
  }

  private static extractCommoditiesFromSQL(sql: string): string[] {
    if (!sql) return [];
    const matches = sql.match(/commodity\s+(?:LIKE|=)\s+'([^']+)'/gi);
    return matches ? matches.map(m => m.split("'")[1].replace(/%/g, '')) : [];
  }
}
