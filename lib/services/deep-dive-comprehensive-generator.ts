/**
 * Comprehensive Deep Dive Generator
 * 
 * Generates CFO-grade deep dive reports for insights with:
 * - 8-section comprehensive reports
 * - Validation pivots
 * - Executive summaries
 * - Strategic recommendations
 */

import { Database } from '@/lib/database'
import { ValidationPivotExecutor } from './validation-pivot-executor'
import { enhanceInsightSummary } from './insight-deep-dive-enhancer'

export interface DeepDiveSection {
  title: string
  content: string
  subsections?: {
    title: string
    content: string
  }[]
}

export interface ComprehensiveDeepDive {
  insightId: number
  title: string
  sections: DeepDiveSection[]
  validationPivots?: any[]
  generatedAt: Date
}

export class ComprehensiveDeepDiveGenerator {
  /**
   * Generate comprehensive deep dive report for an insight
   */
  static async generateDeepDive(insightId: number): Promise<ComprehensiveDeepDive> {
    console.log(`[DeepDiveGenerator] Generating comprehensive deep dive for insight ${insightId}`)
    
    const client = await Database.getClient()
    
    try {
      // Fetch insight data
      const result = await client.query(
        `SELECT 
          id, title, description, category, savings_amount, savings_percentage,
          executive_summary, evidence_summary, key_findings, recommendations,
          evidence_data_json, evidence_filter_criteria, validation_metrics,
          hfm_entities, hfm_cost_groups, cost_centers, commodities, suppliers,
          annualized_baseline, baseline_calculation_date
        FROM ai_insights
        WHERE id = $1`,
        [insightId]
      )
      
      if (result.rows.length === 0) {
        throw new Error(`Insight ${insightId} not found`)
      }
      
      const insight = result.rows[0]
      
      // Build comprehensive deep dive sections
      const sections: DeepDiveSection[] = [
        {
          title: 'Executive Summary',
          content: insight.executive_summary || insight.description || 'No executive summary available'
        },
        {
          title: 'Savings Calculation',
          content: this.buildSavingsSection(insight)
        },
        {
          title: 'Evidence Summary',
          content: insight.evidence_summary || 'No evidence summary available'
        },
        {
          title: 'Key Findings',
          content: insight.key_findings || 'No key findings available'
        },
        {
          title: 'Strategic Recommendations',
          content: insight.recommendations || 'No recommendations available'
        },
        {
          title: 'Dimensional Breakdown',
          content: this.buildDimensionalSection(insight)
        },
        {
          title: 'Validation Metrics',
          content: this.buildValidationSection(insight)
        },
        {
          title: 'Implementation Roadmap',
          content: this.buildImplementationSection(insight)
        }
      ]
      
      return {
        insightId,
        title: insight.title,
        sections,
        generatedAt: new Date()
      }
    } finally {
      client.release()
    }
  }
  
  private static buildSavingsSection(insight: any): string {
    const savingsAmount = insight.savings_amount || 0
    const savingsPercentage = insight.savings_percentage || 0
    const baseline = insight.annualized_baseline || savingsAmount
    
    return `**Annual Savings Opportunity**: $${(savingsAmount / 1000).toFixed(1)}K (${savingsPercentage.toFixed(1)}% reduction)\n\n` +
           `**Baseline Calculation**: $${(baseline / 1000).toFixed(1)}K annual baseline\n\n` +
           `**Calculation Date**: ${insight.baseline_calculation_date ? new Date(insight.baseline_calculation_date).toLocaleDateString() : 'Not available'}`
  }
  
  private static buildDimensionalSection(insight: any): string {
    const parts: string[] = []
    
    if (insight.hfm_entities?.length > 0) {
      parts.push(`**HFM Entities**: ${JSON.parse(insight.hfm_entities).join(', ')}`)
    }
    if (insight.hfm_cost_groups?.length > 0) {
      parts.push(`**Cost Groups**: ${JSON.parse(insight.hfm_cost_groups).join(', ')}`)
    }
    if (insight.cost_centers?.length > 0) {
      const centers = JSON.parse(insight.cost_centers)
      parts.push(`**Cost Centers**: ${centers.slice(0, 5).join(', ')}${centers.length > 5 ? ` (+${centers.length - 5} more)` : ''}`)
    }
    if (insight.commodities?.length > 0) {
      const comms = JSON.parse(insight.commodities)
      parts.push(`**Commodities**: ${comms.slice(0, 5).join(', ')}${comms.length > 5 ? ` (+${comms.length - 5} more)` : ''}`)
    }
    if (insight.suppliers?.length > 0) {
      const supps = JSON.parse(insight.suppliers)
      parts.push(`**Suppliers**: ${supps.slice(0, 5).join(', ')}${supps.length > 5 ? ` (+${supps.length - 5} more)` : ''}`)
    }
    
    return parts.length > 0 ? parts.join('\n\n') : 'No dimensional data available'
  }
  
  private static buildValidationSection(insight: any): string {
    if (!insight.validation_metrics) {
      return 'No validation metrics available'
    }
    
    try {
      const metrics = typeof insight.validation_metrics === 'string' 
        ? JSON.parse(insight.validation_metrics) 
        : insight.validation_metrics
      
      return `**Transaction Count**: ${(metrics.transaction_count || 0).toLocaleString()}\n\n` +
             `**Total Spend Analyzed**: $${((metrics.total_spend || 0) / 1000000).toFixed(1)}M\n\n` +
             `**Unique Suppliers**: ${(metrics.supplier_count || 0).toLocaleString()}\n\n` +
             `**Time Period**: ${metrics.time_period || 'Not specified'}`
    } catch (e) {
      return 'Validation metrics parsing error'
    }
  }
  
  private static buildImplementationSection(insight: any): string {
    return `### Implementation Timeline\n\n` +
           `**Phase 1 (Weeks 1-4)**: Data validation and stakeholder alignment\n\n` +
           `**Phase 2 (Weeks 5-8)**: Supplier negotiations and contract amendments\n\n` +
           `**Phase 3 (Weeks 9-12)**: Process implementation and change management\n\n` +
           `**Phase 4 (Ongoing)**: Monitoring and continuous improvement\n\n` +
           `### Success Metrics\n\n` +
           `- Savings realization tracking\n- Supplier performance monitoring\n- Process compliance verification\n- Stakeholder satisfaction surveys`
  }
}
