/**
 * Temporal Validator
 * 
 * Validates seasonality claims against temporal_spend_trends
 * Cross-checks temporal patterns and trend-based savings claims
 */

import { Database } from '../../database';

export interface TemporalValidation {
  fiscal_year_month?: string;
  hfm_entity?: string;
  commodity?: string;
  claim_type: 'seasonality' | 'trend' | 'volatility' | 'growth' | 'other';
  claimed_pattern: string; // e.g., "Q4 spike", "steady decline", "high volatility"
  validation_passed: boolean;
  confidence: number; // 0-100
  metrics_found: {
    total_spend: number;
    transaction_count: number;
    mom_growth: number;
    seasonality_score: number;
    spend_volatility: number;
    top_supplier: string;
  } | null;
  detected_patterns: string[];
  issues: string[];
  recommendations: string[];
}

export interface BulkTemporalValidation {
  total_periods: number;
  validated_periods: number;
  avg_confidence: number;
  patterns: TemporalValidation[];
}

export class TemporalValidator {
  
  /**
   * Validate a temporal claim against pre-aggregated trends
   */
  static async validateTemporalClaim(params: {
    fiscal_year_month?: string;
    hfm_entity?: string;
    commodity?: string;
    claim_type: 'seasonality' | 'trend' | 'volatility' | 'growth' | 'other';
    claimed_pattern: string;
  }): Promise<TemporalValidation> {
    const issues: string[] = [];
    const recommendations: string[] = [];
    const detectedPatterns: string[] = [];

    // Build WHERE clause
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.fiscal_year_month) {
      conditions.push(`fiscal_year_month = $${paramIndex}`);
      values.push(params.fiscal_year_month);
      paramIndex++;
    }

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.commodity) {
      conditions.push(`commodity ILIKE $${paramIndex}`);
      values.push(`%${params.commodity}%`);
      paramIndex++;
    }

    // Get temporal trends (last 12 months)
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    const query = `
      SELECT 
        fiscal_year_month,
        hfm_entity,
        commodity,
        total_spend,
        transaction_count,
        mom_growth,
        seasonality_score,
        spend_volatility,
        top_supplier
      FROM temporal_spend_trends
      ${whereClause}
      ORDER BY fiscal_year_month DESC
      LIMIT 12
    `;

    const metricsResult = await Database.query(query, values);

    if (metricsResult.rows.length === 0) {
      return {
        fiscal_year_month: params.fiscal_year_month,
        hfm_entity: params.hfm_entity,
        commodity: params.commodity,
        claim_type: params.claim_type,
        claimed_pattern: params.claimed_pattern,
        validation_passed: false,
        confidence: 0,
        metrics_found: null,
        detected_patterns: [],
        issues: ['No temporal trends found in temporal_spend_trends table'],
        recommendations: ['Verify entity, commodity, or time period', 'Check if data exists for specified filters']
      };
    }

    const trends = metricsResult.rows;
    const latestMetrics = trends[0];

    // Analyze trends based on claim type
    let validationPassed = false;
    let confidence = 0;

    switch (params.claim_type) {
      case 'seasonality':
        ({ validationPassed, confidence, issues, recommendations, detectedPatterns } = 
          this.validateSeasonalityClaim(trends, params.claimed_pattern, issues, recommendations, detectedPatterns));
        break;

      case 'trend':
        ({ validationPassed, confidence, issues, recommendations, detectedPatterns } = 
          this.validateTrendClaim(trends, params.claimed_pattern, issues, recommendations, detectedPatterns));
        break;

      case 'volatility':
        ({ validationPassed, confidence, issues, recommendations, detectedPatterns } = 
          this.validateVolatilityClaim(trends, params.claimed_pattern, issues, recommendations, detectedPatterns));
        break;

      case 'growth':
        ({ validationPassed, confidence, issues, recommendations, detectedPatterns } = 
          this.validateGrowthClaim(trends, params.claimed_pattern, issues, recommendations, detectedPatterns));
        break;

      default:
        validationPassed = true;
        confidence = 70;
        recommendations.push('Generic claim type - manual verification recommended');
    }

    return {
      fiscal_year_month: latestMetrics.fiscal_year_month,
      hfm_entity: latestMetrics.hfm_entity,
      commodity: latestMetrics.commodity,
      claim_type: params.claim_type,
      claimed_pattern: params.claimed_pattern,
      validation_passed: validationPassed,
      confidence,
      metrics_found: {
        total_spend: parseFloat(latestMetrics.total_spend || 0),
        transaction_count: parseInt(latestMetrics.transaction_count || 0),
        mom_growth: parseFloat(latestMetrics.mom_growth || 0),
        seasonality_score: parseFloat(latestMetrics.seasonality_score || 0),
        spend_volatility: parseFloat(latestMetrics.spend_volatility || 0),
        top_supplier: latestMetrics.top_supplier || 'N/A'
      },
      detected_patterns: detectedPatterns,
      issues,
      recommendations
    };
  }

  /**
   * Validate seasonality claim
   */
  private static validateSeasonalityClaim(
    trends: any[],
    claimedPattern: string,
    issues: string[],
    recommendations: string[],
    detectedPatterns: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[]; detectedPatterns: string[] } {
    
    // Calculate average seasonality score
    const avgSeasonalityScore = trends.reduce((sum, t) => sum + parseFloat(t.seasonality_score || 0), 0) / trends.length;

    if (avgSeasonalityScore < 0.3) {
      detectedPatterns.push('Low seasonality - spending is relatively consistent throughout the year');
      
      if (claimedPattern.toLowerCase().includes('seasonal') || claimedPattern.toLowerCase().includes('spike')) {
        issues.push(`Claimed seasonal pattern not supported by data (seasonality score: ${avgSeasonalityScore.toFixed(2)})`);
        return { validationPassed: false, confidence: 40, issues, recommendations, detectedPatterns };
      }
    } else if (avgSeasonalityScore >= 0.3 && avgSeasonalityScore < 0.6) {
      detectedPatterns.push('Moderate seasonality - some variation in spending patterns');
    } else {
      detectedPatterns.push('High seasonality - significant spending variation across periods');
    }

    // Check for specific patterns
    const monthlyGrowth = trends.map(t => parseFloat(t.mom_growth || 0));
    const maxGrowth = Math.max(...monthlyGrowth);
    const minGrowth = Math.min(...monthlyGrowth);

    if (maxGrowth > 20) {
      detectedPatterns.push(`Peak growth period: ${maxGrowth.toFixed(1)}% month-over-month`);
    }

    if (minGrowth < -20) {
      detectedPatterns.push(`Significant decline period: ${minGrowth.toFixed(1)}% month-over-month`);
    }

    // Pattern matching
    const patternLower = claimedPattern.toLowerCase();
    let patternMatches = false;

    if (patternLower.includes('q4') || patternLower.includes('year-end')) {
      const q4Months = trends.filter(t => {
        const month = t.fiscal_year_month.split('-')[1];
        return ['10', '11', '12'].includes(month);
      });
      const q4AvgGrowth = q4Months.reduce((sum, m) => sum + parseFloat(m.mom_growth || 0), 0) / q4Months.length;
      
      if (q4AvgGrowth > 10) {
        detectedPatterns.push('Q4 spending spike detected');
        patternMatches = true;
      }
    }

    if (patternLower.includes('decline') || patternLower.includes('decrease')) {
      const avgGrowth = monthlyGrowth.reduce((sum, g) => sum + g, 0) / monthlyGrowth.length;
      if (avgGrowth < -5) {
        detectedPatterns.push('Declining trend detected');
        patternMatches = true;
      }
    }

    if (patternLower.includes('stable') || patternLower.includes('consistent')) {
      const volatility = Math.sqrt(monthlyGrowth.reduce((sum, g) => sum + g * g, 0) / monthlyGrowth.length);
      if (volatility < 10) {
        detectedPatterns.push('Stable spending pattern detected');
        patternMatches = true;
      }
    }

    if (patternMatches) {
      return { validationPassed: true, confidence: 92, issues, recommendations, detectedPatterns };
    }

    if (avgSeasonalityScore > 0.5) {
      recommendations.push('High seasonality detected - consider timing optimizations for cost savings');
      return { validationPassed: true, confidence: 75, issues, recommendations, detectedPatterns };
    }

    return { validationPassed: true, confidence: 70, issues, recommendations, detectedPatterns };
  }

  /**
   * Validate trend claim
   */
  private static validateTrendClaim(
    trends: any[],
    claimedPattern: string,
    issues: string[],
    recommendations: string[],
    detectedPatterns: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[]; detectedPatterns: string[] } {
    
    const monthlyGrowth = trends.map(t => parseFloat(t.mom_growth || 0));
    const avgGrowth = monthlyGrowth.reduce((sum, g) => sum + g, 0) / monthlyGrowth.length;

    // Detect overall trend
    if (avgGrowth > 5) {
      detectedPatterns.push(`Upward trend: ${avgGrowth.toFixed(1)}% average MoM growth`);
    } else if (avgGrowth < -5) {
      detectedPatterns.push(`Downward trend: ${avgGrowth.toFixed(1)}% average MoM decline`);
    } else {
      detectedPatterns.push('Flat trend: minimal overall growth');
    }

    // Check if claimed pattern matches
    const patternLower = claimedPattern.toLowerCase();
    let confidence = 70;

    if ((patternLower.includes('increas') || patternLower.includes('grow')) && avgGrowth > 5) {
      confidence = 95;
    } else if ((patternLower.includes('decreas') || patternLower.includes('decline')) && avgGrowth < -5) {
      confidence = 95;
    } else if ((patternLower.includes('stable') || patternLower.includes('flat')) && Math.abs(avgGrowth) < 5) {
      confidence = 95;
    } else {
      issues.push(`Claimed trend "${claimedPattern}" not fully supported by data (avg growth: ${avgGrowth.toFixed(1)}%)`);
      confidence = 65;
    }

    return { validationPassed: true, confidence, issues, recommendations, detectedPatterns };
  }

  /**
   * Validate volatility claim
   */
  private static validateVolatilityClaim(
    trends: any[],
    claimedPattern: string,
    issues: string[],
    recommendations: string[],
    detectedPatterns: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[]; detectedPatterns: string[] } {
    
    const avgVolatility = trends.reduce((sum, t) => sum + parseFloat(t.spend_volatility || 0), 0) / trends.length;

    if (avgVolatility < 0.15) {
      detectedPatterns.push('Low volatility - spending is predictable');
    } else if (avgVolatility < 0.30) {
      detectedPatterns.push('Moderate volatility - some spending variability');
    } else {
      detectedPatterns.push('High volatility - unpredictable spending patterns');
    }

    const patternLower = claimedPattern.toLowerCase();
    let confidence = 70;

    if (patternLower.includes('volatile') || patternLower.includes('erratic')) {
      if (avgVolatility > 0.25) {
        confidence = 93;
      } else {
        issues.push(`Claimed high volatility not supported (volatility: ${avgVolatility.toFixed(2)})`);
        confidence = 60;
      }
    } else if (patternLower.includes('stable') || patternLower.includes('consistent')) {
      if (avgVolatility < 0.20) {
        confidence = 93;
      } else {
        issues.push(`Claimed stability not supported (volatility: ${avgVolatility.toFixed(2)})`);
        confidence = 60;
      }
    }

    if (avgVolatility > 0.30) {
      recommendations.push('High spending volatility - investigate root causes and implement controls');
    }

    return { validationPassed: true, confidence, issues, recommendations, detectedPatterns };
  }

  /**
   * Validate growth claim
   */
  private static validateGrowthClaim(
    trends: any[],
    claimedPattern: string,
    issues: string[],
    recommendations: string[],
    detectedPatterns: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[]; detectedPatterns: string[] } {
    
    const monthlyGrowth = trends.map(t => parseFloat(t.mom_growth || 0));
    const avgGrowth = monthlyGrowth.reduce((sum, g) => sum + g, 0) / monthlyGrowth.length;
    const maxGrowth = Math.max(...monthlyGrowth);
    const minGrowth = Math.min(...monthlyGrowth);

    detectedPatterns.push(`Average MoM growth: ${avgGrowth.toFixed(1)}%`);
    detectedPatterns.push(`Range: ${minGrowth.toFixed(1)}% to ${maxGrowth.toFixed(1)}%`);

    let confidence = 70;

    // Extract claimed growth rate from pattern
    const growthMatch = claimedPattern.match(/(\d+)%/);
    if (growthMatch) {
      const claimedRate = parseFloat(growthMatch[1]);
      const difference = Math.abs(avgGrowth - claimedRate);
      
      if (difference < 2) {
        confidence = 95;
      } else if (difference < 5) {
        confidence = 85;
      } else {
        issues.push(`Claimed growth rate ${claimedRate}% differs from actual ${avgGrowth.toFixed(1)}%`);
        confidence = 65;
      }
    }

    return { validationPassed: true, confidence, issues, recommendations, detectedPatterns };
  }

  /**
   * Get temporal trends summary
   */
  static async getTemporalTrendsSummary(params: {
    hfm_entity?: string;
    commodity?: string;
    months?: number;
  }): Promise<any[]> {
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.commodity) {
      conditions.push(`commodity ILIKE $${paramIndex}`);
      values.push(`%${params.commodity}%`);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = params.months || 12;

    const result = await Database.query(`
      SELECT 
        fiscal_year_month,
        hfm_entity,
        commodity,
        total_spend,
        transaction_count,
        mom_growth,
        seasonality_score,
        spend_volatility,
        top_supplier
      FROM temporal_spend_trends
      ${whereClause}
      ORDER BY fiscal_year_month DESC
      LIMIT $${paramIndex}
    `, [...values, limit]);

    return result.rows;
  }

  /**
   * Check if temporal data exists
   */
  static async hasTemporalData(params: {
    hfm_entity?: string;
    commodity?: string;
  }): Promise<boolean> {
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.commodity) {
      conditions.push(`commodity ILIKE $${paramIndex}`);
      values.push(`%${params.commodity}%`);
      paramIndex++;
    }

    if (conditions.length === 0) return true; // No filters = data exists

    const result = await Database.query(`
      SELECT COUNT(*) as count
      FROM temporal_spend_trends
      WHERE ${conditions.join(' AND ')}
    `, values);

    return parseInt(result.rows[0]?.count || '0') > 0;
  }
}
