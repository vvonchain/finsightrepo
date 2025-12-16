import { Database } from '../database'

export interface HFMHierarchy {
  entity: string | null
  costGroups: string[]
  accounts: string[]
}

export interface EntityBreakdown {
  entity: string
  costGroup: string
  totalSpend: number
  transactionCount: number
  percentage: number
}

export class HFMEntityContext {
  
  static async getHierarchyForInsight(insightId: number): Promise<HFMHierarchy> {
    const result = await Database.query(`
      SELECT hfm_entity, hfm_cost_groups
      FROM ai_insights
      WHERE id = $1
    `, [insightId])

    if (result.rows.length === 0) {
      return { entity: null, costGroups: [], accounts: [] }
    }

    const row = result.rows[0]
    const costGroups = row.hfm_cost_groups || []

    const accounts = await this.getAccountsForCostGroups(costGroups)

    return {
      entity: row.hfm_entity,
      costGroups,
      accounts
    }
  }

  private static async getAccountsForCostGroups(costGroups: string[]): Promise<string[]> {
    if (costGroups.length === 0) return []

    try {
      const result = await Database.query(`
        SELECT DISTINCT fim_account
        FROM coupaspending
        WHERE hfm_cost_group = ANY($1::text[])
        AND fim_account IS NOT NULL
        ORDER BY fim_account
        LIMIT 10
      `, [costGroups])

      return result.rows.map(r => r.fim_account)
    } catch (error) {
      console.error('[HFMEntityContext] Failed to get accounts:', error)
      return []
    }
  }

  static async getEntityBreakdownFromEvidence(evidenceData: any[]): Promise<EntityBreakdown[]> {
    if (!evidenceData || evidenceData.length === 0) {
      return []
    }

    const breakdownMap = new Map<string, EntityBreakdown>()

    evidenceData.forEach(record => {
      const entity = record.hfm_entity || 'Unknown Entity'
      const costGroup = record.hfm_cost_group || record.category || 'Unknown Cost Group'
      const spend = parseFloat(record.reporting_total || record.amount || 0)
      
      const key = `${entity}::${costGroup}`
      
      if (breakdownMap.has(key)) {
        const existing = breakdownMap.get(key)!
        existing.totalSpend += spend
        existing.transactionCount += 1
      } else {
        breakdownMap.set(key, {
          entity,
          costGroup,
          totalSpend: spend,
          transactionCount: 1,
          percentage: 0
        })
      }
    })

    const breakdowns = Array.from(breakdownMap.values())
    const totalSpend = breakdowns.reduce((sum, b) => sum + b.totalSpend, 0)

    breakdowns.forEach(breakdown => {
      breakdown.percentage = totalSpend > 0 ? (breakdown.totalSpend / totalSpend) * 100 : 0
    })

    return breakdowns.sort((a, b) => b.totalSpend - a.totalSpend)
  }

  static formatHierarchyBreadcrumb(hierarchy: HFMHierarchy): string {
    const parts: string[] = []
    
    if (hierarchy.entity) {
      parts.push(hierarchy.entity)
    }
    
    if (hierarchy.costGroups.length === 1) {
      parts.push(hierarchy.costGroups[0])
    } else if (hierarchy.costGroups.length > 1) {
      parts.push(`${hierarchy.costGroups.length} Cost Groups`)
    }
    
    if (hierarchy.accounts.length > 0) {
      parts.push(`${hierarchy.accounts.length} Accounts`)
    }

    return parts.join(' → ')
  }
}
