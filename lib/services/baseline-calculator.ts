/**
 * Baseline Calculator Service
 * 
 * Provides complete traceability from evidence transactions to validated baselines.
 * Links evidence_data_json to validation tables for CFO-grade number verification.
 * 
 * Features:
 * - Parses evidence_data_json to extract TOTAL_SPEND and TRANSACTION_COUNT
 * - Queries validation tables to verify baseline numbers
 * - Calculates annualization factors (monthly → annual, quarterly → annual)
 * - Generates comprehensive traceability reports
 * - Handles Baan, Coupa, and P2P data sources equally
 */

import { Database } from '../database';

export interface EvidenceMetrics {
  totalSpend: number;
  transactionCount: number;
  supplierCount: number;
  commodityCount: number;
  entityCount: number;
  costGroupCount: number;
  timePeriod: {
    startDate: string | null;
    endDate: string | null;
    fiscalYear: number | null;
    fiscalQuarter: string | null;
    fiscalMonth: string | null;
  };
  dataSource: 'baan' | 'coupa' | 'p2p' | 'mixed';
}

export interface ValidationMatch {
  validationSource: string; // Which validation table was used
  matchType: 'exact' | 'category' | 'hierarchy' | 'no_match';
  validatedBaseline: number;
  validatedTransactionCount: number;
  variancePercent: number;
  matchDetails: {
    commodity?: string;
    supplier?: string;
    entity?: string;
    costGroup?: string;
    account?: string;
  };
}

export interface AnnualizationFactors {
  rawPeriod: string; // e.g., "Q1 2024", "Jan-Mar 2024", "FY 2024"
  rawBaseline: number;
  monthsInPeriod: number;
  annualizationFactor: number; // 12/monthsInPeriod
  annualizedBaseline: number;
  calculationFormula: string;
}

export interface BaselineTraceabilityReport {
  evidenceMetrics: EvidenceMetrics;
  validationMatches: ValidationMatch[];
  annualization: AnnualizationFactors | null;
  finalBaseline: number;
  finalTransactionCount: number;
  confidenceScore: number; // 0-100
  traceabilityStatus: 'validated' | 'subset' | 'fallback' | 'mismatch';
  warnings: string[];
  sourceChain: string[]; // Trail from evidence → validation → baseline
}

export class BaselineCalculator {
  
  /**
   * Calculate baseline from yearly pivot table data
   * 
   * PRODUCTION DEFAULT: Use average of 2023 and 2024 spend
   * User decision (Nov 2025): "default option B" - Average of 2023 + 2024
   * 
   * This is a legacy method for single-year baselines. 
   * Use calculateAverageBaselineFrom2023And2024() instead for production.
   * 
   * Calculation priority:
   * 1. PREFERRED: Use 2024 spend (annual baseline for most recent complete year)
   * 2. FALLBACK: Use 2023 spend if 2024 unavailable
   * 3. LAST RESORT: Use most recent year available
   * 
   * @deprecated Use calculateAverageBaselineFrom2023And2024() for production
   * @param yearlyPivotData Array of yearly pivot rows (filtered to exclude Total rows)
   * @returns Baseline amount, calculation method, and supporting details
   */
  static calculateBaselineFromYearlyPivot(yearlyPivotData: any[]): {
    baseline: number;
    method: 'year_2024' | 'year_2023' | 'fallback';
    years: string[];
    details: string;
  } {
    if (!yearlyPivotData || yearlyPivotData.length === 0) {
      return {
        baseline: 0,
        method: 'fallback',
        years: [],
        details: 'No yearly pivot data available'
      };
    }
    
    // Filter out Total rows
    const dataRows = yearlyPivotData.filter(row => {
      const year = row.Year || row.year;
      return year && year !== 'Total' && year !== 'TOTAL' && !String(year).toLowerCase().includes('grand');
    });
    
    // Find 2023 and 2024 rows
    const year2024Row = dataRows.find(row => {
      const year = row.Year || row.year;
      return year === '2024' || year === 2024;
    });
    
    const year2023Row = dataRows.find(row => {
      const year = row.Year || row.year;
      return year === '2023' || year === 2023;
    });
    
    const spend2024 = year2024Row ? parseFloat(year2024Row['Total Spend'] || year2024Row.total_spend || 0) : 0;
    const spend2023 = year2023Row ? parseFloat(year2023Row['Total Spend'] || year2023Row.total_spend || 0) : 0;
    
    // PREFERRED: Use 2024 spend (annual baseline)
    if (spend2024 > 0) {
      return {
        baseline: spend2024,
        method: 'year_2024',
        years: ['2024'],
        details: `Annual baseline from 2024 spend: $${spend2024.toFixed(2)}`
      };
    }
    
    // FALLBACK 1: Use 2023 spend if 2024 unavailable
    if (spend2023 > 0) {
      return {
        baseline: spend2023,
        method: 'year_2023',
        years: ['2023'],
        details: `Annual baseline from 2023 spend (2024 unavailable): $${spend2023.toFixed(2)}`
      };
    }
    
    // FALLBACK 2: Use the most recent year available
    const sortedRows = dataRows.sort((a, b) => {
      const yearA = parseInt(a.Year || a.year || '0');
      const yearB = parseInt(b.Year || b.year || '0');
      return yearB - yearA; // Descending order
    });
    
    if (sortedRows.length > 0) {
      const latestRow = sortedRows[0];
      const latestYear = latestRow.Year || latestRow.year;
      const latestSpend = parseFloat(latestRow['Total Spend'] || latestRow.total_spend || 0);
      
      return {
        baseline: latestSpend,
        method: 'fallback',
        years: [latestYear.toString()],
        details: `Annual baseline from most recent year ${latestYear}: $${latestSpend.toFixed(2)}`
      };
    }
    
    return {
      baseline: 0,
      method: 'fallback',
      years: [],
      details: 'Could not determine baseline from yearly pivot data'
    };
  }
  
  /**
   * Calculate average baseline from 2023 and 2024 spend
   * 
   * ⭐ PRODUCTION DEFAULT METHOD ⭐
   * User decision (Nov 2025): "default option B" - Use average of 2023 + 2024 spend
   * 
   * This is the PREFERRED baseline calculation method for all insights.
   * Calculation priority:
   * 1. PREFERRED: Average of 2023 and 2024 spend when both available
   * 2. FALLBACK: Use 2024 only if 2023 unavailable
   * 3. FALLBACK: Use 2023 only if 2024 unavailable
   * 
   * @param yearlyPivotData Array of yearly pivot rows
   * @returns Average of 2023 and 2024 spend, or fallback to single year
   */
  static calculateAverageBaselineFrom2023And2024(yearlyPivotData: any[]): {
    baseline: number;
    method: 'avg_2023_2024' | 'year_2024' | 'year_2023' | 'fallback';
    years: string[];
    details: string;
  } {
    if (!yearlyPivotData || yearlyPivotData.length === 0) {
      return {
        baseline: 0,
        method: 'fallback',
        years: [],
        details: 'No yearly pivot data available'
      };
    }
    
    // Filter out Total rows
    const dataRows = yearlyPivotData.filter(row => {
      const year = row.Year || row.year;
      return year && year !== 'Total' && year !== 'TOTAL' && !String(year).toLowerCase().includes('grand');
    });
    
    // Find 2023 and 2024 rows
    const year2024Row = dataRows.find(row => {
      const year = row.Year || row.year;
      return year === '2024' || year === 2024;
    });
    
    const year2023Row = dataRows.find(row => {
      const year = row.Year || row.year;
      return year === '2023' || year === 2023;
    });
    
    const spend2024 = year2024Row ? parseFloat(year2024Row['Total Spend'] || year2024Row.total_spend || 0) : 0;
    const spend2023 = year2023Row ? parseFloat(year2023Row['Total Spend'] || year2023Row.total_spend || 0) : 0;
    
    // PREFERRED: Average of 2023 and 2024 (when both available)
    if (spend2023 > 0 && spend2024 > 0) {
      const avgSpend = (spend2023 + spend2024) / 2;
      return {
        baseline: avgSpend,
        method: 'avg_2023_2024',
        years: ['2023', '2024'],
        details: `Average of 2023 ($${spend2023.toFixed(2)}) and 2024 ($${spend2024.toFixed(2)}): $${avgSpend.toFixed(2)}`
      };
    }
    
    // FALLBACK 1: Use 2024 only if 2023 unavailable
    if (spend2024 > 0) {
      return {
        baseline: spend2024,
        method: 'year_2024',
        years: ['2024'],
        details: `2024 spend only (2023 unavailable): $${spend2024.toFixed(2)}`
      };
    }
    
    // FALLBACK 2: Use 2023 only if 2024 unavailable
    if (spend2023 > 0) {
      return {
        baseline: spend2023,
        method: 'year_2023',
        years: ['2023'],
        details: `2023 spend only (2024 unavailable): $${spend2023.toFixed(2)}`
      };
    }
    
    return {
      baseline: 0,
      method: 'fallback',
      years: [],
      details: 'Could not calculate average - no 2023 or 2024 data available'
    };
  }
  
  /**
   * Parse evidence_data_json to extract summary metrics
   */
  static parseEvidenceData(evidenceDataJson: any): EvidenceMetrics {
    let evidenceData: any[] = [];
    
    // Handle different formats
    if (typeof evidenceDataJson === 'string') {
      try {
        evidenceData = JSON.parse(evidenceDataJson);
      } catch (e) {
        console.error('Failed to parse evidence_data_json:', e);
      }
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson;
    }
    
    // Extract summary metrics
    const summaryRows = evidenceData.filter(row => row._summary_row === true);
    const dataRows = evidenceData.filter(row => !row._summary_row);
    
    const totalSpend = summaryRows.find(m => m.metric === 'TOTAL_SPEND')?.value || 0;
    const transactionCount = summaryRows.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 0;
    
    // Extract unique dimensions from data rows
    const suppliers = new Set(dataRows.map(r => r.supplier || r.baan_supplier).filter(Boolean));
    const commodities = new Set(dataRows.map(r => r.commodity || r.baan_commodity).filter(Boolean));
    const entities = new Set(dataRows.map(r => r.hfm_entity || r.coupa_hfm_entity).filter(Boolean));
    const costGroups = new Set(dataRows.map(r => r.hfm_cost_group || r.coupa_hfm_cost_group).filter(Boolean));
    
    // Determine data source based on presence of HFM hierarchy fields (most reliable indicator)
    let dataSource: 'baan' | 'coupa' | 'p2p' | 'mixed' = 'mixed';
    if (entities.size > 0 || costGroups.size > 0) {
      // Coupa data always has HFM entity/cost group fields
      dataSource = 'coupa';
    } else if (commodities.size > 0 || suppliers.size > 0) {
      // Baan data has commodity/supplier fields but no HFM hierarchy
      dataSource = 'baan';
    }
    
    // Extract time period from data
    const dates = dataRows
      .map(r => r.invoice_created_date || r.fiscal_day || r.date)
      .filter(Boolean)
      .sort();
    
    const years = new Set(dataRows.map(r => r.year || r.fiscal_year_number).filter(Boolean));
    const quarters = new Set(dataRows.map(r => r.quarter).filter(Boolean));
    const months = new Set(dataRows.map(r => r.month || r.fiscal_year_month).filter(Boolean));
    
    return {
      totalSpend,
      transactionCount,
      supplierCount: suppliers.size,
      commodityCount: commodities.size,
      entityCount: entities.size,
      costGroupCount: costGroups.size,
      timePeriod: {
        startDate: dates.length > 0 ? dates[0] : null,
        endDate: dates.length > 0 ? dates[dates.length - 1] : null,
        fiscalYear: years.size === 1 ? Array.from(years)[0] as number : null,
        fiscalQuarter: quarters.size === 1 ? Array.from(quarters)[0] as string : null,
        fiscalMonth: months.size === 1 ? Array.from(months)[0] as string : null,
      },
      dataSource
    };
  }
  
  /**
   * Query validation tables to find matching baseline
   */
  static async findValidationMatch(
    evidenceMetrics: EvidenceMetrics,
    insightContext: {
      commodity?: string;
      supplier?: string;
      entity?: string;
      costGroup?: string;
      account?: string;
    }
  ): Promise<ValidationMatch | null> {
    try {
      // Strategy 1: Try exact match in annual_baseline_reference
      if (insightContext.commodity && evidenceMetrics.timePeriod.fiscalYear) {
        const result = await Database.query(`
          SELECT 
            annual_spend as validated_baseline,
            transaction_count as validated_transaction_count,
            category_type,
            category_value
          FROM annual_baseline_reference
          WHERE 
            data_source = $1
            AND fiscal_year = $2
            AND category_type = 'commodity'
            AND category_value = $3
          LIMIT 1
        `, [evidenceMetrics.dataSource, evidenceMetrics.timePeriod.fiscalYear, insightContext.commodity]);
        
        if (result.rows.length > 0) {
          const row = result.rows[0];
          const variancePercent = Math.abs((evidenceMetrics.totalSpend - row.validated_baseline) / row.validated_baseline * 100);
          
          return {
            validationSource: 'annual_baseline_reference',
            matchType: variancePercent < 2 ? 'exact' : 'category',
            validatedBaseline: parseFloat(row.validated_baseline),
            validatedTransactionCount: row.validated_transaction_count,
            variancePercent,
            matchDetails: {
              commodity: insightContext.commodity
            }
          };
        }
      }
      
      // Strategy 2: Try HFM hierarchy match for Coupa data
      if (insightContext.entity && evidenceMetrics.timePeriod.fiscalYear) {
        // Build WHERE clause based on what context we have
        const whereConditions = [
          'data_source = $1',
          'fiscal_year = $2',
          'hfm_entity = $3'
        ];
        const params: any[] = ['coupa', evidenceMetrics.timePeriod.fiscalYear, insightContext.entity];
        
        // Only filter by cost group if explicitly provided
        if (insightContext.costGroup) {
          whereConditions.push(`hfm_cost_group = $${params.length + 1}`);
          params.push(insightContext.costGroup);
        }
        
        const result = await Database.query(`
          SELECT 
            SUM(total_spend) as validated_baseline,
            SUM(transaction_count) as validated_transaction_count,
            MIN(hfm_entity) as hfm_entity,
            MIN(hfm_cost_group) as hfm_cost_group
          FROM hfm_hierarchy_validation
          WHERE ${whereConditions.join(' AND ')}
          HAVING SUM(total_spend) IS NOT NULL
        `, params);
        
        if (result.rows.length > 0 && result.rows[0].validated_baseline != null) {
          const row = result.rows[0];
          const variancePercent = Math.abs((evidenceMetrics.totalSpend - row.validated_baseline) / row.validated_baseline * 100);
          
          return {
            validationSource: 'hfm_hierarchy_validation',
            matchType: variancePercent < 2 ? 'exact' : 'hierarchy',
            validatedBaseline: parseFloat(row.validated_baseline),
            validatedTransactionCount: row.validated_transaction_count,
            variancePercent,
            matchDetails: {
              entity: row.hfm_entity,
              costGroup: row.hfm_cost_group
            }
          };
        }
      }
      
      // Strategy 3: Try supplier-level match
      if (insightContext.supplier && evidenceMetrics.timePeriod.fiscalYear) {
        const result = await Database.query(`
          SELECT 
            annual_spend as validated_baseline,
            transaction_count as validated_transaction_count,
            category_value as supplier
          FROM annual_baseline_reference
          WHERE 
            data_source = 'baan'
            AND fiscal_year = $1
            AND category_type = 'supplier'
            AND category_value = $2
          LIMIT 1
        `, [evidenceMetrics.timePeriod.fiscalYear, insightContext.supplier]);
        
        if (result.rows.length > 0) {
          const row = result.rows[0];
          const variancePercent = Math.abs((evidenceMetrics.totalSpend - row.validated_baseline) / row.validated_baseline * 100);
          
          return {
            validationSource: 'annual_baseline_reference',
            matchType: variancePercent < 2 ? 'exact' : 'category',
            validatedBaseline: parseFloat(row.validated_baseline),
            validatedTransactionCount: row.validated_transaction_count,
            variancePercent,
            matchDetails: {
              supplier: row.supplier
            }
          };
        }
      }
      
      return null;
    } catch (error) {
      console.error('Error finding validation match:', error);
      return null;
    }
  }
  
  /**
   * Calculate annualization factors
   */
  static calculateAnnualization(evidenceMetrics: EvidenceMetrics): AnnualizationFactors | null {
    const { timePeriod, totalSpend } = evidenceMetrics;
    
    // Determine period length
    let monthsInPeriod = 12; // Default to full year
    let rawPeriod = `FY ${timePeriod.fiscalYear}`;
    
    if (timePeriod.fiscalQuarter) {
      monthsInPeriod = 3;
      rawPeriod = `${timePeriod.fiscalQuarter} ${timePeriod.fiscalYear}`;
    } else if (timePeriod.fiscalMonth) {
      monthsInPeriod = 1;
      rawPeriod = timePeriod.fiscalMonth;
    } else if (timePeriod.startDate && timePeriod.endDate) {
      const start = new Date(timePeriod.startDate);
      const end = new Date(timePeriod.endDate);
      const diffMonths = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()) + 1;
      monthsInPeriod = Math.max(1, diffMonths);
      rawPeriod = `${timePeriod.startDate} to ${timePeriod.endDate}`;
    }
    
    const annualizationFactor = 12 / monthsInPeriod;
    const annualizedBaseline = totalSpend * annualizationFactor;
    
    return {
      rawPeriod,
      rawBaseline: totalSpend,
      monthsInPeriod,
      annualizationFactor,
      annualizedBaseline,
      calculationFormula: `${totalSpend.toLocaleString('en-US', {style: 'currency', currency: 'USD'})} × (12 / ${monthsInPeriod}) = ${annualizedBaseline.toLocaleString('en-US', {style: 'currency', currency: 'USD'})}`
    };
  }
  
  /**
   * Generate complete baseline traceability report
   */
  static async generateTraceabilityReport(
    evidenceDataJson: any,
    insightContext: {
      commodity?: string;
      supplier?: string;
      entity?: string;
      costGroup?: string;
      account?: string;
    }
  ): Promise<BaselineTraceabilityReport> {
    // Step 1: Parse evidence data
    const evidenceMetrics = this.parseEvidenceData(evidenceDataJson);
    
    // Step 2: Find validation matches
    const validationMatch = await this.findValidationMatch(evidenceMetrics, insightContext);
    
    // Step 3: Calculate annualization
    const annualization = this.calculateAnnualization(evidenceMetrics);
    
    // Step 4: Determine final baseline and status
    let finalBaseline = evidenceMetrics.totalSpend;
    let finalTransactionCount = evidenceMetrics.transactionCount;
    let traceabilityStatus: 'validated' | 'subset' | 'fallback' | 'mismatch' = 'fallback';
    let confidenceScore = 50; // Base confidence
    const warnings: string[] = [];
    const sourceChain: string[] = ['evidence_data_json'];
    
    if (validationMatch) {
      sourceChain.push(validationMatch.validationSource);
      
      if (validationMatch.matchType === 'exact' && validationMatch.variancePercent < 2) {
        traceabilityStatus = 'validated';
        confidenceScore = 95;
        finalBaseline = validationMatch.validatedBaseline;
        finalTransactionCount = validationMatch.validatedTransactionCount;
      } else if (validationMatch.variancePercent >= 5 && validationMatch.variancePercent <= 95) {
        // Evidence is a subset of full category
        traceabilityStatus = 'subset';
        confidenceScore = 85;
        warnings.push(`Evidence represents ${(evidenceMetrics.totalSpend / validationMatch.validatedBaseline * 100).toFixed(0)}% of full ${insightContext.commodity || insightContext.entity || 'category'} baseline`);
      } else if (validationMatch.variancePercent > 10) {
        traceabilityStatus = 'mismatch';
        confidenceScore = 60;
        warnings.push(`Significant variance (${validationMatch.variancePercent.toFixed(1)}%) between evidence and validation data`);
      }
    } else {
      warnings.push('No validation match found - using evidence data as baseline');
    }
    
    if (evidenceMetrics.transactionCount === 0) {
      warnings.push('Transaction count is 0 - baseline may not be reliable');
      confidenceScore -= 20;
    }
    
    sourceChain.push('calculation_methodology.baseline_validation');
    
    return {
      evidenceMetrics,
      validationMatches: validationMatch ? [validationMatch] : [],
      annualization,
      finalBaseline,
      finalTransactionCount,
      confidenceScore: Math.max(0, Math.min(100, confidenceScore)),
      traceabilityStatus,
      warnings,
      sourceChain
    };
  }
}
