/**
 * HierarchyContextBuilder Service
 * Generates rich business context from HFM hierarchy for CFO-grade responses
 * 
 * Purpose: Every chat response and insight should start with business context
 * showing organizational scope, hierarchy relationships, and impact.
 */

import Database from '@/lib/database'

export interface HierarchyContext {
  // Human-readable hierarchy path
  primaryHierarchyPath: string
  
  // Organizational scope summary
  scopeSummary: string
  
  // Impact statement
  impactStatement: string
  
  // Detailed breakdown
  entities: HierarchyEntity[]
  costGroups: string[]
  fimAccounts: string[]
  accounts: string[]
  costCenters: string[]
  
  // Metrics
  totalEntities: number
  totalCostGroups: number
  totalCostCenters: number
  totalSpend: number
  
  // Distribution percentages
  entityDistribution: Array<{ entity: string; spend: number; percentage: number }>
  costGroupDistribution: Array<{ costGroup: string; spend: number; percentage: number }>
}

export interface HierarchyEntity {
  code: string
  name: string
  spend: number
  percentage: number
}

export interface HierarchyInput {
  hfm_entity?: string
  hfm_cost_group?: string
  fim_account?: string
  account?: string
  cost_center?: string
  amount_yearly?: number
  total_spend?: number
  // Cross-dimensional columns (from baan_coupa_matched)
  baan_total?: number
  coupa_total?: number
  coupa_hfm_entity?: string
  coupa_hfm_cost_group?: string
  coupa_cost_center?: string
}

export class HierarchyContextBuilder {
  
  /**
   * Build comprehensive hierarchy context from query results
   */
  static buildContext(data: HierarchyInput[], totalSpend?: number): HierarchyContext {
    if (!data || data.length === 0) {
      return this.buildEmptyContext()
    }
    
    // Calculate total spend if not provided
    // FIX: Include baan_total and coupa_total for cross-dimensional queries
    const calculatedTotalSpend = totalSpend || data.reduce((sum, row) => {
      const spend = parseFloat(String(row.amount_yearly || row.total_spend || row.baan_total || row.coupa_total || 0))
      return sum + spend
    }, 0)
    
    // Extract unique dimensions (also check coupa_ columns for cross-dimensional queries)
    const entities = this.extractEntities(data, calculatedTotalSpend)
    const costGroups = this.extractUniqueWithFallback(data, 'hfm_cost_group', 'coupa_hfm_cost_group')
    const fimAccounts = this.extractUnique(data, 'fim_account')
    const accounts = this.extractUnique(data, 'account')
    const costCenters = this.extractUniqueWithFallback(data, 'cost_center', 'coupa_cost_center')
    
    // Calculate distributions
    const entityDistribution = this.calculateEntityDistribution(data, calculatedTotalSpend)
    const costGroupDistribution = this.calculateCostGroupDistribution(data, calculatedTotalSpend)
    
    // Build primary hierarchy path (most common path)
    const primaryHierarchyPath = this.buildPrimaryHierarchyPath(data)
    
    // Build scope summary
    const scopeSummary = this.buildScopeSummary(entities.length, costGroups.length, costCenters.length, calculatedTotalSpend)
    
    // Build impact statement
    const impactStatement = this.buildImpactStatement(entityDistribution, costGroupDistribution)
    
    return {
      primaryHierarchyPath,
      scopeSummary,
      impactStatement,
      entities,
      costGroups,
      fimAccounts,
      accounts,
      costCenters,
      totalEntities: entities.length,
      totalCostGroups: costGroups.length,
      totalCostCenters: costCenters.length,
      totalSpend: calculatedTotalSpend,
      entityDistribution,
      costGroupDistribution
    }
  }
  
  /**
   * Generate formatted business context section for responses
   */
  static formatBusinessContext(context: HierarchyContext): string {
    const parts: string[] = []
    
    parts.push('### 📊 Business Context')
    parts.push('')
    
    // Primary hierarchy path
    if (context.primaryHierarchyPath) {
      parts.push(`**Organizational Scope:** ${context.primaryHierarchyPath}`)
      parts.push('')
    }
    
    // Scope summary
    parts.push(`**Coverage:** ${context.scopeSummary}`)
    parts.push('')
    
    // Entity breakdown (if multiple entities)
    if (context.entities.length > 1) {
      parts.push('**Entity Breakdown:**')
      context.entityDistribution.slice(0, 5).forEach(item => {
        parts.push(`- ${item.entity}: ${this.formatCurrency(item.spend)} (${item.percentage.toFixed(1)}%)`)
      })
      if (context.entities.length > 5) {
        parts.push(`- ...and ${context.entities.length - 5} more entities`)
      }
      parts.push('')
    }
    
    // Cost group breakdown (if multiple cost groups)
    if (context.costGroups.length > 1 && context.costGroupDistribution.length > 0) {
      parts.push('**Cost Group Breakdown:**')
      context.costGroupDistribution.slice(0, 3).forEach(item => {
        parts.push(`- ${item.costGroup}: ${this.formatCurrency(item.spend)} (${item.percentage.toFixed(1)}%)`)
      })
      if (context.costGroups.length > 3) {
        parts.push(`- ...and ${context.costGroups.length - 3} more cost groups`)
      }
      parts.push('')
    }
    
    // Impact statement
    if (context.impactStatement) {
      parts.push(`**Key Insight:** ${context.impactStatement}`)
      parts.push('')
    }
    
    return parts.join('\n')
  }
  
  /**
   * Extract entities with spend and percentage
   */
  private static extractEntities(data: HierarchyInput[], totalSpend: number): HierarchyEntity[] {
    const entityMap = new Map<string, number>()
    
    data.forEach(row => {
      // FIX: Also check for coupa_hfm_entity from cross-dimensional queries
      const entity = row.hfm_entity || row.coupa_hfm_entity
      if (!entity) return
      
      const spend = parseFloat(String(row.amount_yearly || row.total_spend || row.baan_total || row.coupa_total || 0))
      entityMap.set(entity, (entityMap.get(entity) || 0) + spend)
    })
    
    return Array.from(entityMap.entries())
      .map(([code, spend]) => ({
        code,
        name: code, // Could be enhanced with lookup to dim_hfm_entity
        spend,
        percentage: totalSpend > 0 ? (spend / totalSpend) * 100 : 0
      }))
      .sort((a, b) => b.spend - a.spend)
  }
  
  /**
   * Extract unique values for a dimension
   */
  private static extractUnique(data: HierarchyInput[], field: keyof HierarchyInput): string[] {
    const values = new Set<string>()
    
    data.forEach(row => {
      const value = row[field]
      if (value && typeof value === 'string') {
        values.add(value)
      }
    })
    
    return Array.from(values).filter(v => v.trim() !== '')
  }
  
  /**
   * Extract unique values with fallback for cross-dimensional columns
   */
  private static extractUniqueWithFallback(data: HierarchyInput[], primaryField: keyof HierarchyInput, fallbackField: keyof HierarchyInput): string[] {
    const values = new Set<string>()
    
    data.forEach(row => {
      const value = row[primaryField] || row[fallbackField]
      if (value && typeof value === 'string') {
        values.add(value)
      }
    })
    
    return Array.from(values).filter(v => v.trim() !== '')
  }
  
  /**
   * Calculate entity spend distribution
   */
  private static calculateEntityDistribution(data: HierarchyInput[], totalSpend: number) {
    const entityMap = new Map<string, number>()
    
    data.forEach(row => {
      // FIX: Also check for coupa_hfm_entity from cross-dimensional queries
      const entity = row.hfm_entity || row.coupa_hfm_entity
      if (!entity) return
      
      const spend = parseFloat(String(row.amount_yearly || row.total_spend || row.baan_total || row.coupa_total || 0))
      entityMap.set(entity, (entityMap.get(entity) || 0) + spend)
    })
    
    return Array.from(entityMap.entries())
      .map(([entity, spend]) => ({
        entity,
        spend,
        percentage: totalSpend > 0 ? (spend / totalSpend) * 100 : 0
      }))
      .sort((a, b) => b.spend - a.spend)
  }
  
  /**
   * Calculate cost group spend distribution
   */
  private static calculateCostGroupDistribution(data: HierarchyInput[], totalSpend: number) {
    const costGroupMap = new Map<string, number>()
    
    data.forEach(row => {
      // FIX: Also check for coupa_hfm_cost_group from cross-dimensional queries
      const costGroup = row.hfm_cost_group || row.coupa_hfm_cost_group
      if (!costGroup) return
      
      const spend = parseFloat(String(row.amount_yearly || row.total_spend || row.baan_total || row.coupa_total || 0))
      costGroupMap.set(costGroup, (costGroupMap.get(costGroup) || 0) + spend)
    })
    
    return Array.from(costGroupMap.entries())
      .map(([costGroup, spend]) => ({
        costGroup,
        spend,
        percentage: totalSpend > 0 ? (spend / totalSpend) * 100 : 0
      }))
      .sort((a, b) => b.spend - a.spend)
  }
  
  /**
   * Build primary hierarchy path from most common entity → cost group → account chain
   */
  private static buildPrimaryHierarchyPath(data: HierarchyInput[]): string {
    // Find the most common complete hierarchy path
    const pathMap = new Map<string, number>()
    
    data.forEach(row => {
      const parts: string[] = []
      
      if (row.hfm_entity) parts.push(row.hfm_entity)
      if (row.hfm_cost_group) parts.push(row.hfm_cost_group)
      if (row.fim_account) parts.push(row.fim_account)
      if (row.account) parts.push(row.account)
      
      if (parts.length > 0) {
        const path = parts.join(' → ')
        const spend = parseFloat(String(row.amount_yearly || row.total_spend || row.baan_total || row.coupa_total || 0))
        pathMap.set(path, (pathMap.get(path) || 0) + spend)
      }
    })
    
    if (pathMap.size === 0) return 'Not specified'
    
    // Return path with highest spend
    const sortedPaths = Array.from(pathMap.entries()).sort((a, b) => b[1] - a[1])
    return sortedPaths[0][0]
  }
  
  /**
   * Build scope summary string
   */
  private static buildScopeSummary(
    entityCount: number,
    costGroupCount: number,
    costCenterCount: number,
    totalSpend: number
  ): string {
    const parts: string[] = []
    
    if (entityCount > 0) {
      parts.push(`${entityCount} HFM ${entityCount === 1 ? 'Entity' : 'Entities'}`)
    }
    
    if (costGroupCount > 0) {
      parts.push(`${costGroupCount} Cost ${costGroupCount === 1 ? 'Group' : 'Groups'}`)
    }
    
    if (costCenterCount > 0) {
      parts.push(`${costCenterCount} Cost ${costCenterCount === 1 ? 'Center' : 'Centers'}`)
    }
    
    parts.push(`${this.formatCurrency(totalSpend)} total spend`)
    
    return parts.join(', ')
  }
  
  /**
   * Build impact statement based on distribution
   */
  private static buildImpactStatement(
    entityDistribution: Array<{ entity: string; spend: number; percentage: number }>,
    costGroupDistribution: Array<{ costGroup: string; spend: number; percentage: number }>
  ): string {
    if (entityDistribution.length === 0 && costGroupDistribution.length === 0) {
      return ''
    }
    
    // Find dominant entity
    const topEntity = entityDistribution[0]
    
    // Find dominant cost group
    const topCostGroup = costGroupDistribution[0]
    
    if (topEntity && topEntity.percentage > 50) {
      if (topCostGroup && topCostGroup.percentage > 50) {
        return `${topEntity.entity} ${topCostGroup.costGroup} accounts for ${topEntity.percentage.toFixed(1)}% of analyzed spend`
      }
      return `${topEntity.entity} accounts for ${topEntity.percentage.toFixed(1)}% of analyzed spend`
    }
    
    if (topCostGroup && topCostGroup.percentage > 50) {
      return `${topCostGroup.costGroup} accounts for ${topCostGroup.percentage.toFixed(1)}% of analyzed spend`
    }
    
    // Multiple entities - show distribution pattern
    if (entityDistribution.length > 1) {
      return `Spend distributed across ${entityDistribution.length} entities, with ${topEntity.entity} leading at ${topEntity.percentage.toFixed(1)}%`
    }
    
    return ''
  }
  
  /**
   * Build empty context for queries without hierarchy data
   */
  private static buildEmptyContext(): HierarchyContext {
    return {
      primaryHierarchyPath: 'Not specified',
      scopeSummary: 'No hierarchy data available',
      impactStatement: '',
      entities: [],
      costGroups: [],
      fimAccounts: [],
      accounts: [],
      costCenters: [],
      totalEntities: 0,
      totalCostGroups: 0,
      totalCostCenters: 0,
      totalSpend: 0,
      entityDistribution: [],
      costGroupDistribution: []
    }
  }
  
  /**
   * Format currency for display
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `$${(amount / 1000).toFixed(0)}K`
    } else {
      return `$${amount.toFixed(0)}`
    }
  }
  
  /**
   * Query database for hierarchy context based on filters
   */
  static async queryHierarchyContext(filters: {
    year?: number
    entity?: string
    costGroup?: string
    supplier?: string
    commodity?: string
  }): Promise<HierarchyContext> {
    const client = await Database.getClient()
    
    try {
      const whereClauses: string[] = []
      const params: any[] = []
      let paramIndex = 1
      
      if (filters.year) {
        whereClauses.push(`fiscal_year = $${paramIndex++}`)
        params.push(filters.year)
      }
      
      if (filters.entity) {
        whereClauses.push(`hfm_entity ILIKE $${paramIndex++}`)
        params.push(`%${filters.entity}%`)
      }
      
      if (filters.costGroup) {
        whereClauses.push(`hfm_cost_group ILIKE $${paramIndex++}`)
        params.push(`%${filters.costGroup}%`)
      }
      
      if (filters.supplier) {
        whereClauses.push(`supplier ILIKE $${paramIndex++}`)
        params.push(`%${filters.supplier}%`)
      }
      
      if (filters.commodity) {
        whereClauses.push(`commodity ILIKE $${paramIndex++}`)
        params.push(`%${filters.commodity}%`)
      }
      
      const whereClause = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
      
      const query = `
        SELECT 
          hfm_entity,
          hfm_cost_group,
          fim_account,
          account,
          cost_center,
          SUM(amount_yearly) as total_spend
        FROM fact_p2p_unified
        ${whereClause}
        GROUP BY hfm_entity, hfm_cost_group, fim_account, account, cost_center
        ORDER BY total_spend DESC
        LIMIT 1000
      `
      
      const result = await client.query(query, params)
      
      return this.buildContext(result.rows)
      
    } finally {
      client.release()
    }
  }
}
