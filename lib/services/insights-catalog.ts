import { Database } from '@/lib/database'

export interface InsightCatalogEntry {
  id: number
  title: string
  category: string
  status: string
  savings_amount: number
  savings_lower_bound: number | null
  savings_upper_bound: number | null
  annualized_baseline: number
  entities: string[]
  cost_groups: string[]
  commodities: string[]
  suppliers: string[]
  executive_summary: string
  confidence_score: number | null
  created_at: string
  updated_at: string
}

interface CachedCatalog {
  catalog: InsightCatalogEntry[]
  timestamp: number
}

const CACHE_DURATION_MS = 5 * 60 * 1000
let catalogCache: CachedCatalog | null = null

function extractDimensionalContext(filterCriteria: any): {
  entities: string[]
  costGroups: string[]
  commodities: string[]
  suppliers: string[]
} {
  const entities = new Set<string>()
  const costGroups = new Set<string>()
  const commodities = new Set<string>()
  const suppliers = new Set<string>()

  if (filterCriteria) {
    if (filterCriteria.hfm_entities) {
      filterCriteria.hfm_entities.forEach((e: string) => entities.add(e))
    }
    if (filterCriteria.hfmEntities) {
      filterCriteria.hfmEntities.forEach((e: string) => entities.add(e))
    }
    if (filterCriteria.hfm_cost_groups) {
      filterCriteria.hfm_cost_groups.forEach((cg: string) => costGroups.add(cg))
    }
    if (filterCriteria.hfmCostGroups) {
      filterCriteria.hfmCostGroups.forEach((cg: string) => costGroups.add(cg))
    }
    if (filterCriteria.commodities) {
      filterCriteria.commodities.forEach((c: string) => commodities.add(c))
    }
    if (filterCriteria.suppliers) {
      filterCriteria.suppliers.forEach((s: string) => suppliers.add(s))
    }
  }

  return {
    entities: Array.from(entities),
    costGroups: Array.from(costGroups),
    commodities: Array.from(commodities),
    suppliers: Array.from(suppliers)
  }
}

function removeSavingsFromTitle(title: string): string {
  return title
    .replace(/\s*\(\$[\d.,]+[KM]?\s*-\s*\$[\d.,]+[KM]?\)/gi, '')
    .replace(/\s*\(\$[\d.,]+[KM]?\)/gi, '')
    .trim()
}

export async function loadInsightsCatalog(): Promise<InsightCatalogEntry[]> {
  const now = Date.now()
  
  if (catalogCache && (now - catalogCache.timestamp) < CACHE_DURATION_MS) {
    console.log('[InsightsCatalog] Returning cached catalog')
    return catalogCache.catalog
  }

  const startTime = Date.now()
  console.log('[InsightsCatalog] Loading insights catalog from database...')

  try {
    const result = await Database.query(`
      SELECT 
        id,
        title,
        category,
        status,
        savings_amount,
        savings_lower_bound,
        savings_upper_bound,
        annualized_baseline,
        executive_summary,
        evidence_filter_criteria,
        confidence,
        created_at,
        updated_at
      FROM ai_insights
      WHERE status != 'rejected'
      ORDER BY savings_amount DESC NULLS LAST, id DESC
    `)

    const catalog: InsightCatalogEntry[] = result.rows.map(row => {
      const dimensionalContext = extractDimensionalContext(
        row.evidence_filter_criteria
      )

      const savingsAmount = row.savings_amount 
        || row.savings_lower_bound 
        || row.annualized_baseline 
        || 0

      return {
        id: row.id,
        title: removeSavingsFromTitle(row.title),
        category: row.category || 'Uncategorized',
        status: row.status || 'draft',
        savings_amount: typeof savingsAmount === 'string' 
          ? parseFloat(savingsAmount) 
          : savingsAmount,
        savings_lower_bound: row.savings_lower_bound || null,
        savings_upper_bound: row.savings_upper_bound || null,
        annualized_baseline: row.annualized_baseline || 0,
        entities: dimensionalContext.entities,
        cost_groups: dimensionalContext.costGroups,
        commodities: dimensionalContext.commodities,
        suppliers: dimensionalContext.suppliers,
        executive_summary: row.executive_summary || '',
        confidence_score: row.confidence || null,
        created_at: row.created_at,
        updated_at: row.updated_at
      }
    })

    const loadTime = Date.now() - startTime
    console.log(`[InsightsCatalog] Loaded ${catalog.length} insights in ${loadTime}ms`)

    catalogCache = {
      catalog,
      timestamp: now
    }

    return catalog
  } catch (error) {
    console.error('[InsightsCatalog] Error loading catalog:', error)
    return []
  }
}

export function formatInsightsCatalogForContext(catalog: InsightCatalogEntry[]): string {
  if (catalog.length === 0) {
    return 'No insights available in the system.'
  }

  const formatCurrency = (amount: number): string => {
    if (!amount || isNaN(amount)) return '$0M'
    const millions = amount / 1000000
    return `$${millions.toFixed(1)}M`
  }

  const formatDate = (dateString: string): string => {
    if (!dateString) return 'N/A'
    try {
      const date = new Date(dateString)
      return date.toISOString().split('T')[0]
    } catch {
      return 'N/A'
    }
  }

  const header = `# Available Insights (${catalog.length} total)

**Complete catalog with full, untruncated data for all insights. All dimensional data and executive summaries are provided in full.**

| ID | Title | Category | Status | Savings | Baseline | Executive Summary | Entities | Suppliers | Commodities | Cost Groups | Confidence | Updated |
|----|-------|----------|--------|---------|----------|-------------------|----------|-----------|-------------|-------------|------------|---------|`

  const rows = catalog.map(insight => {
    const entities = insight.entities.length > 0 ? insight.entities.join(', ') : 'None'
    const suppliers = insight.suppliers.length > 0 ? insight.suppliers.join(', ') : 'None'
    const commodities = insight.commodities.length > 0 ? insight.commodities.join(', ') : 'None'
    const costGroups = insight.cost_groups.length > 0 ? insight.cost_groups.join(', ') : 'None'

    const title = insight.title

    const savingsDisplay = (insight.savings_lower_bound && insight.savings_upper_bound)
      ? `${formatCurrency(insight.savings_lower_bound)}-${formatCurrency(insight.savings_upper_bound)}`
      : formatCurrency(insight.savings_amount)

    const summary = insight.executive_summary || 'No summary available'

    const confidenceDisplay = insight.confidence_score 
      ? `${(insight.confidence_score * 100).toFixed(0)}%` 
      : 'N/A'

    return `| ${insight.id} | ${title} | ${insight.category} | ${insight.status} | ${savingsDisplay} | ${formatCurrency(insight.annualized_baseline)} | ${summary} | ${entities} | ${suppliers} | ${commodities} | ${costGroups} | ${confidenceDisplay} | ${formatDate(insight.updated_at)} |`
  }).join('\n')

  const totalSavings = catalog.reduce((sum, i) => sum + (i.savings_amount || 0), 0)
  const footer = `\n\n**Total Savings Across All Insights: ${formatCurrency(totalSavings)}**

**Note:** This catalog contains complete, untruncated data for all insights including full executive summaries and complete dimensional information (entities, suppliers, commodities, cost groups). You can answer any question about insights using this data without needing to load additional details.`

  return `${header}\n${rows}${footer}`
}

export function getInsightById(catalog: InsightCatalogEntry[], id: number): InsightCatalogEntry | null {
  return catalog.find(i => i.id === id) || null
}

export function filterInsightsByCategory(catalog: InsightCatalogEntry[], category: string): InsightCatalogEntry[] {
  const categoryLower = category.toLowerCase()
  return catalog.filter(i => i.category.toLowerCase().includes(categoryLower))
}

export function filterInsightsByEntity(catalog: InsightCatalogEntry[], entity: string): InsightCatalogEntry[] {
  const entityLower = entity.toLowerCase()
  return catalog.filter(i => 
    i.entities.some(e => e.toLowerCase().includes(entityLower))
  )
}

export function filterInsightsBySupplier(catalog: InsightCatalogEntry[], supplier: string): InsightCatalogEntry[] {
  const supplierLower = supplier.toLowerCase()
  return catalog.filter(i => 
    i.suppliers.some(s => s.toLowerCase().includes(supplierLower))
  )
}

export function clearInsightsCatalogCache(): void {
  catalogCache = null
  console.log('[InsightsCatalog] Cache cleared')
}
