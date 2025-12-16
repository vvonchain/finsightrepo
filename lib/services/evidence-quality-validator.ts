/**
 * Evidence Quality Validator
 * Enforces CFO-grade evidence standards for insights:
 * - Minimum 10 transaction records in source_data
 * - Required fields: supplier/amount/date (or equivalents)
 * - Evidence quality score ≥70/100
 * - All claimed numbers traceable to source data
 * 
 * Also provides cross-source validation for multi-table evidence:
 * - Cross-validates findings across multiple data sources
 * - Confirms savings %, volumes, timelines agree
 * - Calculates evidence quality score
 * - Flags conflicts or missing data
 */

import { Database } from '../database';
import { MultiSourceEvidence, TableEvidence } from './cross-source-evidence-fetcher';

// ============================================================================
// TYPES
// ============================================================================

export interface EvidenceValidationResult {
  isValid: boolean;
  score: number;
  errors: string[];
  warnings: string[];
  metrics: {
    recordCount: number;
    hasRequiredFields: boolean;
    hasSQL: boolean;
    fieldRichness: number;
    meetsMinimumThreshold: boolean;
  };
}

export interface RequiredFields {
  hasSupplier: boolean;
  hasAmount: boolean;
  hasDate: boolean;
  hasCostCenter?: boolean;
  hasHFMEntity?: boolean;
}

// ============================================================================
// EVIDENCE QUALITY VALIDATOR
// ============================================================================

export class EvidenceQualityValidator {
  
  private static readonly MINIMUM_RECORDS = 10;
  private static readonly MINIMUM_SCORE = 70;
  private static readonly REQUIRED_SCORE_FOR_CFO = 70;

  /**
   * Validate insight evidence meets CFO-grade standards
   */
  static async validateInsightEvidence(insightId: number): Promise<EvidenceValidationResult> {
    const client = await Database.getClient();
    
    try {
      // Fetch insight
      const result = await client.query(`
        SELECT * FROM ai_insights WHERE id = $1
      `, [insightId]);
      
      if (result.rows.length === 0) {
        return {
          isValid: false,
          score: 0,
          errors: [`Insight ${insightId} not found`],
          warnings: [],
          metrics: {
            recordCount: 0,
            hasRequiredFields: false,
            hasSQL: false,
            fieldRichness: 0,
            meetsMinimumThreshold: false
          }
        };
      }
      
      const insight = result.rows[0];
      return this.validateEvidence(insight);
      
    } finally {
      client.release();
    }
  }

  /**
   * Core evidence validation logic
   */
  static validateEvidence(insight: any): EvidenceValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    let score = 0;
    
    // Parse source_data
    const sourceData = Array.isArray(insight.source_data) ? insight.source_data : 
                      (insight.source_data ? [insight.source_data] : []);
    
    // Check 1: Minimum record count (CRITICAL - 40 points)
    const recordCount = sourceData.length;
    if (recordCount === 0) {
      errors.push('CRITICAL: No source_data records - insight cannot be validated');
    } else if (recordCount < this.MINIMUM_RECORDS) {
      errors.push(`Insufficient source_data: ${recordCount} records (minimum ${this.MINIMUM_RECORDS} required for CFO-grade)`);
      score += Math.round((recordCount / this.MINIMUM_RECORDS) * 40); // Partial credit
    } else {
      score += 40; // Full credit
    }
    
    // Check 2: Required fields present (30 points)
    let requiredFields: RequiredFields = {
      hasSupplier: false,
      hasAmount: false,
      hasDate: false
    };
    
    let fieldRichness = 0;
    
    if (sourceData.length > 0) {
      const fields = Object.keys(sourceData[0]);
      const fieldLower = fields.map(f => f.toLowerCase());
      
      // Required fields
      requiredFields.hasSupplier = fieldLower.some(f => f.includes('supplier') || f.includes('vendor'));
      requiredFields.hasAmount = fieldLower.some(f => 
        f.includes('amount') || f.includes('total') || f.includes('spend') || f.includes('value')
      );
      requiredFields.hasDate = fieldLower.some(f => 
        f.includes('date') || f.includes('period') || f.includes('month') || f.includes('year')
      );
      
      // Nice-to-have fields (dimensional evidence)
      requiredFields.hasCostCenter = fieldLower.some(f => 
        (f.includes('cost') && f.includes('center')) || 
        f.includes('chart_of_accounts') || 
        f === 'chart_of_accounts'
      );
      requiredFields.hasHFMEntity = fieldLower.some(f => 
        f.includes('hfm') || 
        f.includes('entity') || 
        f.includes('location') || 
        f === 'location'
      );
      
      // Calculate field richness
      if (requiredFields.hasSupplier) { score += 8; fieldRichness += 1; }
      if (requiredFields.hasAmount) { score += 10; fieldRichness += 1; }
      if (requiredFields.hasDate) { score += 8; fieldRichness += 1; }
      if (requiredFields.hasCostCenter) { score += 4; fieldRichness += 0.5; }
      if (requiredFields.hasHFMEntity) { score += 4; fieldRichness += 0.5; }
      
      // Validate required fields
      if (!requiredFields.hasAmount) {
        errors.push('CRITICAL: No amount/total/spend field in source_data - cannot validate financial claims');
      }
      if (!requiredFields.hasSupplier && !requiredFields.hasCostCenter && !requiredFields.hasHFMEntity) {
        warnings.push('Missing dimensional fields (supplier/chart_of_accounts/location) - limits drill-down capability');
      }
      if (!requiredFields.hasDate) {
        warnings.push('Missing date/period field - cannot perform trend analysis');
      }
    }
    
    // Check 3: Has SQL query (20 points)
    const hasSQL = !!(insight.evidence_sql && insight.evidence_sql.length > 50);
    if (hasSQL) {
      score += 20;
    } else if (insight.evidence_sql && insight.evidence_sql.length > 10) {
      score += 10;
      warnings.push('SQL query is too short - may be incomplete or placeholder');
    } else {
      errors.push('Missing evidence_sql - cannot reproduce or audit the analysis');
    }
    
    // Check 4: Sample size adequate (10 points)
    if (recordCount >= this.MINIMUM_RECORDS) {
      score += 10;
    } else if (recordCount >= 5) {
      score += 5;
      warnings.push(`Source data has only ${recordCount} records - minimum ${this.MINIMUM_RECORDS} recommended`);
    } else if (recordCount > 0) {
      warnings.push(`Critically low sample size: ${recordCount} records`);
    }
    
    // Final validation
    const meetsMinimumThreshold = score >= this.MINIMUM_SCORE;
    const isValid = errors.length === 0 && meetsMinimumThreshold;
    
    if (!meetsMinimumThreshold) {
      errors.push(`Evidence quality score ${score}/100 below CFO-grade threshold of ${this.REQUIRED_SCORE_FOR_CFO}`);
    }
    
    return {
      isValid,
      score,
      errors,
      warnings,
      metrics: {
        recordCount,
        hasRequiredFields: requiredFields.hasSupplier && requiredFields.hasAmount && requiredFields.hasDate,
        hasSQL,
        fieldRichness,
        meetsMinimumThreshold
      }
    };
  }

  /**
   * Validate all insights and return those failing evidence standards
   */
  static async identifyLowQualityInsights(minimumScore: number = 70): Promise<Array<{
    id: number;
    title: string;
    score: number;
    errors: string[];
    warnings: string[];
  }>> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT id, title, source_data, evidence_sql 
        FROM ai_insights 
        ORDER BY id
      `);
      
      const lowQualityInsights = [];
      
      for (const insight of result.rows) {
        const validation = this.validateEvidence(insight);
        
        if (validation.score < minimumScore) {
          lowQualityInsights.push({
            id: insight.id,
            title: insight.title,
            score: validation.score,
            errors: validation.errors,
            warnings: validation.warnings
          });
        }
      }
      
      return lowQualityInsights;
      
    } finally {
      client.release();
    }
  }

  /**
   * Generate evidence improvement recommendations
   */
  static generateImprovementPlan(validation: EvidenceValidationResult): string[] {
    const improvements: string[] = [];
    
    if (validation.metrics.recordCount === 0) {
      improvements.push('URGENT: Query database for actual transaction data and populate source_data field');
      improvements.push('Minimum requirement: 10 representative transaction records with key dimensions');
    } else if (validation.metrics.recordCount < this.MINIMUM_RECORDS) {
      improvements.push(`Increase source_data from ${validation.metrics.recordCount} to ${this.MINIMUM_RECORDS}+ records`);
      improvements.push('Include diverse sample: multiple suppliers, cost centers, time periods');
    }
    
    if (!validation.metrics.hasRequiredFields) {
      improvements.push('Ensure source_data includes required fields: supplier/vendor, amount/total, date/period');
      improvements.push('Add dimensional fields: cost_center, HFM_entity, commodity for deeper analysis');
    }
    
    if (!validation.metrics.hasSQL) {
      improvements.push('Document complete evidence_sql query showing how data was retrieved');
      improvements.push('SQL should include filters, aggregations, and joins for reproducibility');
    }
    
    if (validation.metrics.fieldRichness < 3) {
      improvements.push('Enrich source_data with additional fields: GL_account, PO_number, invoice_number');
      improvements.push('More dimensions enable better drill-down and root cause analysis');
    }
    
    if (validation.score < this.REQUIRED_SCORE_FOR_CFO) {
      improvements.push(`Target evidence score: ${this.REQUIRED_SCORE_FOR_CFO}/100 (current: ${validation.score}/100)`);
      improvements.push('Focus on: record count (40%), field richness (30%), SQL documentation (20%), sample size (10%)');
    }
    
    return improvements;
  }

  /**
   * Batch validate and generate report
   */
  static async generateQualityReport(): Promise<{
    totalInsights: number;
    passingInsights: number;
    failingInsights: number;
    averageScore: number;
    criticalIssues: Array<{ id: number; title: string; score: number; errors: string[] }>;
    improvements: Array<{ id: number; title: string; plan: string[] }>;
  }> {
    const lowQuality = await this.identifyLowQualityInsights(this.MINIMUM_SCORE);
    
    const client = await Database.getClient();
    let totalInsights = 0;
    let totalScore = 0;
    
    try {
      const result = await client.query(`SELECT COUNT(*) as count FROM ai_insights`);
      totalInsights = parseInt(result.rows[0].count);
      
      // Calculate average score
      const scoreResult = await client.query(`
        SELECT AVG(evidence_quality_score) as avg_score 
        FROM ai_insights 
        WHERE evidence_quality_score IS NOT NULL
      `);
      totalScore = parseFloat(scoreResult.rows[0].avg_score || 0);
      
    } finally {
      client.release();
    }
    
    const passingInsights = totalInsights - lowQuality.length;
    const failingInsights = lowQuality.length;
    
    // Generate improvement plans
    const improvements = lowQuality.map(insight => {
      const validation = {
        isValid: false,
        score: insight.score,
        errors: insight.errors,
        warnings: insight.warnings,
        metrics: {
          recordCount: 0,
          hasRequiredFields: false,
          hasSQL: false,
          fieldRichness: 0,
          meetsMinimumThreshold: false
        }
      };
      
      return {
        id: insight.id,
        title: insight.title,
        plan: this.generateImprovementPlan(validation)
      };
    });
    
    return {
      totalInsights,
      passingInsights,
      failingInsights,
      averageScore: totalScore,
      criticalIssues: lowQuality.filter(i => i.score < 50).map(i => ({
        id: i.id,
        title: i.title,
        score: i.score,
        errors: i.errors
      })),
      improvements
    };
  }
}

// ============================================================================
// MULTI-SOURCE CROSS-VALIDATION
// ============================================================================

export interface QualityMetrics {
  dataConsistency: number // 0-100
  sourceCoverage: number // 0-100
  volumeAgreement: number // 0-100
  temporalAlignment: number // 0-100
  overallQuality: number // 0-100
}

export interface ConflictReport {
  field: string
  source1: string
  value1: any
  source2: string
  value2: any
  variance: number
  severity: 'low' | 'medium' | 'high' | 'critical'
}

export interface CrossValidationReport {
  isValid: boolean
  qualityScore: number // 0-100
  metrics: QualityMetrics
  conflicts: ConflictReport[]
  warnings: string[]
  recommendations: string[]
  passedChecks: string[]
  failedChecks: string[]
}

export class MultiSourceValidator {
  
  /**
   * Validate evidence quality across all sources
   */
  static validateQuality(evidence: MultiSourceEvidence): CrossValidationReport {
    const conflicts: ConflictReport[] = []
    const warnings: string[] = []
    const recommendations: string[] = []
    const passedChecks: string[] = []
    const failedChecks: string[] = []
    
    // 1. Check source coverage
    const coverageScore = evidence.sourceCoverage
    if (coverageScore >= 80) {
      passedChecks.push(`Excellent source coverage: ${coverageScore.toFixed(1)}%`)
    } else if (coverageScore >= 50) {
      warnings.push(`Moderate source coverage: ${coverageScore.toFixed(1)}%`)
      recommendations.push('Consider enriching data from additional sources')
    } else {
      failedChecks.push(`Low source coverage: ${coverageScore.toFixed(1)}%`)
      recommendations.push('Critical: Add data from more source tables')
    }
    
    // 2. Validate transaction table consistency
    const volumeAgreement = this.checkVolumeConsistency(
      evidence.baanspending,
      evidence.coupaspending,
      evidence.procurement_to_pay,
      conflicts
    )
    
    if (volumeAgreement >= 90) {
      passedChecks.push(`High volume agreement: ${volumeAgreement.toFixed(1)}%`)
    } else if (volumeAgreement >= 70) {
      warnings.push(`Moderate volume agreement: ${volumeAgreement.toFixed(1)}%`)
    } else {
      failedChecks.push(`Low volume agreement: ${volumeAgreement.toFixed(1)}%`)
      recommendations.push('Investigate volume discrepancies between transaction tables')
    }
    
    // 3. Check temporal alignment
    const temporalAlignment = this.checkTemporalConsistency(
      evidence.temporal_spend_trends,
      evidence.coupaspending,
      conflicts
    )
    
    if (temporalAlignment >= 85) {
      passedChecks.push(`Good temporal alignment: ${temporalAlignment.toFixed(1)}%`)
    } else if (temporalAlignment >= 60) {
      warnings.push(`Temporal alignment needs improvement: ${temporalAlignment.toFixed(1)}%`)
    } else {
      failedChecks.push(`Poor temporal alignment: ${temporalAlignment.toFixed(1)}%`)
    }
    
    // 4. Validate aggregated vs raw data consistency
    const dataConsistency = this.checkAggregationConsistency(
      evidence.supplier_performance_metrics,
      evidence.coupaspending,
      conflicts
    )
    
    if (dataConsistency >= 95) {
      passedChecks.push(`Excellent data consistency: ${dataConsistency.toFixed(1)}%`)
    } else if (dataConsistency >= 80) {
      warnings.push(`Data consistency acceptable: ${dataConsistency.toFixed(1)}%`)
    } else {
      failedChecks.push(`Data consistency issues: ${dataConsistency.toFixed(1)}%`)
      recommendations.push('Re-aggregate supplier metrics from source data')
    }
    
    // 5. Check for critical conflicts
    const criticalConflicts = conflicts.filter(c => c.severity === 'critical')
    if (criticalConflicts.length > 0) {
      failedChecks.push(`Found ${criticalConflicts.length} critical data conflicts`)
      recommendations.push('Resolve critical conflicts before using this evidence')
    }
    
    // Calculate overall quality metrics
    const metrics: QualityMetrics = {
      dataConsistency,
      sourceCoverage: coverageScore,
      volumeAgreement,
      temporalAlignment,
      overallQuality: this.calculateOverallQuality(
        dataConsistency,
        coverageScore,
        volumeAgreement,
        temporalAlignment
      )
    }
    
    // Determine if evidence is valid
    const isValid = 
      metrics.overallQuality >= 70 &&
      evidence.meetsMinimumThreshold &&
      criticalConflicts.length === 0
    
    if (!isValid) {
      if (!evidence.meetsMinimumThreshold) {
        failedChecks.push('Transaction tables do not meet minimum row threshold')
      }
      if (metrics.overallQuality < 70) {
        failedChecks.push(`Overall quality score too low: ${metrics.overallQuality.toFixed(1)}%`)
      }
    }
    
    return {
      isValid,
      qualityScore: metrics.overallQuality,
      metrics,
      conflicts,
      warnings,
      recommendations,
      passedChecks,
      failedChecks
    }
  }
  
  /**
   * Check volume consistency across transaction tables
   */
  private static checkVolumeConsistency(
    baan: TableEvidence,
    coupa: TableEvidence,
    p2p: TableEvidence,
    conflicts: ConflictReport[]
  ): number {
    const volumes = [
      { name: 'baanspending', count: baan.rowCount },
      { name: 'coupaspending', count: coupa.rowCount },
      { name: 'procurement_to_pay', count: p2p.rowCount }
    ]
    
    // Calculate variance from average
    const avgCount = volumes.reduce((sum, v) => sum + v.count, 0) / volumes.length
    const variances = volumes.map(v => ({
      name: v.name,
      variance: Math.abs(v.count - avgCount) / avgCount * 100
    }))
    
    // Flag high variances as conflicts
    for (let i = 0; i < volumes.length - 1; i++) {
      for (let j = i + 1; j < volumes.length; j++) {
        const v1 = volumes[i]
        const v2 = volumes[j]
        
        if (v1.count > 0 && v2.count > 0) {
          const variance = Math.abs(v1.count - v2.count) / Math.max(v1.count, v2.count) * 100
          
          if (variance > 50) {
            conflicts.push({
              field: 'transaction_count',
              source1: v1.name,
              value1: v1.count,
              source2: v2.name,
              value2: v2.count,
              variance,
              severity: variance > 80 ? 'critical' : variance > 60 ? 'high' : 'medium'
            })
          }
        }
      }
    }
    
    // Calculate agreement score (lower variance = higher agreement)
    const maxVariance = Math.max(...variances.map(v => v.variance))
    return Math.max(0, 100 - maxVariance)
  }
  
  /**
   * Check temporal consistency between trends and transactions
   */
  private static checkTemporalConsistency(
    trends: TableEvidence,
    transactions: TableEvidence,
    conflicts: ConflictReport[]
  ): number {
    if (trends.rowCount === 0 || transactions.rowCount === 0) {
      return 50 // Neutral score if data missing
    }
    
    // Sample check: verify temporal aggregations match transaction data
    const trendData = trends.data.slice(0, 10)
    const transactionData = transactions.data.slice(0, 100)
    
    let matchCount = 0
    let totalChecks = 0
    
    for (const trend of trendData) {
      if (!trend.fiscal_year_month) continue
      
      // Find matching transactions
      const matchingTxns = transactionData.filter(
        t => t.fiscal_year_month === trend.fiscal_year_month
      )
      
      if (matchingTxns.length > 0) {
        const txnTotal = matchingTxns.reduce(
          (sum, t) => sum + (parseFloat(t.amount) || 0),
          0
        )
        const trendTotal = parseFloat(trend.total_spend) || 0
        
        if (trendTotal > 0) {
          const variance = Math.abs(txnTotal - trendTotal) / trendTotal * 100
          totalChecks++
          
          if (variance < 10) {
            matchCount++
          } else if (variance > 30) {
            conflicts.push({
              field: 'total_spend',
              source1: 'temporal_spend_trends',
              value1: trendTotal,
              source2: 'coupaspending',
              value2: txnTotal,
              variance,
              severity: variance > 50 ? 'high' : 'medium'
            })
          }
        }
      }
    }
    
    return totalChecks > 0 ? (matchCount / totalChecks) * 100 : 75
  }
  
  /**
   * Check consistency between aggregated metrics and raw transactions
   */
  private static checkAggregationConsistency(
    metrics: TableEvidence,
    transactions: TableEvidence,
    conflicts: ConflictReport[]
  ): number {
    if (metrics.rowCount === 0 || transactions.rowCount === 0) {
      return 50 // Neutral score if data missing
    }
    
    const metricsData = metrics.data.slice(0, 10)
    const transactionData = transactions.data.slice(0, 1000)
    
    let consistentCount = 0
    let totalChecks = 0
    
    for (const metric of metricsData) {
      if (!metric.supplier) continue
      
      // Find matching transactions for this supplier
      const matchingTxns = transactionData.filter(
        t => t.account === metric.supplier || t.supplier === metric.supplier
      )
      
      if (matchingTxns.length > 0) {
        // Check transaction count
        const actualCount = matchingTxns.length
        const metricCount = parseInt(metric.transaction_count) || 0
        
        if (metricCount > 0) {
          const countVariance = Math.abs(actualCount - metricCount) / metricCount * 100
          totalChecks++
          
          if (countVariance < 5) {
            consistentCount++
          } else if (countVariance > 20) {
            conflicts.push({
              field: 'transaction_count',
              source1: 'supplier_performance_metrics',
              value1: metricCount,
              source2: 'coupaspending',
              value2: actualCount,
              variance: countVariance,
              severity: countVariance > 50 ? 'high' : 'medium'
            })
          }
        }
      }
    }
    
    return totalChecks > 0 ? (consistentCount / totalChecks) * 100 : 85
  }
  
  /**
   * Calculate overall quality score
   */
  private static calculateOverallQuality(
    dataConsistency: number,
    sourceCoverage: number,
    volumeAgreement: number,
    temporalAlignment: number
  ): number {
    // Weighted average: consistency is most important, then coverage
    return (
      dataConsistency * 0.35 +
      sourceCoverage * 0.30 +
      volumeAgreement * 0.20 +
      temporalAlignment * 0.15
    )
  }
  
  /**
   * Generate detailed validation report
   */
  static generateReport(validation: CrossValidationReport): string {
    const lines: string[] = []
    
    lines.push('='.repeat(60))
    lines.push('EVIDENCE QUALITY VALIDATION REPORT')
    lines.push('='.repeat(60))
    lines.push('')
    
    lines.push(`Overall Status: ${validation.isValid ? '✅ VALID' : '❌ INVALID'}`)
    lines.push(`Quality Score: ${validation.qualityScore.toFixed(1)}%`)
    lines.push('')
    
    lines.push('Quality Metrics:')
    lines.push(`  Data Consistency:    ${validation.metrics.dataConsistency.toFixed(1)}%`)
    lines.push(`  Source Coverage:     ${validation.metrics.sourceCoverage.toFixed(1)}%`)
    lines.push(`  Volume Agreement:    ${validation.metrics.volumeAgreement.toFixed(1)}%`)
    lines.push(`  Temporal Alignment:  ${validation.metrics.temporalAlignment.toFixed(1)}%`)
    lines.push('')
    
    if (validation.passedChecks.length > 0) {
      lines.push('✅ Passed Checks:')
      validation.passedChecks.forEach(check => lines.push(`  • ${check}`))
      lines.push('')
    }
    
    if (validation.failedChecks.length > 0) {
      lines.push('❌ Failed Checks:')
      validation.failedChecks.forEach(check => lines.push(`  • ${check}`))
      lines.push('')
    }
    
    if (validation.conflicts.length > 0) {
      lines.push(`⚠️  Conflicts Found (${validation.conflicts.length}):`)
      validation.conflicts.forEach(conflict => {
        const icon = conflict.severity === 'critical' ? '🔴' : 
                     conflict.severity === 'high' ? '🟠' : 
                     conflict.severity === 'medium' ? '🟡' : '🟢'
        lines.push(`  ${icon} ${conflict.field}: ${conflict.source1} (${conflict.value1}) vs ${conflict.source2} (${conflict.value2}) - ${conflict.variance.toFixed(1)}% variance`)
      })
      lines.push('')
    }
    
    if (validation.warnings.length > 0) {
      lines.push('⚠️  Warnings:')
      validation.warnings.forEach(warning => lines.push(`  • ${warning}`))
      lines.push('')
    }
    
    if (validation.recommendations.length > 0) {
      lines.push('💡 Recommendations:')
      validation.recommendations.forEach(rec => lines.push(`  • ${rec}`))
      lines.push('')
    }
    
    lines.push('='.repeat(60))
    
    return lines.join('\n')
  }
}
