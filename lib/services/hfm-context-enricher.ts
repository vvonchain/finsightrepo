/**
 * HFM Context Enricher - Adds HFM entity and cost group context to chat responses
 * Provides hierarchical financial context for manufacturing overhead analytics
 */

import Database from '@/lib/database'
import { FunctionCache } from '@/lib/cache/function-cache'

export interface HFMEntity {
  entity_code: string
  entity_name: string
  location: string
  description?: string
}

export interface HFMCostGroup {
  cost_group: string
  category: string
  typical_accounts: string[]
}

export interface EntityVariant {
  entity_code: string
  spend: number
  transactions: number
}

export interface HFMContext {
  entities: HFMEntity[]
  costGroups: HFMCostGroup[]
  relevantEntity?: HFMEntity
  relevantCostGroups?: HFMCostGroup[]
  entityMetadata?: any[]
  costGroupMetadata?: any[]
  entityVariants?: EntityVariant[]
}

export interface HierarchyPath {
  entity: string
  costGroups: string[]
  fimAccounts: string[]
  level: number
  parentEntity?: string
}

export interface CostCenterInfo {
  code: string
  name: string
  entity: string
  costGroup: string
  spend: number
}

export interface HierarchyNode {
  name: string
  type: 'entity' | 'costGroup' | 'fimAccount' | 'costCenter'
  children: HierarchyNode[]
  spend?: number
  transactionCount?: number
}

export interface HierarchyTree {
  entity: string
  totalSpend: number
  totalTransactions: number
  children: HierarchyNode[]
}

export interface DataCompletenessInfo {
  fullHierarchyRecords: number
  financialOnlyRecords: number
  operationalOnlyRecords: number
  orphanRecords: number
  totalRecords: number
  completenessPercentage: number
}

export interface EnrichedHFMContext extends HFMContext {
  hierarchyPath?: HierarchyPath
  costCenterDetails?: CostCenterInfo
  dataCompleteness?: DataCompletenessInfo
}

// Cache HFM metadata for 30 minutes
const hfmCache = new FunctionCache<HFMContext>({
  ttl: 30 * 60 * 1000,
  maxSize: 50,
  debug: process.env.NODE_ENV === 'development'
})

export class HFMContextEnricher {
  /**
   * Get all HFM entities from database
   */
  static async getHFMEntities(): Promise<HFMEntity[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT DISTINCT 
          hfm_entity as entity_code,
          hfm_entity as entity_name,
          location
        FROM coupaspending
        WHERE hfm_entity IS NOT NULL AND hfm_entity != ''
        ORDER BY hfm_entity
        LIMIT 100
      `)
      
      return result.rows.map(row => ({
        entity_code: row.entity_code,
        entity_name: row.entity_name,
        location: row.location || 'Unknown',
        description: `HFM Entity: ${row.entity_code}`
      }))
    } finally {
      client.release()
    }
  }
  
  /**
   * Get all HFM cost groups from database
   */
  static async getHFMCostGroups(): Promise<HFMCostGroup[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT DISTINCT 
          hfm_cost_group as cost_group,
          ARRAY_AGG(DISTINCT account) as typical_accounts
        FROM coupaspending
        WHERE hfm_cost_group IS NOT NULL AND hfm_cost_group != ''
        GROUP BY hfm_cost_group
        ORDER BY hfm_cost_group
        LIMIT 50
      `)
      
      return result.rows.map(row => ({
        cost_group: row.cost_group,
        category: this.categorizeCostGroup(row.cost_group),
        typical_accounts: (row.typical_accounts || []).slice(0, 5)
      }))
    } finally {
      client.release()
    }
  }
  
  /**
   * Categorize cost group for better context
   */
  private static categorizeCostGroup(costGroup: string): string {
    const normalized = costGroup.toLowerCase()
    
    if (normalized.includes('manufacturing') || normalized.includes('moh')) {
      return 'Manufacturing Overhead'
    }
    if (normalized.includes('r&d') || normalized.includes('research')) {
      return 'Research & Development'
    }
    if (normalized.includes('g&a') || normalized.includes('general')) {
      return 'General & Administrative'
    }
    if (normalized.includes('sales') || normalized.includes('marketing')) {
      return 'Sales & Marketing'
    }
    
    return 'Other'
  }
  
  /**
   * Detect entity variants for ambiguous entity names (e.g., LEAsheville has 5 variants)
   * Returns all matching variants with spend and transaction data
   */
  static async detectEntityVariants(entityName: string, year?: number): Promise<EntityVariant[]> {
    const client = await Database.getClient()
    
    try {
      const yearFilter = year ? `AND fiscal_year_number = ${year}` : ''
      
      // Match entities starting with the base name (e.g., "LEAsheville" matches "LEAshevilleOther", etc.)
      const result = await client.query(`
        SELECT 
          hfm_entity as entity_code,
          SUM(CAST(amount AS DECIMAL)) as spend,
          COUNT(*) as transactions
        FROM coupaspending
        WHERE hfm_entity ILIKE $1
        ${yearFilter}
        GROUP BY hfm_entity
        ORDER BY spend DESC
      `, [`${entityName}%`])
      
      return result.rows.map(row => ({
        entity_code: row.entity_code,
        spend: parseFloat(row.spend) || 0,
        transactions: parseInt(row.transactions) || 0
      }))
    } finally {
      client.release()
    }
  }
  
  /**
   * Extract HFM context from query
   */
  static async extractHFMContext(query: string): Promise<HFMContext> {
    const cacheKey = `hfm_context_${query.substring(0, 100)}`
    const cached = hfmCache.get(cacheKey)
    if (cached) {
      return cached
    }
    
    const [entities, costGroups] = await Promise.all([
      this.getHFMEntities(),
      this.getHFMCostGroups()
    ])
    
    const normalized = query.toLowerCase()
    
    // Find relevant entity
    const relevantEntity = entities.find(entity => 
      normalized.includes(entity.entity_code.toLowerCase()) ||
      normalized.includes(entity.location?.toLowerCase() || '')
    )
    
    // Find relevant cost groups
    const relevantCostGroups = costGroups.filter(group =>
      normalized.includes(group.cost_group.toLowerCase()) ||
      normalized.includes(group.category.toLowerCase())
    )
    
    // Detect entity variants for ambiguous entities (e.g., LEAsheville)
    let entityVariants: EntityVariant[] | undefined
    if (relevantEntity) {
      const variants = await this.detectEntityVariants(relevantEntity.entity_code)
      if (variants.length > 1) {
        entityVariants = variants
        console.log(`[HFM Context] Detected ${variants.length} entity variants for ${relevantEntity.entity_code}`)
      }
    }
    
    const context: HFMContext = {
      entities,
      costGroups,
      relevantEntity,
      relevantCostGroups: relevantCostGroups.length > 0 ? relevantCostGroups : undefined,
      entityVariants
    }
    
    hfmCache.set(cacheKey, context)
    return context
  }
  
  /**
   * Generate HFM context text for chat responses
   */
  static formatHFMContext(hfmContext: HFMContext): string {
    if (!hfmContext.relevantEntity && (!hfmContext.relevantCostGroups || hfmContext.relevantCostGroups.length === 0)) {
      return ''
    }
    
    const parts: string[] = []
    
    if (hfmContext.relevantEntity) {
      parts.push(`**HFM Entity**: ${hfmContext.relevantEntity.entity_code} (${hfmContext.relevantEntity.location})`)
    }
    
    // Add entity variant breakdown if multiple variants detected
    if (hfmContext.entityVariants && hfmContext.entityVariants.length > 1) {
      const formatCurrency = (amount: number) => `$${(amount / 1000000).toFixed(1)}M`
      
      parts.push(`\n**Note**: "${hfmContext.relevantEntity?.entity_code}" includes ${hfmContext.entityVariants.length} entity variants:`)
      
      hfmContext.entityVariants.forEach(variant => {
        parts.push(`- ${variant.entity_code}: ${formatCurrency(variant.spend)} (${variant.transactions.toLocaleString()} transactions)`)
      })
      
      const totalSpend = hfmContext.entityVariants.reduce((sum, v) => sum + v.spend, 0)
      parts.push(`- **Total across all variants**: ${formatCurrency(totalSpend)}`)
      parts.push(`\n**Important**: Clarify in your response which entities are included in the analysis.`)
    }
    
    if (hfmContext.relevantCostGroups && hfmContext.relevantCostGroups.length > 0) {
      const costGroupText = hfmContext.relevantCostGroups
        .map(group => `${group.cost_group} (${group.category})`)
        .join(', ')
      parts.push(`**HFM Cost Groups**: ${costGroupText}`)
    }
    
    return parts.length > 0 ? `\n\n### HFM Financial Context\n${parts.join('\n')}` : ''
  }
  
  /**
   * Get spending by HFM entity
   */
  static async getEntitySpending(entityCode: string, year?: number): Promise<any> {
    const client = await Database.getClient()
    
    try {
      const yearFilter = year ? `AND fiscal_year_number = ${year}` : ''
      
      const result = await client.query(`
        SELECT 
          hfm_entity,
          hfm_cost_group,
          SUM(CAST(amount AS DECIMAL)) as total_spend,
          COUNT(*) as transaction_count
        FROM coupaspending
        WHERE hfm_entity ILIKE $1
        ${yearFilter}
        GROUP BY hfm_entity, hfm_cost_group
        ORDER BY total_spend DESC
        LIMIT 20
      `, [`%${entityCode}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }
  
  /**
   * Get spending by cost group
   */
  static async getCostGroupSpending(costGroup: string, year?: number): Promise<any> {
    const client = await Database.getClient()
    
    try {
      const yearFilter = year ? `AND fiscal_year_number = ${year}` : ''
      
      const result = await client.query(`
        SELECT 
          hfm_cost_group,
          cost_center,
          SUM(CAST(amount AS DECIMAL)) as total_spend,
          COUNT(*) as transaction_count,
          hfm_entity
        FROM coupaspending
        WHERE hfm_cost_group ILIKE $1
        ${yearFilter}
        GROUP BY hfm_cost_group, cost_center, hfm_entity
        ORDER BY total_spend DESC
        LIMIT 20
      `, [`%${costGroup}%`])
      
      return result.rows
    } finally {
      client.release()
    }
  }

  /**
   * Get hierarchy path for an entity from dim_hfm_entity table
   * Returns the complete hierarchy path with cost groups and FIM accounts
   */
  static async getHierarchyPath(entity: string): Promise<HierarchyPath> {
    const client = await Database.getClient()
    
    try {
      const entityResult = await client.query(`
        SELECT 
          entity_code,
          entity_name,
          parent_entity,
          hierarchy_level
        FROM dim_hfm_entity
        WHERE entity_code ILIKE $1
        LIMIT 1
      `, [entity])

      if (entityResult.rows.length === 0) {
        return {
          entity,
          costGroups: [],
          fimAccounts: [],
          level: 0
        }
      }

      const entityData = entityResult.rows[0]

      const costGroupsResult = await client.query(`
        SELECT DISTINCT hfm_cost_group
        FROM fact_full_hierarchy
        WHERE hfm_entity ILIKE $1
          AND hfm_cost_group IS NOT NULL
        ORDER BY hfm_cost_group
        LIMIT 50
      `, [entity])

      const fimAccountsResult = await client.query(`
        SELECT DISTINCT fim_account
        FROM fact_full_hierarchy
        WHERE hfm_entity ILIKE $1
          AND fim_account IS NOT NULL
        ORDER BY fim_account
        LIMIT 50
      `, [entity])

      return {
        entity: entityData.entity_code,
        costGroups: costGroupsResult.rows.map(row => row.hfm_cost_group),
        fimAccounts: fimAccountsResult.rows.map(row => row.fim_account),
        level: entityData.hierarchy_level || 0,
        parentEntity: entityData.parent_entity || undefined
      }
    } finally {
      client.release()
    }
  }

  /**
   * Get cost center details from dim_cost_center table with spend data
   * Returns detailed information about a specific cost center
   */
  static async getCostCenterDetails(costCenter: string): Promise<CostCenterInfo> {
    const client = await Database.getClient()
    
    try {
      const dimResult = await client.query(`
        SELECT 
          cost_center_code,
          cost_center_name,
          hfm_entity,
          hfm_cost_group
        FROM dim_cost_center
        WHERE cost_center_code ILIKE $1
        LIMIT 1
      `, [costCenter])

      if (dimResult.rows.length === 0) {
        return {
          code: costCenter,
          name: costCenter,
          entity: 'Unknown',
          costGroup: 'Unknown',
          spend: 0
        }
      }

      const dimData = dimResult.rows[0]

      const spendResult = await client.query(`
        SELECT 
          COALESCE(SUM(amount_yearly), 0) as total_spend
        FROM fact_full_hierarchy
        WHERE cost_center ILIKE $1
      `, [costCenter])

      const spend = parseFloat(spendResult.rows[0]?.total_spend || '0')

      return {
        code: dimData.cost_center_code,
        name: dimData.cost_center_name,
        entity: dimData.hfm_entity || 'Unknown',
        costGroup: dimData.hfm_cost_group || 'Unknown',
        spend
      }
    } finally {
      client.release()
    }
  }

  /**
   * Get data completeness information from fact tables
   * Returns metrics showing data quality across different fact tables
   */
  static async getDataCompleteness(entity?: string, year?: number): Promise<DataCompletenessInfo> {
    const client = await Database.getClient()
    
    try {
      const entityFilter = entity ? `WHERE hfm_entity ILIKE '%${entity}%'` : ''
      const yearFilter = year ? `AND fiscal_year = ${year}` : ''
      const whereClause = entityFilter ? `${entityFilter} ${yearFilter}` : (year ? `WHERE fiscal_year = ${year}` : '')

      const fullHierarchyResult = await client.query(`
        SELECT COUNT(*) as count
        FROM fact_full_hierarchy
        ${whereClause}
      `)

      const financialOnlyResult = await client.query(`
        SELECT COUNT(*) as count
        FROM fact_financial_only
        ${whereClause}
      `)

      const operationalOnlyResult = await client.query(`
        SELECT COUNT(*) as count
        FROM fact_operational_only
        ${whereClause}
      `)

      const orphanResult = await client.query(`
        SELECT COUNT(*) as count
        FROM fact_orphan
        ${whereClause}
      `)

      const fullHierarchyRecords = parseInt(fullHierarchyResult.rows[0]?.count || '0')
      const financialOnlyRecords = parseInt(financialOnlyResult.rows[0]?.count || '0')
      const operationalOnlyRecords = parseInt(operationalOnlyResult.rows[0]?.count || '0')
      const orphanRecords = parseInt(orphanResult.rows[0]?.count || '0')
      const totalRecords = fullHierarchyRecords + financialOnlyRecords + operationalOnlyRecords + orphanRecords

      const completenessPercentage = totalRecords > 0 
        ? (fullHierarchyRecords / totalRecords) * 100 
        : 0

      return {
        fullHierarchyRecords,
        financialOnlyRecords,
        operationalOnlyRecords,
        orphanRecords,
        totalRecords,
        completenessPercentage: parseFloat(completenessPercentage.toFixed(2))
      }
    } finally {
      client.release()
    }
  }

  /**
   * Enrich HFM context with hierarchy path, cost center details, and data completeness
   * This is the main method that combines all enrichment features
   */
  static async enrichWithHFMContext(
    query: string,
    entity?: string,
    costCenter?: string
  ): Promise<EnrichedHFMContext> {
    const baseContext = await this.extractHFMContext(query)
    
    const enrichedContext: EnrichedHFMContext = {
      ...baseContext
    }

    const entityToUse = entity || baseContext.relevantEntity?.entity_code

    if (entityToUse) {
      try {
        enrichedContext.hierarchyPath = await this.getHierarchyPath(entityToUse)
      } catch (error) {
        console.error('[HFM Context] Error getting hierarchy path:', error)
      }

      try {
        enrichedContext.dataCompleteness = await this.getDataCompleteness(entityToUse)
      } catch (error) {
        console.error('[HFM Context] Error getting data completeness:', error)
      }
    }

    if (costCenter) {
      try {
        enrichedContext.costCenterDetails = await this.getCostCenterDetails(costCenter)
      } catch (error) {
        console.error('[HFM Context] Error getting cost center details:', error)
      }
    }

    return enrichedContext
  }

  /**
   * Build hierarchy tree for visualization in Deep Dive reports
   * Returns a tree structure: Entity → Cost Groups → FIM Accounts → Cost Centers
   */
  static async getHierarchyTree(entity: string): Promise<HierarchyTree> {
    const client = await Database.getClient()
    
    try {
      const hierarchyData = await client.query(`
        SELECT 
          hfm_entity,
          hfm_cost_group,
          fim_account,
          cost_center,
          SUM(amount_yearly) as total_spend,
          SUM(transaction_count) as total_transactions
        FROM fact_full_hierarchy
        WHERE hfm_entity ILIKE $1
        GROUP BY hfm_entity, hfm_cost_group, fim_account, cost_center
        ORDER BY total_spend DESC
      `, [entity])

      const totalSpend = hierarchyData.rows.reduce((sum, row) => 
        sum + parseFloat(row.total_spend || '0'), 0
      )
      const totalTransactions = hierarchyData.rows.reduce((sum, row) => 
        sum + parseInt(row.total_transactions || '0'), 0
      )

      const costGroupMap = new Map<string, HierarchyNode>()
      const fimAccountMap = new Map<string, Map<string, HierarchyNode>>()

      hierarchyData.rows.forEach(row => {
        const costGroup = row.hfm_cost_group || 'Unknown'
        const fimAccount = row.fim_account || 'Unknown'
        const costCenter = row.cost_center || 'Unknown'
        const spend = parseFloat(row.total_spend || '0')
        const transactions = parseInt(row.total_transactions || '0')

        if (!costGroupMap.has(costGroup)) {
          costGroupMap.set(costGroup, {
            name: costGroup,
            type: 'costGroup',
            children: [],
            spend: 0,
            transactionCount: 0
          })
        }

        const costGroupNode = costGroupMap.get(costGroup)!
        costGroupNode.spend! += spend
        costGroupNode.transactionCount! += transactions

        if (!fimAccountMap.has(costGroup)) {
          fimAccountMap.set(costGroup, new Map())
        }

        const fimAccountsForGroup = fimAccountMap.get(costGroup)!
        if (!fimAccountsForGroup.has(fimAccount)) {
          const fimAccountNode: HierarchyNode = {
            name: fimAccount,
            type: 'fimAccount',
            children: [],
            spend: 0,
            transactionCount: 0
          }
          fimAccountsForGroup.set(fimAccount, fimAccountNode)
          costGroupNode.children.push(fimAccountNode)
        }

        const fimAccountNode = fimAccountsForGroup.get(fimAccount)!
        fimAccountNode.spend! += spend
        fimAccountNode.transactionCount! += transactions

        const costCenterNode: HierarchyNode = {
          name: costCenter,
          type: 'costCenter',
          children: [],
          spend,
          transactionCount: transactions
        }
        fimAccountNode.children.push(costCenterNode)
      })

      const children = Array.from(costGroupMap.values())

      return {
        entity,
        totalSpend,
        totalTransactions,
        children
      }
    } finally {
      client.release()
    }
  }

  /**
   * Detect if data contains HFM hierarchy fields
   * Returns true if data has entity_name, cost_group_name, or account_name fields
   */
  static detectHFMFieldsInData(data: any[]): boolean {
    if (!data || data.length === 0) return false
    
    const firstRow = data[0]
    const columns = Object.keys(firstRow)
    
    const hfmFields = [
      'hfm_entity', 'entity_name', 
      'hfm_cost_group', 'cost_group_name',
      'fim_account', 'account_name',
      'cost_center', 'cost_center_name',
      'gl_account'
    ]
    
    return hfmFields.some(field => columns.includes(field))
  }

  /**
   * Extract hierarchy breadcrumbs from data rows
   * Returns array of hierarchy paths found in the data
   */
  static extractHierarchyFromData(data: any[]): string[] {
    if (!data || data.length === 0) return []
    
    const hierarchyPaths: Set<string> = new Set()
    
    data.forEach(row => {
      const parts: string[] = []
      
      const hierarchyOrder = [
        { key: 'entity_name', fallback: 'hfm_entity' },
        { key: 'cost_group_name', fallback: 'hfm_cost_group' },
        { key: 'account_name', fallback: 'fim_account' },
        { key: 'cost_center_name', fallback: 'cost_center' },
        { key: 'commodity_name', fallback: 'commodity' },
        { key: 'supplier_name', fallback: 'supplier' }
      ]
      
      hierarchyOrder.forEach(level => {
        const value = row[level.key] || row[level.fallback]
        if (value && value !== null && value !== 'NULL' && value !== '' && value !== 'null') {
          parts.push(String(value))
        }
      })
      
      if (parts.length > 0) {
        hierarchyPaths.add(parts.join(' → '))
      }
    })
    
    return Array.from(hierarchyPaths).slice(0, 5)
  }

  /**
   * Format hierarchy breadcrumbs for Quick mode with emoji
   * Format: 📍 Entity → Cost Group → Account → Cost Center
   */
  static formatHierarchyBreadcrumbs(data: any[]): string {
    const paths = this.extractHierarchyFromData(data)
    if (paths.length === 0) return ''
    
    if (paths.length === 1) {
      return `📍 ${paths[0]}`
    }
    
    return `📍 **Hierarchy Paths:**\n${paths.map(p => `  • ${p}`).join('\n')}`
  }

  /**
   * Format full 8-level hierarchy path for Pro mode
   * Format: Entity → Cost Group → FIM Account → Cost Center → GL Account → Commodity → Supplier → Location
   */
  static formatFullHierarchyPath(data: any[]): string {
    if (!data || data.length === 0) return ''
    
    const firstRow = data[0]
    const parts: string[] = []
    
    const fullHierarchy = [
      { key: 'entity_name', fallback: 'hfm_entity', label: 'Entity' },
      { key: 'cost_group_name', fallback: 'hfm_cost_group', label: 'Cost Group' },
      { key: 'account_name', fallback: 'fim_account', label: 'FIM Account' },
      { key: 'cost_center_name', fallback: 'cost_center', label: 'Cost Center' },
      { key: 'gl_account_name', fallback: 'gl_account', label: 'GL Account' },
      { key: 'commodity_name', fallback: 'commodity', label: 'Commodity' },
      { key: 'supplier_name', fallback: 'supplier', label: 'Supplier' },
      { key: 'location', fallback: null, label: 'Location' }
    ]
    
    fullHierarchy.forEach(level => {
      const value = firstRow[level.key] || (level.fallback ? firstRow[level.fallback] : null)
      if (value && value !== null && value !== 'NULL' && value !== '' && value !== 'null') {
        parts.push(`**${level.label}**: ${value}`)
      }
    })
    
    if (parts.length === 0) return ''
    
    return `### 📊 Full Hierarchy Path\n${parts.join(' → ')}`
  }

  /**
   * Detect data tier based on available fields
   * Tier 1: Full Hierarchy (8 levels)
   * Tier 2: Financial Only (HFM + FIM)
   * Tier 3: Operational Only (Commodity + Supplier)
   * Tier 4: Orphan (minimal fields)
   */
  static detectDataTier(data: any[]): { tier: string; description: string } {
    if (!data || data.length === 0) {
      return { tier: 'Unknown', description: 'No data available' }
    }
    
    const firstRow = data[0]
    const columns = Object.keys(firstRow)
    
    const hasFinancial = columns.includes('hfm_entity') || columns.includes('entity_name')
    const hasFIM = columns.includes('fim_account') || columns.includes('account_name')
    const hasCostCenter = columns.includes('cost_center') || columns.includes('cost_center_name')
    const hasOperational = columns.includes('commodity') || columns.includes('commodity_name')
    const hasSupplier = columns.includes('supplier') || columns.includes('supplier_name')
    
    if (hasFinancial && hasFIM && hasCostCenter && hasOperational && hasSupplier) {
      return {
        tier: 'Tier 1',
        description: 'Full Hierarchy (Complete 8-level financial and operational data)'
      }
    }
    
    if (hasFinancial && hasFIM) {
      return {
        tier: 'Tier 2',
        description: 'Financial Only (HFM entity, cost group, FIM account hierarchy)'
      }
    }
    
    if (hasOperational && hasSupplier) {
      return {
        tier: 'Tier 3',
        description: 'Operational Only (Commodity and supplier procurement data)'
      }
    }
    
    return {
      tier: 'Tier 4',
      description: 'Orphan (Partial data with limited hierarchy)'
    }
  }

  /**
   * Enrich data with spend classification from dim_commodity
   * Returns classification: Direct, Indirect, or External Service
   */
  static async enrichWithSpendClassification(commodityName: string): Promise<string> {
    // dim_commodity table doesn't have spend_classification column
    // Use heuristic approach based on commodity name
    const normalized = commodityName.toLowerCase()
    if (normalized.includes('direct') || normalized.includes('material') || normalized.includes('component')) {
      return 'Direct'
    }
    if (normalized.includes('service') || normalized.includes('consulting') || normalized.includes('professional')) {
      return 'External Service'
    }
    return 'Indirect'
  }

  /**
   * Format spend classification badge with emoji
   * 🔵 Direct | 🟡 Indirect | 🟢 External Service
   */
  static formatSpendClassificationBadge(classification: string): string {
    const badges: Record<string, string> = {
      'Direct': '🔵 Direct',
      'Indirect': '🟡 Indirect',
      'External Service': '🟢 External Service',
      'Unknown': '⚪ Unclassified'
    }
    
    return badges[classification] || '⚪ Unclassified'
  }

  /**
   * Generate drill-down suggestions based on available dimensions
   * Returns formatted suggestions for Pro mode
   */
  static generateDrillDownSuggestions(data: any[]): string {
    if (!data || data.length === 0) return ''
    
    const firstRow = data[0]
    const columns = Object.keys(firstRow)
    
    const availableDimensions: string[] = []
    
    const dimensionMapping = [
      { keys: ['cost_center', 'cost_center_name'], label: 'Cost Center' },
      { keys: ['commodity', 'commodity_name'], label: 'Commodity' },
      { keys: ['supplier', 'supplier_name'], label: 'Supplier' },
      { keys: ['hfm_cost_group', 'cost_group_name'], label: 'Cost Group' },
      { keys: ['fim_account', 'account_name'], label: 'FIM Account' },
      { keys: ['gl_account', 'gl_account_name'], label: 'GL Account' },
      { keys: ['location'], label: 'Location' },
      { keys: ['fiscal_year', 'fiscal_year_number'], label: 'Fiscal Year' }
    ]
    
    dimensionMapping.forEach(dim => {
      if (dim.keys.some(key => columns.includes(key))) {
        availableDimensions.push(dim.label)
      }
    })
    
    if (availableDimensions.length === 0) return ''
    
    const suggestions = availableDimensions.slice(0, 4).join(' | ')
    return `\n\n💡 **Drill down**: ${suggestions}`
  }

  /**
   * Enrich tool results data with hierarchy breadcrumbs, spend classification, and data quality
   * This is the main enrichment method to be called by formatters
   */
  static async enrichToolResultsData(data: any[]): Promise<{
    hasHFMFields: boolean
    hierarchyBreadcrumbs: string
    fullHierarchyPath: string
    dataTier: { tier: string; description: string }
    drillDownSuggestions: string
    spendClassifications?: Array<{ commodity: string; classification: string; badge: string }>
  }> {
    const hasHFMFields = this.detectHFMFieldsInData(data)
    const hierarchyBreadcrumbs = this.formatHierarchyBreadcrumbs(data)
    const fullHierarchyPath = this.formatFullHierarchyPath(data)
    const dataTier = this.detectDataTier(data)
    const drillDownSuggestions = this.generateDrillDownSuggestions(data)
    
    const spendClassifications: Array<{ commodity: string; classification: string; badge: string }> = []
    
    if (hasHFMFields && data.length > 0) {
      const uniqueCommodities = new Set<string>()
      data.forEach(row => {
        const commodity = row.commodity_name || row.commodity
        if (commodity && commodity !== 'NULL' && commodity !== '') {
          uniqueCommodities.add(String(commodity))
        }
      })
      
      for (const commodity of Array.from(uniqueCommodities).slice(0, 5)) {
        const classification = await this.enrichWithSpendClassification(commodity)
        const badge = this.formatSpendClassificationBadge(classification)
        spendClassifications.push({ commodity, classification, badge })
      }
    }
    
    return {
      hasHFMFields,
      hierarchyBreadcrumbs,
      fullHierarchyPath,
      dataTier,
      drillDownSuggestions,
      spendClassifications: spendClassifications.length > 0 ? spendClassifications : undefined
    }
  }
}
