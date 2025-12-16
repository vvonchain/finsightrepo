/**
 * Supplier Metrics Validator
 * 
 * Cross-checks claims against supplier_performance_metrics
 * Validates supplier-related cost savings claims
 */

import { Database } from '../../database';

export interface SupplierMetricsValidation {
  supplier: string;
  claim_type: 'consolidation' | 'volume_discount' | 'price_reduction' | 'other';
  claimed_savings: number;
  validation_passed: boolean;
  confidence: number; // 0-100
  metrics_found: {
    total_spend: number;
    transaction_count: number;
    avg_spend_per_transaction: number;
    yoy_spend_growth: number;
    supplier_concentration: number;
    recurring_po_rate: number;
  } | null;
  issues: string[];
  recommendations: string[];
}

export interface BulkSupplierValidation {
  total_suppliers: number;
  validated_suppliers: number;
  avg_confidence: number;
  total_claimed_savings: number;
  validated_savings: number;
  suppliers: SupplierMetricsValidation[];
}

export class SupplierMetricsValidator {
  
  /**
   * Validate a supplier savings claim against pre-aggregated metrics
   */
  static async validateSupplierClaim(
    supplier: string,
    claimType: 'consolidation' | 'volume_discount' | 'price_reduction' | 'other',
    claimedSavings: number,
    commodity?: string
  ): Promise<SupplierMetricsValidation> {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Get supplier metrics
    const metricsQuery = commodity
      ? `
        SELECT 
          supplier,
          commodity,
          total_spend,
          transaction_count,
          avg_spend_per_transaction,
          yoy_spend_growth,
          supplier_concentration,
          recurring_po_rate
        FROM supplier_performance_metrics
        WHERE supplier ILIKE $1
          AND commodity ILIKE $2
        LIMIT 1
      `
      : `
        SELECT 
          supplier,
          commodity,
          total_spend,
          transaction_count,
          avg_spend_per_transaction,
          yoy_spend_growth,
          supplier_concentration,
          recurring_po_rate
        FROM supplier_performance_metrics
        WHERE supplier ILIKE $1
        ORDER BY total_spend DESC
        LIMIT 1
      `;

    const params = commodity ? [`%${supplier}%`, `%${commodity}%`] : [`%${supplier}%`];
    const metricsResult = await Database.query(metricsQuery, params);

    if (metricsResult.rows.length === 0) {
      return {
        supplier,
        claim_type: claimType,
        claimed_savings: claimedSavings,
        validation_passed: false,
        confidence: 0,
        metrics_found: null,
        issues: ['Supplier not found in supplier_performance_metrics table'],
        recommendations: ['Verify supplier name spelling', 'Check if supplier has recent transactions']
      };
    }

    const metrics = metricsResult.rows[0];

    // Validate claim based on type
    let validationPassed = false;
    let confidence = 0;

    switch (claimType) {
      case 'consolidation':
        ({ validationPassed, confidence, issues, recommendations } = this.validateConsolidationClaim(
          metrics,
          claimedSavings,
          issues,
          recommendations
        ));
        break;

      case 'volume_discount':
        ({ validationPassed, confidence, issues, recommendations } = this.validateVolumeDiscountClaim(
          metrics,
          claimedSavings,
          issues,
          recommendations
        ));
        break;

      case 'price_reduction':
        ({ validationPassed, confidence, issues, recommendations } = this.validatePriceReductionClaim(
          metrics,
          claimedSavings,
          issues,
          recommendations
        ));
        break;

      default:
        validationPassed = true;
        confidence = 70;
        recommendations.push('Generic claim type - manual verification recommended');
    }

    return {
      supplier,
      claim_type: claimType,
      claimed_savings: claimedSavings,
      validation_passed: validationPassed,
      confidence,
      metrics_found: {
        total_spend: parseFloat(metrics.total_spend || 0),
        transaction_count: parseInt(metrics.transaction_count || 0),
        avg_spend_per_transaction: parseFloat(metrics.avg_spend_per_transaction || 0),
        yoy_spend_growth: parseFloat(metrics.yoy_spend_growth || 0),
        supplier_concentration: parseFloat(metrics.supplier_concentration || 0),
        recurring_po_rate: parseFloat(metrics.recurring_po_rate || 0)
      },
      issues,
      recommendations
    };
  }

  /**
   * Validate consolidation claim
   */
  private static validateConsolidationClaim(
    metrics: any,
    claimedSavings: number,
    issues: string[],
    recommendations: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[] } {
    const totalSpend = parseFloat(metrics.total_spend || 0);
    const savingsPercentage = totalSpend > 0 ? (claimedSavings / totalSpend) * 100 : 0;

    // Consolidation typically yields 5-10% savings
    if (savingsPercentage < 5) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected consolidation range (5-10%)`);
      return { validationPassed: false, confidence: 60, issues, recommendations };
    }

    if (savingsPercentage > 10) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical consolidation range (5-10%)`);
      recommendations.push('Verify calculation - may include additional factors beyond consolidation');
      return { validationPassed: true, confidence: 75, issues, recommendations };
    }

    // Check supplier concentration
    const concentration = parseFloat(metrics.supplier_concentration || 0);
    if (concentration > 0.7) {
      recommendations.push('High supplier concentration - consolidation may have limited upside');
    }

    return { validationPassed: true, confidence: 95, issues, recommendations };
  }

  /**
   * Validate volume discount claim
   */
  private static validateVolumeDiscountClaim(
    metrics: any,
    claimedSavings: number,
    issues: string[],
    recommendations: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[] } {
    const totalSpend = parseFloat(metrics.total_spend || 0);
    const savingsPercentage = totalSpend > 0 ? (claimedSavings / totalSpend) * 100 : 0;
    const transactionCount = parseInt(metrics.transaction_count || 0);

    // Volume discounts typically yield 5-8% savings
    if (savingsPercentage < 5) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected volume discount range (5-8%)`);
      return { validationPassed: false, confidence: 60, issues, recommendations };
    }

    if (savingsPercentage > 8) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical volume discount range (5-8%)`);
      recommendations.push('Verify discount tier structure and volume commitments');
      return { validationPassed: true, confidence: 75, issues, recommendations };
    }

    // Check transaction frequency
    if (transactionCount < 50) {
      recommendations.push('Low transaction count - volume discount may be difficult to sustain');
    }

    return { validationPassed: true, confidence: 92, issues, recommendations };
  }

  /**
   * Validate price reduction claim
   */
  private static validatePriceReductionClaim(
    metrics: any,
    claimedSavings: number,
    issues: string[],
    recommendations: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[] } {
    const totalSpend = parseFloat(metrics.total_spend || 0);
    const savingsPercentage = totalSpend > 0 ? (claimedSavings / totalSpend) * 100 : 0;
    const yoyGrowth = parseFloat(metrics.yoy_spend_growth || 0);

    // Check if YoY growth aligns with price reduction claim
    if (yoyGrowth > 5) {
      issues.push(`Supplier spend grew ${yoyGrowth.toFixed(1)}% YoY - inconsistent with price reduction claim`);
      return { validationPassed: false, confidence: 40, issues, recommendations };
    }

    // Price reductions typically yield 4-15% savings
    if (savingsPercentage < 4) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected price reduction range (4-15%)`);
      return { validationPassed: false, confidence: 65, issues, recommendations };
    }

    if (savingsPercentage > 15) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical price reduction range (4-15%)`);
      recommendations.push('Exceptionally high price reduction - verify market conditions and contract terms');
      return { validationPassed: true, confidence: 70, issues, recommendations };
    }

    return { validationPassed: true, confidence: 90, issues, recommendations };
  }

  /**
   * Validate multiple supplier claims in bulk
   */
  static async validateSupplierClaimsBulk(
    claims: Array<{
      supplier: string;
      claim_type: 'consolidation' | 'volume_discount' | 'price_reduction' | 'other';
      claimed_savings: number;
      commodity?: string;
    }>
  ): Promise<BulkSupplierValidation> {
    const results: SupplierMetricsValidation[] = [];

    for (const claim of claims) {
      const result = await this.validateSupplierClaim(
        claim.supplier,
        claim.claim_type,
        claim.claimed_savings,
        claim.commodity
      );
      results.push(result);
    }

    const validatedCount = results.filter(r => r.validation_passed).length;
    const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
    const totalClaimed = results.reduce((sum, r) => sum + r.claimed_savings, 0);
    const validatedSavings = results
      .filter(r => r.validation_passed)
      .reduce((sum, r) => sum + r.claimed_savings, 0);

    return {
      total_suppliers: results.length,
      validated_suppliers: validatedCount,
      avg_confidence: Math.round(avgConfidence),
      total_claimed_savings: totalClaimed,
      validated_savings: validatedSavings,
      suppliers: results
    };
  }

  /**
   * Get supplier performance summary
   */
  static async getSupplierPerformanceSummary(supplier: string): Promise<any> {
    const result = await Database.query(`
      SELECT 
        supplier,
        commodity,
        total_spend,
        transaction_count,
        avg_spend_per_transaction,
        yoy_spend_growth,
        supplier_concentration,
        recurring_po_rate
      FROM supplier_performance_metrics
      WHERE supplier ILIKE $1
      ORDER BY total_spend DESC
    `, [`%${supplier}%`]);

    return result.rows;
  }

  /**
   * Check if supplier has sufficient data for validation
   */
  static async hasSupplierData(supplier: string): Promise<boolean> {
    const result = await Database.query(`
      SELECT COUNT(*) as count
      FROM supplier_performance_metrics
      WHERE supplier ILIKE $1
    `, [`%${supplier}%`]);

    return parseInt(result.rows[0]?.count || '0') > 0;
  }
}
