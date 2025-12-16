/**
 * Shared configuration for sample queries used in cache pre-generation
 * and admin cache management
 * 
 * CONTEXT INJECTION DEFAULTS:
 * - limit: 10 (default result limit for top N queries)
 * - year: NOT defaulted - queries show multi-year (2023+2024) data by default
 *   Use explicit year (e.g., "in 2024") to filter to a single year
 * 
 * TABLE ROUTING:
 * - Supplier/Commodity queries → baanspending (shows ALL Asheville entities combined)
 * - Entity/Cost Group/Cost Center queries → coupaspending (supports entity-specific filtering)
 */

export interface SampleQuery {
  category: string
  query: string
}

export const SAMPLE_QUERIES: SampleQuery[] = [
  // Cost Savings Opportunities (2 queries) - NEW PRIMARY FOCUS
  {
    category: 'Cost Savings',
    query: 'What are the top cost savings opportunities?'
  },
  {
    category: 'Cost Savings',
    query: 'Show savings opportunities by commodity'
  },
  
  // Supplier Analysis (2 queries) - ALL Asheville entities combined via baanspending
  {
    category: 'Supplier Analysis',
    query: 'Show top 10 suppliers by spend in 2024'
  },
  {
    category: 'Supplier Analysis',
    query: 'Compare CYIENT spending FY2023 vs FY2024'
  },
  
  // Commodity Analysis (2 queries) - ALL Asheville entities combined via baanspending
  {
    category: 'Commodity Analysis',
    query: 'top commodities by spend'
  },
  {
    category: 'Commodity Analysis',
    query: 'Show Professional Services spending by year'
  },
  
  // Entity & Cost Group Analysis (4 queries)
  {
    category: 'Entity Analysis',
    query: 'LEAsheville spending by cost group'
  },
  {
    category: 'Cost Group Analysis',
    query: 'spending by cost group'
  },
  {
    category: 'Cost Group Analysis',
    query: 'Compare Manufacturing Overhead spending by entity'
  },
  {
    category: 'Cost Group Analysis',
    query: 'Show R&D cost group spending for each HFM entity in 2024'
  },
  
  // FIM Account Analysis (1 query)
  {
    category: 'FIM Account Analysis',
    query: 'Top FIM accounts by spend for LEAsheville'
  },
  
  // Temporal Analysis (1 query)
  {
    category: 'Quarterly Trends',
    query: 'Show quarterly spending trends'
  }
]

// Unified to single Pro mode (Quick mode deprecated)
export const PERSONAS = ['pro'] as const

export type Persona = typeof PERSONAS[number]

export interface QueryPersonaCombination {
  query: string
  category: string
  persona: Persona
}

/**
 * Get all query/persona combinations for cache generation
 */
export function getAllQueryPersonaCombinations(): QueryPersonaCombination[] {
  const combinations: QueryPersonaCombination[] = []
  
  for (const sample of SAMPLE_QUERIES) {
    for (const persona of PERSONAS) {
      combinations.push({
        query: sample.query,
        category: sample.category,
        persona
      })
    }
  }
  
  return combinations
}

/**
 * Get total number of combinations
 */
export function getTotalCombinations(): number {
  return SAMPLE_QUERIES.length * PERSONAS.length
}
