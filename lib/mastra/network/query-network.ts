/**
 * Query Router Service
 * 
 * Intelligent auto-routing system for financial analytics queries.
 * Routes queries to appropriate TypeScript services based on intent detection.
 * Replaces Mastra Agent Network with pure TypeScript + Vercel AI SDK.
 * 
 * @module lib/mastra/network/query-network
 * @dependencies lib/services/temporal-analysis-service, lib/services/analytical-query-service
 * @exports executeQuery, streamQuery, detectQueryType
 */

// TODO: Consolidation - temporal-analysis-service and analytical-query-service removed

export interface QueryResult {
  text: string
  data: any[]
  queryType: 'temporal' | 'analytical' | 'simple'
  metadata: {
    year?: number
    recordCount: number
    dataSource: string
    executionTimeMs: number
  }
}

function detectQueryType(query: string): 'temporal' | 'analytical' | 'simple' {
  const lowerQuery = query.toLowerCase()
  
  const temporalKeywords = [
    'monthly', 'quarterly', 'yearly', 'trend', 'over time',
    'yoy', 'year over year', 'q1', 'q2', 'q3', 'q4',
    'month by month', 'quarter by quarter', 'pattern',
    'growth', 'seasonal'
  ]
  
  if (temporalKeywords.some(kw => lowerQuery.includes(kw))) {
    return 'temporal'
  }
  
  const analyticalKeywords = [
    'top', 'supplier', 'vendor', 'commodity', 'category',
    'entity', 'cost center', 'breakdown', 'by supplier',
    'by commodity', 'ranking', 'highest', 'largest'
  ]
  
  if (analyticalKeywords.some(kw => lowerQuery.includes(kw))) {
    return 'analytical'
  }
  
  return 'simple'
}

function extractYear(query: string): number | undefined {
  const match = query.match(/20\d{2}/)
  return match ? parseInt(match[0]) : undefined
}

export async function executeQuery(query: string, options: {
  persona?: 'quick' | 'pro' | 'insight'
  year?: number
  threadId?: string
} = {}): Promise<QueryResult> {
  const startTime = Date.now()
  const { year } = options
  
  const enrichedQuery = year 
    ? `${query} (assume year ${year} if not specified)`
    : query
  
  const queryType = detectQueryType(enrichedQuery)
  const extractedYear = year || extractYear(query)
  
  try {
    // TODO: Consolidation - services removed
    throw new Error('Query network services have been removed during consolidation')
  } catch (error: any) {
    console.error('[QueryRouter] Error executing query:', error.message)
    throw error
  }
}

export async function streamQuery(query: string, options: {
  persona?: 'quick' | 'pro' | 'insight'
  year?: number
  threadId?: string
} = {}): Promise<QueryResult> {
  return executeQuery(query, options)
}

export { detectQueryType }
