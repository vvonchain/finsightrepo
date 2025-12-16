import { Database } from '@/lib/database'
import type { AssumptionType, Assumption } from '@/lib/types/assumptions'

// Re-export types for convenience
export type { Assumption, AssumptionType } from '@/lib/types/assumptions'

export interface PortfolioSummary {
  totalInsights: number
  totalSavings: number
  totalAssumptions: number
  assumptionsByType: {
    baseline: number
    calculation: number
    temporal: number
    general: number
  }
  insightsByStatus: {
    approved: number
    under_review: number
    draft: number
  }
  topCategories: { 
    category: string
    count: number
    savings: number
    assumptions: number
  }[]
  recentAssumptions: Assumption[]
}

export class PortfolioSummaryService {
  static async getPortfolioSummary(): Promise<PortfolioSummary> {
    const insights = await Database.query(`
      SELECT 
        id,
        title,
        category,
        savings_amount,
        status,
        governance_status,
        assumptions,
        calculation_methodology,
        evidence_filter_criteria,
        annualized_baseline,
        created_at
      FROM ai_insights 
      WHERE status = 'active'
      ORDER BY created_at DESC
    `)

    const allAssumptions = this.extractAllAssumptions(insights.rows)
    
    const statusCounts = insights.rows.reduce((acc, row) => {
      const status = row.governance_status || 'draft'
      if (status === 'approved') acc.approved++
      else if (status === 'under_review') acc.under_review++
      else acc.draft++
      return acc
    }, { approved: 0, under_review: 0, draft: 0 })

    const categoryCounts = insights.rows.reduce((acc, row) => {
      const cat = row.category || 'Uncategorized'
      if (!acc[cat]) {
        acc[cat] = { category: cat, count: 0, savings: 0, assumptions: 0 }
      }
      acc[cat].count++
      acc[cat].savings += parseFloat(row.savings_amount || 0)
      return acc
    }, {} as Record<string, { category: string; count: number; savings: number; assumptions: number }>)

    allAssumptions.forEach(assumption => {
      const insight = insights.rows.find(r => r.id.toString() === assumption.insightId)
      if (insight) {
        const cat = insight.category || 'Uncategorized'
        if (categoryCounts[cat]) {
          categoryCounts[cat].assumptions++
        }
      }
    })

    const topCategories = (Object.values(categoryCounts) as { category: string; count: number; savings: number; assumptions: number }[])
      .sort((a, b) => b.assumptions - a.assumptions)
      .slice(0, 10)

    const assumptionsByType = allAssumptions.reduce((acc, assumption) => {
      acc[assumption.type]++
      return acc
    }, { baseline: 0, calculation: 0, temporal: 0, general: 0 } as Record<AssumptionType, number>)

    const totalSavings = insights.rows.reduce((sum, row) => 
      sum + parseFloat(row.savings_amount || 0), 0
    )

    return {
      totalInsights: insights.rows.length,
      totalSavings,
      totalAssumptions: allAssumptions.length,
      assumptionsByType,
      insightsByStatus: statusCounts,
      topCategories,
      recentAssumptions: allAssumptions.slice(0, 20)
    }
  }

  static async getAllAssumptions(): Promise<Assumption[]> {
    const insights = await Database.query(`
      SELECT 
        id,
        title,
        assumptions,
        calculation_methodology,
        evidence_filter_criteria,
        annualized_baseline,
        created_at
      FROM ai_insights 
      WHERE status = 'active'
      ORDER BY created_at DESC
    `)

    return this.extractAllAssumptions(insights.rows)
  }

  static async getAssumptionsByInsight(insightId: string): Promise<Assumption[]> {
    const insight = await Database.query(
      `SELECT 
        id,
        title,
        assumptions,
        calculation_methodology,
        evidence_filter_criteria,
        annualized_baseline,
        created_at
      FROM ai_insights 
      WHERE id = $1`,
      [parseInt(insightId)]
    )

    if (insight.rows.length === 0) {
      return []
    }

    return this.extractAssumptions(insight.rows[0])
  }

  private static extractAllAssumptions(insights: any[]): Assumption[] {
    const allAssumptions: Assumption[] = []
    
    insights.forEach(insight => {
      const assumptions = this.extractAssumptions(insight)
      allAssumptions.push(...assumptions)
    })

    return allAssumptions
  }

  private static extractAssumptions(insight: any): Assumption[] {
    const assumptions: Assumption[] = []
    let counter = 0

    const generateId = () => {
      counter++
      return `${insight.id}-${counter}`
    }

    const assumptionsData = insight.assumptions
    if (assumptionsData && typeof assumptionsData === 'object' && !Array.isArray(assumptionsData)) {
      if (assumptionsData.baseline_assumptions && Array.isArray(assumptionsData.baseline_assumptions)) {
        assumptionsData.baseline_assumptions.forEach((text: string) => {
          assumptions.push({
            id: generateId(),
            insightId: insight.id.toString(),
            insightTitle: insight.title,
            type: 'baseline',
            text,
            createdAt: new Date(insight.created_at)
          })
        })
      }

      if (assumptionsData.calculation_assumptions && Array.isArray(assumptionsData.calculation_assumptions)) {
        assumptionsData.calculation_assumptions.forEach((text: string) => {
          assumptions.push({
            id: generateId(),
            insightId: insight.id.toString(),
            insightTitle: insight.title,
            type: 'calculation',
            text,
            createdAt: new Date(insight.created_at)
          })
        })
      }

      if (assumptionsData.temporal_assumptions && Array.isArray(assumptionsData.temporal_assumptions)) {
        assumptionsData.temporal_assumptions.forEach((text: string) => {
          assumptions.push({
            id: generateId(),
            insightId: insight.id.toString(),
            insightTitle: insight.title,
            type: 'temporal',
            text,
            createdAt: new Date(insight.created_at)
          })
        })
      }

      if (assumptionsData.general_assumptions && Array.isArray(assumptionsData.general_assumptions)) {
        assumptionsData.general_assumptions.forEach((text: string) => {
          assumptions.push({
            id: generateId(),
            insightId: insight.id.toString(),
            insightTitle: insight.title,
            type: 'general',
            text,
            createdAt: new Date(insight.created_at)
          })
        })
      }
    }

    if (insight.calculation_methodology) {
      let methodologyText = ''
      if (typeof insight.calculation_methodology === 'object') {
        methodologyText = JSON.stringify(insight.calculation_methodology, null, 2)
      } else {
        methodologyText = insight.calculation_methodology
      }
      
      if (methodologyText && methodologyText.length > 10) {
        assumptions.push({
          id: generateId(),
          insightId: insight.id.toString(),
          insightTitle: insight.title,
          type: 'calculation',
          text: methodologyText.substring(0, 500),
          createdAt: new Date(insight.created_at)
        })
      }
    }

    if (insight.annualized_baseline) {
      assumptions.push({
        id: generateId(),
        insightId: insight.id.toString(),
        insightTitle: insight.title,
        type: 'baseline',
        text: `Annualized baseline: $${parseFloat(insight.annualized_baseline).toLocaleString()}`,
        createdAt: new Date(insight.created_at)
      })
    }

    if (insight.evidence_filter_criteria) {
      let criteriaText = ''
      if (typeof insight.evidence_filter_criteria === 'object') {
        const criteria = insight.evidence_filter_criteria
        const filters = []
        if (criteria.commodity) filters.push(`Commodity: ${criteria.commodity}`)
        if (criteria.supplier) filters.push(`Supplier: ${criteria.supplier}`)
        if (criteria.entity) filters.push(`Entity: ${criteria.entity}`)
        if (criteria.dateRange) filters.push(`Date Range: ${criteria.dateRange}`)
        criteriaText = filters.join(', ')
      } else {
        criteriaText = insight.evidence_filter_criteria
      }
      
      if (criteriaText && criteriaText.length > 5) {
        assumptions.push({
          id: generateId(),
          insightId: insight.id.toString(),
          insightTitle: insight.title,
          type: 'temporal',
          text: `Evidence filters: ${criteriaText}`,
          createdAt: new Date(insight.created_at)
        })
      }
    }

    if (assumptions.length === 0) {
      assumptions.push({
        id: generateId(),
        insightId: insight.id.toString(),
        insightTitle: insight.title,
        type: 'general',
        text: 'Conservative industry-standard estimates applied for savings calculations',
        createdAt: new Date(insight.created_at)
      })
    }

    return assumptions
  }
}
