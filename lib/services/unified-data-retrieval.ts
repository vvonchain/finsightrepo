import { Database } from '../database'
import { SemanticSearchService } from './semantic-search'
import { createHash } from 'crypto'
import { ReplitKVCache } from './replit-kv-cache'

export enum DataSource {
  BAAN = 'BAAN',
  COUPA = 'COUPA',
  COMBINED = 'COMBINED'
}

export enum QueryIntent {
  SPEND_ANALYSIS = 'SPEND_ANALYSIS',
  SUPPLIER_LOOKUP = 'SUPPLIER_LOOKUP',
  TREND_ANALYSIS = 'TREND_ANALYSIS',
  COMPLIANCE_CHECK = 'COMPLIANCE_CHECK',
  GENERAL = 'GENERAL'
}

export enum RetrievalStrategy {
  EXACT_MATCH = 'EXACT_MATCH',
  SEMANTIC_SEARCH = 'SEMANTIC_SEARCH',
  HYBRID = 'HYBRID',
  AGGREGATION = 'AGGREGATION'
}

export interface ExtractedEntities {
  suppliers: string[]
  commodities: string[]
  accounts: string[]
  costCenters: string[]
  fiscalYears: number[]
  dateRange?: {
    start: Date
    end: Date
  }
}

export interface RetrievalRequest {
  query: string
  intent: QueryIntent
  entities: ExtractedEntities
  strategy: RetrievalStrategy
  dataSource: DataSource
  maxRecords?: number
  useCache?: boolean
}

export interface Citation {
  source: DataSource
  recordId: number | string
  field: string
  value: any
  relevanceScore: number
}

export interface RetrievalMetadata {
  totalMatches: number
  dataSource: DataSource
  queryHash: string
  executionTime: number
  cached: boolean
  strategy: RetrievalStrategy
}

export interface RetrievalResponse {
  records: any[]
  confidence: number
  strategy: RetrievalStrategy
  citations: Citation[]
  executionTime: number
  cached: boolean
  metadata: RetrievalMetadata
}

export interface PerformanceMetrics {
  queryTime: number
  cacheHit: boolean
  recordCount: number
  strategy: RetrievalStrategy
  timestamp: Date
}

export class UnifiedDataRetrievalService {
  private semanticSearch: SemanticSearchService
  private cache: ReplitKVCache
  private performanceMetrics: PerformanceMetrics[] = []

  constructor() {
    this.semanticSearch = new SemanticSearchService()
    this.cache = new ReplitKVCache(3600)
  }

  /**
   * Main retrieval method - single entry point for all data access
   */
  async retrieve(request: RetrievalRequest): Promise<RetrievalResponse> {
    const startTime = Date.now()
    
    // Check cache first (skip if DISABLE_QUERY_CACHE is set)
    const isCacheDisabled = process.env.DISABLE_QUERY_CACHE === 'true'
    if (!isCacheDisabled && request.useCache !== false) {
      const cached = await this.getCached(request)
      if (cached) {
        const executionTime = Date.now() - startTime
        this.recordMetrics({
          queryTime: executionTime,
          cacheHit: true,
          recordCount: cached.records.length,
          strategy: request.strategy,
          timestamp: new Date()
        })
        return cached
      }
    }

    // Execute retrieval strategy
    let records: any[] = []
    
    try {
      switch (request.strategy) {
        case RetrievalStrategy.EXACT_MATCH:
          records = await this.exactMatch(request)
          break
        case RetrievalStrategy.SEMANTIC_SEARCH:
          records = await this.semanticSearchStrategy(request)
          break
        case RetrievalStrategy.HYBRID:
          records = await this.hybridSearch(request)
          break
        case RetrievalStrategy.AGGREGATION:
          records = await this.aggregateData(request)
          break
        default:
          throw new Error(`Unknown retrieval strategy: ${request.strategy}`)
      }
    } catch (error) {
      console.error(`Retrieval failed for strategy ${request.strategy}:`, error)
      records = []
    }

    // Apply record limit
    const maxRecords = request.maxRecords || 50
    records = records.slice(0, maxRecords)

    // Calculate confidence score
    const confidence = this.calculateConfidence(records, request)

    // Generate citations
    const citations = this.generateCitations(records, request.dataSource)

    const executionTime = Date.now() - startTime

    const response: RetrievalResponse = {
      records,
      confidence,
      strategy: request.strategy,
      citations,
      executionTime,
      cached: false,
      metadata: {
        totalMatches: records.length,
        dataSource: request.dataSource,
        queryHash: this.generateCacheKey(request),
        executionTime,
        cached: false,
        strategy: request.strategy
      }
    }

    // Cache the response
    if (request.useCache !== false) {
      await this.setCached(request, response)
    }

    // Record performance metrics
    this.recordMetrics({
      queryTime: executionTime,
      cacheHit: false,
      recordCount: records.length,
      strategy: request.strategy,
      timestamp: new Date()
    })

    return response
  }

  /**
   * Exact match retrieval using SQL WHERE clauses
   */
  private async exactMatch(request: RetrievalRequest): Promise<any[]> {
    const client = await Database.getClient()
    
    try {
      const tableName = request.dataSource === DataSource.BAAN ? 'baanspending' : 'coupaspending'
      const conditions: string[] = []
      const params: any[] = []
      let paramIndex = 1

      // Build WHERE clause based on entities
      if (request.dataSource === DataSource.BAAN) {
        if (request.entities.suppliers.length > 0) {
          conditions.push(`supplier = ANY($${paramIndex})`)
          params.push(request.entities.suppliers)
          paramIndex++
        }
        if (request.entities.commodities.length > 0) {
          conditions.push(`commodity = ANY($${paramIndex})`)
          params.push(request.entities.commodities)
          paramIndex++
        }
        if (request.entities.fiscalYears.length > 0) {
          conditions.push(`year = ANY($${paramIndex})`)
          params.push(request.entities.fiscalYears)
          paramIndex++
        }
      } else if (request.dataSource === DataSource.COUPA) {
        if (request.entities.accounts.length > 0) {
          conditions.push(`account = ANY($${paramIndex})`)
          params.push(request.entities.accounts)
          paramIndex++
        }
        if (request.entities.costCenters.length > 0) {
          conditions.push(`cost_center = ANY($${paramIndex})`)
          params.push(request.entities.costCenters)
          paramIndex++
        }
        if (request.entities.fiscalYears.length > 0) {
          conditions.push(`fiscal_year_number = ANY($${paramIndex})`)
          params.push(request.entities.fiscalYears)
          paramIndex++
        }
      }

      // Date range filter
      if (request.entities.dateRange) {
        const dateField = request.dataSource === DataSource.BAAN ? 'invoice_created_date' : 'fiscal_day'
        conditions.push(`${dateField} BETWEEN $${paramIndex} AND $${paramIndex + 1}`)
        params.push(request.entities.dateRange.start, request.entities.dateRange.end)
        paramIndex += 2
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      const query = `
        SELECT * FROM ${tableName}
        ${whereClause}
        ORDER BY ${request.dataSource === DataSource.BAAN ? 'reporting_total' : 'amount'} DESC
        LIMIT ${request.maxRecords || 50}
      `

      const result = await client.query(query, params)
      return result.rows
    } finally {
      client.release()
    }
  }

  /**
   * Semantic search using pgvector embeddings
   */
  private async semanticSearchStrategy(request: RetrievalRequest): Promise<any[]> {
    const results: any[] = []
    const maxRecords = request.maxRecords || 50

    if (request.dataSource === DataSource.BAAN || request.dataSource === DataSource.COMBINED) {
      // Search suppliers
      for (const supplier of request.entities.suppliers) {
        const searchResults = await this.semanticSearch.searchSuppliers(supplier, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.6,
          useHybrid: false
        })
        results.push(...searchResults.map((r: any) => r.record))
      }

      // Search commodities
      for (const commodity of request.entities.commodities) {
        const searchResults = await this.semanticSearch.searchCommodities(commodity, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.6,
          useHybrid: false
        })
        results.push(...searchResults.map((r: any) => r.record))
      }
    }

    if (request.dataSource === DataSource.COUPA || request.dataSource === DataSource.COMBINED) {
      // Search accounts
      for (const account of request.entities.accounts) {
        const searchResults = await this.semanticSearch.searchAccounts(account, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.6,
          useHybrid: false
        })
        results.push(...searchResults.map((r: any) => r.record))
      }

      // Cost center search using account search as fallback
      // Note: Cost center specific embedding search not yet implemented
      for (const costCenter of request.entities.costCenters) {
        const searchResults = await this.semanticSearch.searchAccounts(costCenter, {
          limit: Math.floor(maxRecords / 4),
          threshold: 0.5,
          useHybrid: false
        })
        results.push(...searchResults.map((r: any) => r.record))
      }
    }

    return this.deduplicateResults(results)
  }

  /**
   * Hybrid search combining exact match and semantic search
   */
  private async hybridSearch(request: RetrievalRequest): Promise<any[]> {
    const results: any[] = []
    const maxRecords = request.maxRecords || 50

    if (request.dataSource === DataSource.BAAN || request.dataSource === DataSource.COMBINED) {
      // Hybrid supplier search
      for (const supplier of request.entities.suppliers) {
        const searchResults = await this.semanticSearch.searchSuppliers(supplier, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.5,
          useHybrid: true,
          exactWeight: 0.3,
          semanticWeight: 0.7
        })
        results.push(...searchResults.map((r: any) => r.record))
      }

      // Hybrid commodity search
      for (const commodity of request.entities.commodities) {
        const searchResults = await this.semanticSearch.searchCommodities(commodity, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.5,
          useHybrid: true,
          exactWeight: 0.3,
          semanticWeight: 0.7
        })
        results.push(...searchResults.map((r: any) => r.record))
      }
    }

    if (request.dataSource === DataSource.COUPA || request.dataSource === DataSource.COMBINED) {
      // Hybrid account search
      for (const account of request.entities.accounts) {
        const searchResults = await this.semanticSearch.searchAccounts(account, {
          limit: Math.floor(maxRecords / 2),
          threshold: 0.5,
          useHybrid: true,
          exactWeight: 0.3,
          semanticWeight: 0.7
        })
        results.push(...searchResults.map((r: any) => r.record))
      }

      // Cost center hybrid search using account search as fallback
      for (const costCenter of request.entities.costCenters) {
        const searchResults = await this.semanticSearch.searchAccounts(costCenter, {
          limit: Math.floor(maxRecords / 4),
          threshold: 0.5,
          useHybrid: true,
          exactWeight: 0.3,
          semanticWeight: 0.7
        })
        results.push(...searchResults.map((r: any) => r.record))
      }
    }

    return this.deduplicateResults(results)
  }

  /**
   * Aggregation retrieval for summary statistics
   */
  private async aggregateData(request: RetrievalRequest): Promise<any[]> {
    const client = await Database.getClient()

    try {
      if (request.dataSource === DataSource.BAAN) {
        const query = `
          SELECT 
            supplier,
            COUNT(*) as transaction_count,
            SUM(reporting_total) as total_spend,
            AVG(reporting_total) as avg_spend,
            MIN(invoice_created_date) as first_transaction,
            MAX(invoice_created_date) as last_transaction
          FROM baanspending
          GROUP BY supplier
          ORDER BY total_spend DESC
          LIMIT ${request.maxRecords || 50}
        `
        const result = await client.query(query)
        return result.rows
      }

      if (request.dataSource === DataSource.COUPA) {
        const query = `
          SELECT 
            account,
            cost_center,
            COUNT(*) as transaction_count,
            SUM(amount) as total_amount,
            AVG(amount) as avg_amount
          FROM coupaspending
          GROUP BY account, cost_center
          ORDER BY total_amount DESC
          LIMIT ${request.maxRecords || 50}
        `
        const result = await client.query(query)
        return result.rows
      }

      if (request.dataSource === DataSource.COMBINED) {
        const query = `
          SELECT 
            COALESCE(baan_supplier, 'Unknown') as supplier,
            coupa_hfm_entity as hfm_entity,
            coupa_hfm_cost_group as hfm_cost_group,
            coupa_cost_center as cost_center,
            COUNT(*) as transaction_count,
            SUM(COALESCE(coupa_amount, baan_reporting_total, 0)) as total_spend,
            AVG(COALESCE(coupa_amount, baan_reporting_total, 0)) as avg_spend,
            MIN(COALESCE(baan_invoice_created_date, coupa_fiscal_day)) as first_transaction,
            MAX(COALESCE(baan_invoice_created_date, coupa_fiscal_day)) as last_transaction
          FROM procurement_to_pay
          GROUP BY supplier, hfm_entity, hfm_cost_group, cost_center
          ORDER BY total_spend DESC
          LIMIT ${request.maxRecords || 50}
        `
        const result = await client.query(query)
        return result.rows
      }

      return []
    } finally {
      client.release()
    }
  }

  /**
   * Calculate confidence score based on retrieval strategy and results
   */
  private calculateConfidence(records: any[], request: RetrievalRequest): number {
    if (records.length === 0) return 0

    switch (request.strategy) {
      case RetrievalStrategy.EXACT_MATCH:
        // Exact matches have high confidence
        return 0.95

      case RetrievalStrategy.SEMANTIC_SEARCH:
        // Semantic search confidence varies by similarity scores
        // Average similarity would be in the records if available
        return 0.75

      case RetrievalStrategy.HYBRID:
        // Hybrid has good confidence
        return 0.85

      case RetrievalStrategy.AGGREGATION:
        // Aggregations have reliable confidence
        return 0.90

      default:
        return 0.70
    }
  }

  /**
   * Generate citations from retrieved records
   */
  private generateCitations(records: any[], dataSource: DataSource): Citation[] {
    const citations: Citation[] = []
    const maxCitations = 10

    for (let i = 0; i < Math.min(records.length, maxCitations); i++) {
      const record = records[i]
      
      if (dataSource === DataSource.BAAN) {
        citations.push({
          source: DataSource.BAAN,
          recordId: record.id,
          field: 'supplier',
          value: record.supplier,
          relevanceScore: 1 - (i / records.length) // Higher for earlier records
        })
      } else if (dataSource === DataSource.COUPA) {
        citations.push({
          source: DataSource.COUPA,
          recordId: record.id,
          field: 'account',
          value: record.account,
          relevanceScore: 1 - (i / records.length)
        })
      }
    }

    return citations
  }

  /**
   * Generate cache key from request
   */
  private generateCacheKey(request: RetrievalRequest): string {
    const key = JSON.stringify({
      intent: request.intent,
      strategy: request.strategy,
      dataSource: request.dataSource,
      entities: request.entities,
      maxRecords: request.maxRecords
    })
    return createHash('sha256').update(key).digest('hex')
  }

  /**
   * Get cached response
   */
  private async getCached(request: RetrievalRequest): Promise<RetrievalResponse | null> {
    try {
      const key = `retrieval:${this.generateCacheKey(request)}`
      const cached = await this.cache.get<RetrievalResponse>(key)
      
      if (cached && cached.metadata) {
        cached.cached = true
        cached.metadata.cached = true
        return cached
      }
    } catch (error) {
      console.error('Cache retrieval error:', error)
    }

    return null
  }

  /**
   * Set cached response with TTL
   */
  private async setCached(request: RetrievalRequest, response: RetrievalResponse): Promise<void> {
    try {
      const key = `retrieval:${this.generateCacheKey(request)}`
      
      // Set TTL based on strategy
      let ttl = 300 // 5 minutes default
      
      switch (request.strategy) {
        case RetrievalStrategy.EXACT_MATCH:
          ttl = 3600 // 1 hour for exact matches
          break
        case RetrievalStrategy.AGGREGATION:
          ttl = 300 // 5 minutes for aggregations
          break
        case RetrievalStrategy.SEMANTIC_SEARCH:
        case RetrievalStrategy.HYBRID:
          ttl = 1800 // 30 minutes for fuzzy searches
          break
      }

      await this.cache.set(key, response, ttl)
    } catch (error) {
      console.error('Cache storage error:', error)
    }
  }

  /**
   * Deduplicate results by record ID
   */
  private deduplicateResults(records: any[]): any[] {
    const seen = new Set<number | string>()
    return records.filter(record => {
      if (seen.has(record.id)) return false
      seen.add(record.id)
      return true
    })
  }

  /**
   * Record performance metrics
   */
  private recordMetrics(metrics: PerformanceMetrics): void {
    this.performanceMetrics.push(metrics)
    
    // Keep only last 1000 metrics
    if (this.performanceMetrics.length > 1000) {
      this.performanceMetrics.shift()
    }
  }

  /**
   * Get performance statistics
   */
  getPerformanceStats(): {
    avgQueryTime: number
    cacheHitRate: number
    totalQueries: number
    p95QueryTime: number
  } {
    if (this.performanceMetrics.length === 0) {
      return {
        avgQueryTime: 0,
        cacheHitRate: 0,
        totalQueries: 0,
        p95QueryTime: 0
      }
    }

    const queryTimes = this.performanceMetrics.map(m => m.queryTime).sort((a, b) => a - b)
    const cacheHits = this.performanceMetrics.filter(m => m.cacheHit).length

    return {
      avgQueryTime: queryTimes.reduce((a, b) => a + b, 0) / queryTimes.length,
      cacheHitRate: cacheHits / this.performanceMetrics.length,
      totalQueries: this.performanceMetrics.length,
      p95QueryTime: queryTimes[Math.floor(queryTimes.length * 0.95)] || 0
    }
  }
}
