/**
 * Schema Semantic Search - Find relevant tables/columns/patterns using embeddings
 * Uses pgvector for sub-100ms semantic matching
 */

import Database from '@/lib/database'
import { EmbeddingService } from '@/lib/embedding-service'
import { FunctionCache, hashString } from '@/lib/cache/function-cache'
import { 
  SCHEMA_REGISTRY, 
  QUERY_PATTERNS, 
  SchemaTable, 
  SchemaColumn,
  QueryPattern,
  findQueryPattern,
  findTableByTerm,
  findColumnByTerm
} from './schema-registry'

export interface SchemaMatch {
  type: 'table' | 'column' | 'pattern'
  confidence: number
  tableName?: string
  columnName?: string
  pattern?: QueryPattern
  sqlTemplate?: string
  naturalLanguageMatch: string
}

export interface QueryIntent {
  tables: string[]
  columns: string[]
  aggregations: string[]
  filters: Record<string, any>
  pattern?: QueryPattern
  confidence: number
}

export class SchemaSemanticSearch {
  private embeddingService: EmbeddingService
  private schemaSearchCache: FunctionCache<SchemaMatch[]>
  private queryIntentCache: FunctionCache<QueryIntent>

  constructor() {
    this.embeddingService = new EmbeddingService({
      provider: 'google',
      useLatestModel: true
    })

    // Cache for schema element search (30 min TTL, schema doesn't change often)
    this.schemaSearchCache = new FunctionCache<SchemaMatch[]>({
      ttl: 30 * 60 * 1000, // 30 minutes
      maxSize: 2000,
      debug: process.env.NODE_ENV === 'development',
      onHit: (key) => {
        console.log(`[SchemaSearchCache HIT] ${key.substring(0, 50)}...`)
      },
      onMiss: (key) => {
        console.log(`[SchemaSearchCache MISS] ${key.substring(0, 50)}...`)
      }
    })

    // Cache for query intent analysis (30 min TTL)
    this.queryIntentCache = new FunctionCache<QueryIntent>({
      ttl: 30 * 60 * 1000, // 30 minutes
      maxSize: 1000,
      debug: process.env.NODE_ENV === 'development',
      onHit: (key) => {
        console.log(`[QueryIntentCache HIT] ${key.substring(0, 50)}...`)
      },
      onMiss: (key) => {
        console.log(`[QueryIntentCache MISS] ${key.substring(0, 50)}...`)
      }
    })
  }

  /**
   * Initialize schema embeddings in database
   * Run this once during deployment or schema changes
   */
  async initializeSchemaEmbeddings(): Promise<void> {
    const client = await Database.getClient()
    
    try {
      // Create table for schema embeddings if not exists
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_embeddings (
          id SERIAL PRIMARY KEY,
          element_type VARCHAR(50) NOT NULL,
          element_id VARCHAR(200) NOT NULL,
          element_name VARCHAR(200) NOT NULL,
          description TEXT NOT NULL,
          natural_language_terms TEXT[] NOT NULL,
          embedding vector(768),
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW()
        );
        
        CREATE INDEX IF NOT EXISTS schema_embeddings_vector_idx 
        ON schema_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
        
        CREATE INDEX IF NOT EXISTS schema_embeddings_type_idx 
        ON schema_embeddings(element_type);
      `)

      // Clear existing embeddings
      await client.query('DELETE FROM schema_embeddings')

      // Generate embeddings for all tables
      for (const table of SCHEMA_REGISTRY) {
        const tableText = `${table.description} ${table.naturalLanguageTerms.join(' ')}`
        const tableEmbedding = await this.embeddingService.generateEmbedding(tableText)
        
        await client.query(`
          INSERT INTO schema_embeddings (
            element_type, element_id, element_name, description, 
            natural_language_terms, embedding, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          'table',
          table.tableName,
          table.tableName,
          table.description,
          table.naturalLanguageTerms,
          JSON.stringify(tableEmbedding),
          JSON.stringify({ commonQueries: table.commonQueries })
        ])

        // Generate embeddings for each column
        for (const column of table.columns) {
          const columnText = `${table.tableName}.${column.columnName}: ${column.description} ${column.naturalLanguageTerms.join(' ')}`
          const columnEmbedding = await this.embeddingService.generateEmbedding(columnText)
          
          await client.query(`
            INSERT INTO schema_embeddings (
              element_type, element_id, element_name, description,
              natural_language_terms, embedding, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `, [
            'column',
            `${table.tableName}.${column.columnName}`,
            column.columnName,
            column.description,
            column.naturalLanguageTerms,
            JSON.stringify(columnEmbedding),
            JSON.stringify({
              tableName: table.tableName,
              dataType: column.dataType,
              aggregatable: column.aggregatable,
              filterable: column.filterable
            })
          ])
        }
      }

      // Generate embeddings for query patterns
      for (const pattern of QUERY_PATTERNS) {
        const patternText = `${pattern.description} ${pattern.naturalLanguagePatterns.join(' ')} ${pattern.examples.join(' ')}`
        const patternEmbedding = await this.embeddingService.generateEmbedding(patternText)
        
        await client.query(`
          INSERT INTO schema_embeddings (
            element_type, element_id, element_name, description,
            natural_language_terms, embedding, metadata
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
          'pattern',
          pattern.patternId,
          pattern.patternId,
          pattern.description,
          pattern.naturalLanguagePatterns,
          JSON.stringify(patternEmbedding),
          JSON.stringify({
            sqlTemplate: pattern.sqlTemplate,
            requiredTables: pattern.requiredTables,
            requiredParameters: pattern.requiredParameters
          })
        ])
      }

      console.log('[SchemaSemanticSearch] Successfully initialized schema embeddings')
      console.log(`  - ${SCHEMA_REGISTRY.length} tables`)
      console.log(`  - ${SCHEMA_REGISTRY.reduce((sum, t) => sum + t.columns.length, 0)} columns`)
      console.log(`  - ${QUERY_PATTERNS.length} query patterns`)
      
    } finally {
      client.release()
    }
  }

  /**
   * FAST PATH: Pattern matching for common queries
   * Returns immediately if exact pattern match found
   */
  async matchQueryPattern(query: string): Promise<SchemaMatch | null> {
    // Try exact pattern matching first (no AI needed)
    const pattern = findQueryPattern(query)
    if (pattern) {
      return {
        type: 'pattern',
        confidence: 0.95,
        pattern,
        sqlTemplate: pattern.sqlTemplate,
        naturalLanguageMatch: pattern.naturalLanguagePatterns[0]
      }
    }

    return null
  }

  /**
   * SEMANTIC SEARCH: Find relevant schema elements using embeddings
   * Sub-100ms lookup for fuzzy query matching
   * CACHED: 30 minute TTL (schema doesn't change often)
   */
  async findRelevantSchemaElements(query: string, limit: number = 5): Promise<SchemaMatch[]> {
    // Normalize query for caching
    const normalizedQuery = query.toLowerCase().trim()
    const cacheKey = `schema:${hashString(normalizedQuery)}:${limit}`
    
    // Check cache first
    const cached = this.schemaSearchCache.get(cacheKey)
    if (cached) {
      return cached
    }

    // Cache miss - perform search
    const matches = await this.findRelevantSchemaElementsUncached(query, limit)
    
    // Cache the result
    this.schemaSearchCache.set(cacheKey, matches)
    
    return matches
  }

  private async findRelevantSchemaElementsUncached(query: string, limit: number = 5): Promise<SchemaMatch[]> {
    const client = await Database.getClient()
    const matches: SchemaMatch[] = []
    
    try {
      // Generate query embedding
      const queryEmbedding = await this.embeddingService.generateEmbedding(query)
      
      // Search schema embeddings using cosine similarity
      const result = await client.query(`
        SELECT 
          element_type,
          element_id,
          element_name,
          description,
          metadata,
          1 - (embedding <=> $1::vector) as similarity
        FROM schema_embeddings
        WHERE 1 - (embedding <=> $1::vector) > 0.7
        ORDER BY embedding <=> $1::vector
        LIMIT $2
      `, [JSON.stringify(queryEmbedding), limit])

      for (const row of result.rows) {
        const match: SchemaMatch = {
          type: row.element_type,
          confidence: row.similarity,
          naturalLanguageMatch: row.description
        }

        if (row.element_type === 'table') {
          match.tableName = row.element_name
        } else if (row.element_type === 'column') {
          match.columnName = row.element_name
          match.tableName = row.metadata.tableName
        } else if (row.element_type === 'pattern') {
          match.pattern = QUERY_PATTERNS.find(p => p.patternId === row.element_id) || undefined
          match.sqlTemplate = row.metadata.sqlTemplate
        }

        matches.push(match)
      }

      return matches
      
    } finally {
      client.release()
    }
  }

  /**
   * HYBRID SEARCH: Combine pattern matching + semantic search + keyword extraction
   * Returns comprehensive query intent
   * CACHED: 30 minute TTL
   */
  async analyzeQueryIntent(query: string): Promise<QueryIntent> {
    // Normalize query for caching
    const normalizedQuery = query.toLowerCase().trim()
    const cacheKey = `intent:${hashString(normalizedQuery)}`
    
    // Check cache first
    const cached = this.queryIntentCache.get(cacheKey)
    if (cached) {
      return cached
    }

    // Cache miss - perform analysis
    const intent = await this.analyzeQueryIntentUncached(query)
    
    // Cache the result
    this.queryIntentCache.set(cacheKey, intent)
    
    return intent
  }

  private async analyzeQueryIntentUncached(query: string): Promise<QueryIntent> {
    // Step 1: Try fast pattern matching
    const patternMatch = await this.matchQueryPattern(query)
    
    if (patternMatch && patternMatch.confidence > 0.9) {
      // High-confidence pattern match - use it directly
      return {
        tables: patternMatch.pattern?.requiredTables || [],
        columns: [],
        aggregations: this.extractAggregations(query),
        filters: this.extractFilters(query),
        pattern: patternMatch.pattern,
        confidence: patternMatch.confidence
      }
    }

    // Step 2: Semantic search for fuzzy queries
    const semanticMatches = await this.findRelevantSchemaElements(query)
    
    const tables = semanticMatches
      .filter(m => m.type === 'table')
      .map(m => m.tableName!)
      .filter(Boolean)

    const columns = semanticMatches
      .filter(m => m.type === 'column')
      .map(m => `${m.tableName}.${m.columnName}`)
      .filter(Boolean)

    const bestPattern = semanticMatches
      .filter(m => m.type === 'pattern')
      .sort((a, b) => b.confidence - a.confidence)[0]

    // Step 3: Extract aggregations and filters from keywords
    const aggregations = this.extractAggregations(query)
    const filters = this.extractFilters(query)

    // Calculate overall confidence
    const avgConfidence = semanticMatches.length > 0
      ? semanticMatches.reduce((sum, m) => sum + m.confidence, 0) / semanticMatches.length
      : 0.5

    return {
      tables: [...new Set(tables)],
      columns: [...new Set(columns)],
      aggregations,
      filters,
      pattern: bestPattern?.pattern,
      confidence: avgConfidence
    }
  }

  /**
   * Extract aggregation keywords from query
   */
  private extractAggregations(query: string): string[] {
    const aggregations: string[] = []
    const lowerQuery = query.toLowerCase()

    const aggregationPatterns = [
      { keywords: ['total', 'sum', 'add up'], agg: 'SUM' },
      { keywords: ['average', 'mean', 'avg'], agg: 'AVG' },
      { keywords: ['count', 'number of', 'how many'], agg: 'COUNT' },
      { keywords: ['maximum', 'max', 'highest', 'largest', 'top'], agg: 'MAX' },
      { keywords: ['minimum', 'min', 'lowest', 'smallest'], agg: 'MIN' }
    ]

    aggregationPatterns.forEach(({ keywords, agg }) => {
      if (keywords.some(kw => lowerQuery.includes(kw))) {
        aggregations.push(agg)
      }
    })

    return [...new Set(aggregations)]
  }

  /**
   * Extract filter conditions from query
   */
  private extractFilters(query: string): Record<string, any> {
    const filters: Record<string, any> = {}
    const lowerQuery = query.toLowerCase()

    // Extract year
    const yearMatch = query.match(/20\d{2}/)
    if (yearMatch) {
      filters.year = parseInt(yearMatch[0])
    } else {
      filters.year = 2024 // Default to current data
    }

    // Extract quarter
    const quarterMatch = lowerQuery.match(/q([1-4])/)
    if (quarterMatch) {
      filters.quarter = `Q${quarterMatch[1]}`
    }

    // Extract limit for "top N" queries
    const topMatch = query.match(/top\s+(\d+)/i)
    if (topMatch) {
      filters.limit = parseInt(topMatch[1])
    } else if (lowerQuery.includes('top')) {
      filters.limit = 10 // Default for "top" queries
    }

    // Extract supplier name (capitalized words)
    const supplierMatch = query.match(/\b([A-Z][A-Z0-9]+(?:\s+[A-Z][A-Z0-9]+)*)\b/)
    if (supplierMatch && !['SELECT', 'FROM', 'WHERE', 'ORDER'].includes(supplierMatch[1])) {
      filters.supplier = supplierMatch[1]
    }

    // Extract commodity/category - look for common commodity names
    const commodityPatterns = [
      'Industrial Gases',
      'IT Hardware',
      'IT Software',
      'Packaging Materials',
      'Professional Services',
      'MRO',
      'Raw Materials',
      'Logistics',
      'Marketing Services',
      'Facilities',
      'Office Supplies',
      'Lab Supplies',
      'Equipment',
      'Travel',
      'Utilities'
    ]
    
    for (const commodity of commodityPatterns) {
      if (lowerQuery.includes(commodity.toLowerCase())) {
        filters.commodity = commodity
        break
      }
    }

    // Default limit for commodity queries if not specified
    if (!filters.limit) {
      filters.limit = 10
    }

    return filters
  }

  /**
   * Generate parameterized SQL query (SAFE - prevents SQL injection)
   */
  async generateParameterizedSQL(pattern: QueryPattern, filters: Record<string, any>): Promise<{
    sql: string
    values: any[]
  }> {
    let sql = pattern.sqlTemplate
    const values: any[] = []
    let paramIndex = 1

    // Handle temporal context if present
    const temporalContext = filters.temporalContext
    
    // Replace all template variables with PostgreSQL placeholders ($1, $2, etc.)
    pattern.requiredParameters.forEach(param => {
      const value = filters[param]
      const placeholder = `{{${param}}}`
      
      // Special handling for year parameter with temporal context
      if (param === 'year' && sql.includes(placeholder)) {
        if (temporalContext && temporalContext.isTemporalQuery) {
          // Use temporal filter for comparison queries
          const { TemporalQueryEnhancer } = require('@/lib/services/temporal-query-enhancer')
          
          // Extract table name from SQL to auto-detect correct year column
          const tableMatch = sql.match(/FROM\s+(\w+)/i)
          const tableName = tableMatch ? tableMatch[1] : ''
          
          const yearFilter = TemporalQueryEnhancer.generateTemporalFilter(temporalContext, undefined, tableName)
          console.log('[Pattern Temporal Filter]', yearFilter, 'for table:', tableName, 'years:', temporalContext.years)
          
          // Replace any year column patterns with the temporal filter
          sql = sql.replace(/(?:year|fiscal_year|fiscal_year_number|baan_year|coupa_fiscal_year_number)\s*=\s*{{year}}/gi, yearFilter)
          sql = sql.replace(/{{year}}/g, '') // Remove any remaining year placeholders
        } else if (value !== undefined) {
          sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`)
          values.push(value)
          paramIndex++
        } else {
          // Default to 2024 if no year specified
          sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`)
          values.push(2024)
          paramIndex++
        }
        return
      }
      
      if (value !== undefined) {
        if (sql.includes(placeholder)) {
          // Check if THIS specific parameter is used with ILIKE/LIKE
          const ilikePattern = new RegExp(`ILIKE\\s+${placeholder.replace(/[{}]/g, '\\$&')}`, 'i')
          const likePattern = new RegExp(`LIKE\\s+${placeholder.replace(/[{}]/g, '\\$&')}`, 'i')
          const usesLike = ilikePattern.test(sql) || likePattern.test(sql)
          
          // Handle different types appropriately
          if (typeof value === 'string' && usesLike) {
            // Only add wildcards if THIS parameter is used with LIKE/ILIKE
            sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`)
            values.push(`%${value}%`)
            paramIndex++
          } else {
            // For equality and other operators, use value as-is
            sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`)
            values.push(value)
            paramIndex++
          }
        }
      } else {
        // Use defaults for missing parameters (use hardcoded fallbacks when safe)
        if (param === 'limit' && sql.includes(placeholder)) {
          sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`)
          values.push(10)
          paramIndex++
        } else if (param === 'month' && sql.includes(placeholder)) {
          // If month is not specified, remove the month filter from WHERE clause
          // This allows queries like "total spend for LEAsheville" without specifying a month
          sql = sql.replace(/\s+AND\s+\w+_month\s*=\s*{{month}}/gi, '')
          sql = sql.replace(/\w+_month\s*=\s*{{month}}\s+AND\s+/gi, '')
          sql = sql.replace(/\w+_month\s*=\s*{{month}}/gi, '')
        } else if (sql.includes(placeholder)) {
          // For any other unhandled parameters, remove them to prevent SQL syntax errors
          console.warn(`[Schema Search] Unhandled parameter '${param}' - removing from SQL template`)
          // Handle ILIKE patterns: remove entire "column ILIKE {{param}}" clause including AND
          sql = sql.replace(new RegExp(`\\s+AND\\s+\\w+\\s+ILIKE\\s+${placeholder.replace(/[{}]/g, '\\$&')}`, 'gi'), '')
          sql = sql.replace(new RegExp(`\\w+\\s+ILIKE\\s+${placeholder.replace(/[{}]/g, '\\$&')}\\s+AND\\s+`, 'gi'), '')
          // Handle = patterns
          sql = sql.replace(new RegExp(`\\s+AND\\s+\\w+\\s*=\\s*${placeholder.replace(/[{}]/g, '\\$&')}`, 'gi'), '')
          sql = sql.replace(new RegExp(`${placeholder.replace(/[{}]/g, '\\$&')}\\s+AND\\s+`, 'gi'), '')
          // Final cleanup of standalone placeholder
          sql = sql.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), '')
        }
      }
    })

    return {
      sql: sql.trim(),
      values
    }
  }

  /**
   * Legacy method for backwards compatibility (DEPRECATED - uses unsafe string substitution)
   * @deprecated Use generateParameterizedSQL instead
   */
  async generateSQL(pattern: QueryPattern, filters: Record<string, any>): Promise<string> {
    const { sql, values } = await this.generateParameterizedSQL(pattern, filters)
    // WARNING: This returns SQL with $1, $2 placeholders - caller must use parameterized execution
    return sql
  }

  /**
   * Get cache statistics for monitoring
   */
  getCacheStats() {
    return {
      schemaSearch: this.schemaSearchCache.getStats(),
      queryIntent: this.queryIntentCache.getStats(),
      embedding: this.embeddingService.getCacheStats()
    }
  }

  /**
   * Clear all caches
   */
  clearCache() {
    this.schemaSearchCache.clear()
    this.queryIntentCache.clear()
    this.embeddingService.clearCache()
  }
}

// Singleton instance
export const schemaSemanticSearch = new SchemaSemanticSearch()
