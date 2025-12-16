import Database from '@/lib/database';

export interface QualityValidation {
  passed: boolean;
  score: number;
  issues: QualityIssue[];
  warnings: string[];
}

export interface QualityIssue {
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
  field: string;
  message: string;
}

export interface QualityStats {
  totalInsights: number;
  averageScore: number;
  passRate: number;
  distribution: {
    excellent: number; // 90-100
    good: number; // 75-89
    fair: number; // 50-74
    poor: number; // < 50
  };
}

export interface InsightNeedingImprovement {
  id: number;
  title: string;
  category: string;
  quality_score: number;
  quality_issues: any;
}

export class InsightQualityService {
  /**
   * Validate a single insight against CFO-grade standards
   */
  static async validateInsight(insight: {
    id: number;
    impact?: string;
    savings_amount?: number | null;
    evidence_tables?: any;
    calculation_methodology?: any;
    executive_summary?: string;
  }): Promise<QualityValidation> {
    const issues: QualityIssue[] = [];
    const warnings: string[] = [];

    // Check executive summary
    if (!insight.executive_summary || insight.executive_summary.length < 50) {
      issues.push({
        severity: 'high',
        category: 'narrative',
        field: 'executive_summary',
        message: 'Executive summary is missing or too short (< 50 characters)'
      });
    }

    // Check savings amount
    if (!insight.savings_amount || insight.savings_amount === 0) {
      issues.push({
        severity: 'critical',
        category: 'savings',
        field: 'savings_amount',
        message: 'Savings amount is missing or zero'
      });
    }

    // Check evidence
    if (!insight.evidence_tables || 
        (Array.isArray(insight.evidence_tables) && insight.evidence_tables.length === 0)) {
      issues.push({
        severity: 'high',
        category: 'evidence',
        field: 'evidence_tables',
        message: 'No evidence tables specified'
      });
    }

    // Check calculation methodology
    if (!insight.calculation_methodology) {
      issues.push({
        severity: 'medium',
        category: 'methodology',
        field: 'calculation_methodology',
        message: 'Calculation methodology is missing'
      });
    }

    // Check impact
    if (!insight.impact || insight.impact === 'Unknown') {
      warnings.push('Impact category is not specified or unknown');
    }

    // Calculate quality score (0-100)
    const criticalIssues = issues.filter(i => i.severity === 'critical').length;
    const highIssues = issues.filter(i => i.severity === 'high').length;
    const mediumIssues = issues.filter(i => i.severity === 'medium').length;
    const lowIssues = issues.filter(i => i.severity === 'low').length;

    let score = 100;
    score -= criticalIssues * 30;
    score -= highIssues * 20;
    score -= mediumIssues * 10;
    score -= lowIssues * 5;
    score = Math.max(0, score);

    const passed = score >= 75 && criticalIssues === 0;

    return {
      passed,
      score,
      issues,
      warnings
    };
  }

  /**
   * Save quality metrics to database
   */
  static async saveQualityMetrics(
    insightId: number, 
    validation: QualityValidation
  ): Promise<void> {
    const client = await Database.getClient();
    
    try {
      await client.query(
        `UPDATE ai_insights 
         SET quality_score = $1, 
             quality_issues = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [
          validation.score,
          validation.issues.length > 0 ? JSON.stringify(validation.issues) : null,
          insightId
        ]
      );
    } finally {
      client.release();
    }
  }

  /**
   * Get quality statistics for all insights
   */
  static async getQualityStats(): Promise<QualityStats> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT 
          COUNT(*) as total,
          AVG(quality_score) as avg_score,
          COUNT(CASE WHEN quality_score >= 90 THEN 1 END) as excellent,
          COUNT(CASE WHEN quality_score >= 75 AND quality_score < 90 THEN 1 END) as good,
          COUNT(CASE WHEN quality_score >= 50 AND quality_score < 75 THEN 1 END) as fair,
          COUNT(CASE WHEN quality_score < 50 THEN 1 END) as poor,
          COUNT(CASE WHEN quality_score >= 75 THEN 1 END) as passing
         FROM ai_insights 
         WHERE quality_score IS NOT NULL`
      );

      const row = result.rows[0];
      const total = parseInt(row.total) || 0;
      const passing = parseInt(row.passing) || 0;

      return {
        totalInsights: total,
        averageScore: parseFloat(row.avg_score) || 0,
        passRate: total > 0 ? (passing / total) * 100 : 0,
        distribution: {
          excellent: parseInt(row.excellent) || 0,
          good: parseInt(row.good) || 0,
          fair: parseInt(row.fair) || 0,
          poor: parseInt(row.poor) || 0
        }
      };
      
    } finally {
      client.release();
    }
  }

  /**
   * Get insights that need improvement (below quality threshold)
   */
  static async getInsightsNeedingImprovement(
    threshold: number = 75
  ): Promise<InsightNeedingImprovement[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, title, category, quality_score, quality_issues
         FROM ai_insights 
         WHERE quality_score < $1
         ORDER BY quality_score ASC
         LIMIT 50`,
        [threshold]
      );

      return result.rows as InsightNeedingImprovement[];
      
    } finally {
      client.release();
    }
  }

  /**
   * Batch validate all insights
   */
  static async batchValidateAll(updateDatabase: boolean = true): Promise<{
    total: number;
    validated: number;
    errors: number;
  }> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, impact, savings_amount, evidence_tables, 
                calculation_methodology, executive_summary
         FROM ai_insights 
         ORDER BY id`
      );

      let validated = 0;
      let errors = 0;

      for (const insight of result.rows) {
        try {
          const validation = await this.validateInsight(insight);
          
          if (updateDatabase) {
            await this.saveQualityMetrics(insight.id, validation);
          }
          
          validated++;
        } catch (error) {
          console.error(`Failed to validate insight #${insight.id}:`, error);
          errors++;
        }
      }

      return {
        total: result.rows.length,
        validated,
        errors
      };
      
    } finally {
      client.release();
    }
  }
}
