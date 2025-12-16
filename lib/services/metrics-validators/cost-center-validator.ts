/**
 * Cost Center Validator
 * 
 * Cross-checks claims against cost_center_efficiency_metrics
 * Validates cost center and entity-level cost savings claims
 */

import { Database } from '../../database';

export interface CostCenterValidation {
  hfm_entity?: string;
  cost_center?: string;
  hfm_cost_group?: string;
  fim_account?: string;
  claim_type: 'efficiency' | 'consolidation' | 'budget_control' | 'other';
  claimed_savings: number;
  validation_passed: boolean;
  confidence: number; // 0-100
  metrics_found: {
    total_spend: number;
    transaction_count: number;
    spend_per_transaction: number;
    budget_variance: number;
    yoy_spend_growth: number;
    commodity_alignment: string;
  } | null;
  issues: string[];
  recommendations: string[];
}

export interface BulkCostCenterValidation {
  total_centers: number;
  validated_centers: number;
  avg_confidence: number;
  total_claimed_savings: number;
  validated_savings: number;
  centers: CostCenterValidation[];
}

export class CostCenterValidator {
  
  /**
   * Validate a cost center savings claim against pre-aggregated metrics
   */
  static async validateCostCenterClaim(params: {
    hfm_entity?: string;
    cost_center?: string;
    hfm_cost_group?: string;
    fim_account?: string;
    claim_type: 'efficiency' | 'consolidation' | 'budget_control' | 'other';
    claimed_savings: number;
  }): Promise<CostCenterValidation> {
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Build WHERE clause
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.cost_center) {
      conditions.push(`cost_center = $${paramIndex}`);
      values.push(params.cost_center);
      paramIndex++;
    }

    if (params.hfm_cost_group) {
      conditions.push(`hfm_cost_group = $${paramIndex}`);
      values.push(params.hfm_cost_group);
      paramIndex++;
    }

    if (params.fim_account) {
      conditions.push(`fim_account = $${paramIndex}`);
      values.push(params.fim_account);
      paramIndex++;
    }

    if (conditions.length === 0) {
      return {
        hfm_entity: params.hfm_entity,
        cost_center: params.cost_center,
        hfm_cost_group: params.hfm_cost_group,
        fim_account: params.fim_account,
        claim_type: params.claim_type,
        claimed_savings: params.claimed_savings,
        validation_passed: false,
        confidence: 0,
        metrics_found: null,
        issues: ['No cost center parameters provided'],
        recommendations: ['Provide at least one: hfm_entity, cost_center, hfm_cost_group, or fim_account']
      };
    }

    // Query metrics
    const query = `
      SELECT 
        hfm_entity,
        cost_center,
        hfm_cost_group,
        fim_account,
        total_spend,
        transaction_count,
        spend_per_transaction,
        budget_variance,
        yoy_spend_growth,
        commodity_alignment
      FROM cost_center_efficiency_metrics
      WHERE ${conditions.join(' AND ')}
      ORDER BY total_spend DESC
      LIMIT 1
    `;

    const metricsResult = await Database.query(query, values);

    if (metricsResult.rows.length === 0) {
      return {
        hfm_entity: params.hfm_entity,
        cost_center: params.cost_center,
        hfm_cost_group: params.hfm_cost_group,
        fim_account: params.fim_account,
        claim_type: params.claim_type,
        claimed_savings: params.claimed_savings,
        validation_passed: false,
        confidence: 0,
        metrics_found: null,
        issues: ['Cost center not found in cost_center_efficiency_metrics table'],
        recommendations: ['Verify cost center, entity, or account code', 'Check if cost center has recent activity']
      };
    }

    const metrics = metricsResult.rows[0];

    // Validate claim based on type
    let validationPassed = false;
    let confidence = 0;

    switch (params.claim_type) {
      case 'efficiency':
        ({ validationPassed, confidence, issues, recommendations } = this.validateEfficiencyClaim(
          metrics,
          params.claimed_savings,
          issues,
          recommendations
        ));
        break;

      case 'consolidation':
        ({ validationPassed, confidence, issues, recommendations } = this.validateConsolidationClaim(
          metrics,
          params.claimed_savings,
          issues,
          recommendations
        ));
        break;

      case 'budget_control':
        ({ validationPassed, confidence, issues, recommendations } = this.validateBudgetControlClaim(
          metrics,
          params.claimed_savings,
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
      hfm_entity: metrics.hfm_entity,
      cost_center: metrics.cost_center,
      hfm_cost_group: metrics.hfm_cost_group,
      fim_account: metrics.fim_account,
      claim_type: params.claim_type,
      claimed_savings: params.claimed_savings,
      validation_passed: validationPassed,
      confidence,
      metrics_found: {
        total_spend: parseFloat(metrics.total_spend || 0),
        transaction_count: parseInt(metrics.transaction_count || 0),
        spend_per_transaction: parseFloat(metrics.spend_per_transaction || 0),
        budget_variance: parseFloat(metrics.budget_variance || 0),
        yoy_spend_growth: parseFloat(metrics.yoy_spend_growth || 0),
        commodity_alignment: metrics.commodity_alignment || 'N/A'
      },
      issues,
      recommendations
    };
  }

  /**
   * Validate efficiency claim
   */
  private static validateEfficiencyClaim(
    metrics: any,
    claimedSavings: number,
    issues: string[],
    recommendations: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[] } {
    const totalSpend = parseFloat(metrics.total_spend || 0);
    const savingsPercentage = totalSpend > 0 ? (claimedSavings / totalSpend) * 100 : 0;
    const yoyGrowth = parseFloat(metrics.yoy_spend_growth || 0);

    // Efficiency improvements typically yield 3-12% savings
    if (savingsPercentage < 3) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected efficiency range (3-12%)`);
      return { validationPassed: false, confidence: 60, issues, recommendations };
    }

    if (savingsPercentage > 12) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical efficiency range (3-12%)`);
      recommendations.push('High efficiency claim - verify process changes and implementation timeline');
      return { validationPassed: true, confidence: 70, issues, recommendations };
    }

    // Check if YoY growth supports efficiency claim
    if (yoyGrowth > 0) {
      recommendations.push(`Spend grew ${yoyGrowth.toFixed(1)}% YoY - efficiency gains may be offset by volume increases`);
    }

    return { validationPassed: true, confidence: 90, issues, recommendations };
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
    const transactionCount = parseInt(metrics.transaction_count || 0);

    // Consolidation typically yields 5-10% savings
    if (savingsPercentage < 5) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected consolidation range (5-10%)`);
      return { validationPassed: false, confidence: 65, issues, recommendations };
    }

    if (savingsPercentage > 10) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical consolidation range (5-10%)`);
      recommendations.push('High consolidation savings - verify supplier count reduction and volume commitments');
      return { validationPassed: true, confidence: 75, issues, recommendations };
    }

    // Check transaction density
    const spendPerTransaction = parseFloat(metrics.spend_per_transaction || 0);
    if (spendPerTransaction < 1000) {
      recommendations.push('Low spend per transaction - consolidation may have limited impact');
    }

    return { validationPassed: true, confidence: 92, issues, recommendations };
  }

  /**
   * Validate budget control claim
   */
  private static validateBudgetControlClaim(
    metrics: any,
    claimedSavings: number,
    issues: string[],
    recommendations: string[]
  ): { validationPassed: boolean; confidence: number; issues: string[]; recommendations: string[] } {
    const totalSpend = parseFloat(metrics.total_spend || 0);
    const savingsPercentage = totalSpend > 0 ? (claimedSavings / totalSpend) * 100 : 0;
    const budgetVariance = parseFloat(metrics.budget_variance || 0);

    // Check budget variance alignment
    if (budgetVariance > 0) {
      issues.push(`Positive budget variance (${budgetVariance.toFixed(1)}%) contradicts budget control claim`);
      return { validationPassed: false, confidence: 30, issues, recommendations };
    }

    // Budget control typically yields 2-8% savings
    if (savingsPercentage < 2) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) below expected budget control range (2-8%)`);
      return { validationPassed: false, confidence: 60, issues, recommendations };
    }

    if (savingsPercentage > 8) {
      issues.push(`Claimed savings (${savingsPercentage.toFixed(1)}%) above typical budget control range (2-8%)`);
      recommendations.push('High budget control savings - verify controls and approval processes');
      return { validationPassed: true, confidence: 70, issues, recommendations };
    }

    // Good alignment
    if (Math.abs(budgetVariance) >= savingsPercentage * 0.8) {
      return { validationPassed: true, confidence: 95, issues, recommendations };
    }

    return { validationPassed: true, confidence: 85, issues, recommendations };
  }

  /**
   * Validate multiple cost center claims in bulk
   */
  static async validateCostCenterClaimsBulk(
    claims: Array<{
      hfm_entity?: string;
      cost_center?: string;
      hfm_cost_group?: string;
      fim_account?: string;
      claim_type: 'efficiency' | 'consolidation' | 'budget_control' | 'other';
      claimed_savings: number;
    }>
  ): Promise<BulkCostCenterValidation> {
    const results: CostCenterValidation[] = [];

    for (const claim of claims) {
      const result = await this.validateCostCenterClaim(claim);
      results.push(result);
    }

    const validatedCount = results.filter(r => r.validation_passed).length;
    const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;
    const totalClaimed = results.reduce((sum, r) => sum + r.claimed_savings, 0);
    const validatedSavings = results
      .filter(r => r.validation_passed)
      .reduce((sum, r) => sum + r.claimed_savings, 0);

    return {
      total_centers: results.length,
      validated_centers: validatedCount,
      avg_confidence: Math.round(avgConfidence),
      total_claimed_savings: totalClaimed,
      validated_savings: validatedSavings,
      centers: results
    };
  }

  /**
   * Get cost center performance summary
   */
  static async getCostCenterPerformanceSummary(params: {
    hfm_entity?: string;
    cost_center?: string;
  }): Promise<any[]> {
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.cost_center) {
      conditions.push(`cost_center = $${paramIndex}`);
      values.push(params.cost_center);
      paramIndex++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await Database.query(`
      SELECT 
        hfm_entity,
        cost_center,
        hfm_cost_group,
        fim_account,
        total_spend,
        transaction_count,
        spend_per_transaction,
        budget_variance,
        yoy_spend_growth,
        commodity_alignment
      FROM cost_center_efficiency_metrics
      ${whereClause}
      ORDER BY total_spend DESC
      LIMIT 20
    `, values);

    return result.rows;
  }

  /**
   * Check if cost center has sufficient data for validation
   */
  static async hasCostCenterData(params: {
    hfm_entity?: string;
    cost_center?: string;
  }): Promise<boolean> {
    const conditions: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (params.hfm_entity) {
      conditions.push(`hfm_entity = $${paramIndex}`);
      values.push(params.hfm_entity);
      paramIndex++;
    }

    if (params.cost_center) {
      conditions.push(`cost_center = $${paramIndex}`);
      values.push(params.cost_center);
      paramIndex++;
    }

    if (conditions.length === 0) return false;

    const result = await Database.query(`
      SELECT COUNT(*) as count
      FROM cost_center_efficiency_metrics
      WHERE ${conditions.join(' AND ')}
    `, values);

    return parseInt(result.rows[0]?.count || '0') > 0;
  }
}
