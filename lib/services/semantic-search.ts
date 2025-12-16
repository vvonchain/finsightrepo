import { Database } from '../database'
import { EmbeddingService } from '../embedding-service'
import { BaanRecord, CoupaRecord, DataSource } from '../types/data-models'
import { ReplitKVCache } from './replit-kv-cache'

const replitKVCache = new ReplitKVCache(3600)

// Legacy safeGet/safeSet adapters for compatibility
const cache = {
  async safeGet<T>(key: string): Promise<T | null> {
    return await replitKVCache.get<T>(key)
  },
  async safeSet<T>(key: string, value: T, ttl: number): Promise<void> {
    await replitKVCache.set(key, value, ttl)
  }
}

export interface SemanticSearchResult<T = any> {
  record: T
  similarity_score: number
  match_type: 'exact' | 'semantic' | 'hybrid'
  confidence: number
}

export interface SearchOptions {
  limit?: number
  threshold?: number
  useHybrid?: boolean
  exactWeight?: number
  semanticWeight?: number
}

export class SemanticSearchService {
  private embeddingService: EmbeddingService
  private cache: typeof cache

  constructor() {
    this.embeddingService = new EmbeddingService({
      provider: 'google',
      dimensions: 768,
      maxRetries: 2
    })
    this.cache = cache
  }

  async searchSuppliers(
    query: string,
    options: SearchOptions = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const {
      limit = 10,
      threshold = 0.5,
      useHybrid = true,
      exactWeight = 0.3,
      semanticWeight = 0.7
    } = options

    const cacheKey = `semantic_search:suppliers:${this.hashQuery(query)}:${limit}`
    const cached = await this.cache.safeGet<SemanticSearchResult<BaanRecord>[]>(cacheKey)
    if (cached) {
      return cached
    }

    if (useHybrid) {
      const results = await this.hybridSearchSuppliers(query, limit, threshold, exactWeight, semanticWeight)
      await this.cache.safeSet(cacheKey, results, 1800)
      return results
    }

    const embedding = await this.generateQueryEmbedding(query)
    const results = await this.vectorSearchSuppliers(embedding, limit, threshold)
    await this.cache.safeSet(cacheKey, results, 1800)
    return results
  }

  async searchCommodities(
    query: string,
    options: SearchOptions = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const {
      limit = 10,
      threshold = 0.5,
      useHybrid = true,
      exactWeight = 0.3,
      semanticWeight = 0.7
    } = options

    const cacheKey = `semantic_search:commodities:${this.hashQuery(query)}:${limit}`
    const cached = await this.cache.safeGet<SemanticSearchResult<BaanRecord>[]>(cacheKey)
    if (cached) {
      return cached
    }

    if (useHybrid) {
      const results = await this.hybridSearchCommodities(query, limit, threshold, exactWeight, semanticWeight)
      await this.cache.safeSet(cacheKey, results, 1800)
      return results
    }

    const embedding = await this.generateQueryEmbedding(query)
    const results = await this.vectorSearchCommodities(embedding, limit, threshold)
    await this.cache.safeSet(cacheKey, results, 1800)
    return results
  }

  async searchAccounts(
    query: string,
    options: SearchOptions = {}
  ): Promise<SemanticSearchResult<CoupaRecord>[]> {
    const {
      limit = 10,
      threshold = 0.5,
      useHybrid = true,
      exactWeight = 0.3,
      semanticWeight = 0.7
    } = options

    const cacheKey = `semantic_search:accounts:${this.hashQuery(query)}:${limit}`
    const cached = await this.cache.safeGet<SemanticSearchResult<CoupaRecord>[]>(cacheKey)
    if (cached) {
      return cached
    }

    if (useHybrid) {
      const results = await this.hybridSearchAccounts(query, limit, threshold, exactWeight, semanticWeight)
      await this.cache.safeSet(cacheKey, results, 1800)
      return results
    }

    const embedding = await this.generateQueryEmbedding(query)
    const results = await this.vectorSearchAccounts(embedding, limit, threshold)
    await this.cache.safeSet(cacheKey, results, 1800)
    return results
  }

  async generateQueryEmbedding(text: string): Promise<number[]> {
    try {
      return await this.embeddingService.generateEmbedding(text)
    } catch (error) {
      console.warn('Embedding generation failed, using TF-IDF fallback:', error)
      return this.simpleTFIDFEmbedding(text)
    }
  }

  private async vectorSearchSuppliers(
    embedding: number[],
    limit: number,
    threshold: number
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const client = await Database.getClient()

    try {
      const embeddingDim = embedding.length
      const embeddingColumn = embeddingDim === 768 ? 'supplier_embedding' : 'supplier_embedding'

      const query = `
        SELECT 
          *,
          1 - (${embeddingColumn} <=> $1::vector) AS similarity_score
        FROM baanspending
        WHERE ${embeddingColumn} IS NOT NULL
          AND 1 - (${embeddingColumn} <=> $1::vector) >= $2
        ORDER BY ${embeddingColumn} <=> $1::vector
        LIMIT $3
      `

      const result = await client.query(query, [
        `[${embedding.join(',').substring(0, 50000)}]`,
        threshold,
        limit
      ])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'semantic' as const,
        confidence: this.calculateConfidence(parseFloat(row.similarity_score))
      }))
    } catch (error) {
      console.error('Vector search for suppliers failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private async vectorSearchCommodities(
    embedding: number[],
    limit: number,
    threshold: number
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const client = await Database.getClient()

    try {
      const embeddingDim = embedding.length
      const embeddingColumn = embeddingDim === 768 ? 'commodity_embedding' : 'commodity_embedding'

      const query = `
        SELECT 
          *,
          1 - (${embeddingColumn} <=> $1::vector) AS similarity_score
        FROM baanspending
        WHERE ${embeddingColumn} IS NOT NULL
          AND 1 - (${embeddingColumn} <=> $1::vector) >= $2
        ORDER BY ${embeddingColumn} <=> $1::vector
        LIMIT $3
      `

      const result = await client.query(query, [
        `[${embedding.join(',').substring(0, 50000)}]`,
        threshold,
        limit
      ])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'semantic' as const,
        confidence: this.calculateConfidence(parseFloat(row.similarity_score))
      }))
    } catch (error) {
      console.error('Vector search for commodities failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private async vectorSearchAccounts(
    embedding: number[],
    limit: number,
    threshold: number
  ): Promise<SemanticSearchResult<CoupaRecord>[]> {
    const client = await Database.getClient()

    try {
      const query = `
        SELECT 
          *,
          1 - (account_embedding_768 <=> $1::vector) AS similarity_score
        FROM coupaspending
        WHERE account_embedding_768 IS NOT NULL
          AND 1 - (account_embedding_768 <=> $1::vector) >= $2
        ORDER BY account_embedding_768 <=> $1::vector
        LIMIT $3
      `

      const result = await client.query(query, [
        `[${embedding.join(',').substring(0, 50000)}]`,
        threshold,
        limit
      ])

      return result.rows.map(row => ({
        record: row as CoupaRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'semantic' as const,
        confidence: this.calculateConfidence(parseFloat(row.similarity_score))
      }))
    } catch (error) {
      console.error('Vector search for accounts failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private async hybridSearchSuppliers(
    query: string,
    limit: number,
    threshold: number,
    exactWeight: number,
    semanticWeight: number
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const exactResults = await this.exactSearchSuppliers(query, limit * 2)
    const embedding = await this.generateQueryEmbedding(query)
    const semanticResults = await this.vectorSearchSuppliers(embedding, limit * 2, threshold * 0.7)

    const combinedResults = this.combineResults(
      exactResults,
      semanticResults,
      exactWeight,
      semanticWeight
    )

    return combinedResults
      .sort((a, b) => b.similarity_score - a.similarity_score)
      .slice(0, limit)
  }

  private async hybridSearchCommodities(
    query: string,
    limit: number,
    threshold: number,
    exactWeight: number,
    semanticWeight: number
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const exactResults = await this.exactSearchCommodities(query, limit * 2)
    const embedding = await this.generateQueryEmbedding(query)
    const semanticResults = await this.vectorSearchCommodities(embedding, limit * 2, threshold * 0.7)

    const combinedResults = this.combineResults(
      exactResults,
      semanticResults,
      exactWeight,
      semanticWeight
    )

    return combinedResults
      .sort((a, b) => b.similarity_score - a.similarity_score)
      .slice(0, limit)
  }

  private async hybridSearchAccounts(
    query: string,
    limit: number,
    threshold: number,
    exactWeight: number,
    semanticWeight: number
  ): Promise<SemanticSearchResult<CoupaRecord>[]> {
    const exactResults = await this.exactSearchAccounts(query, limit * 2)
    const embedding = await this.generateQueryEmbedding(query)
    const semanticResults = await this.vectorSearchAccounts(embedding, limit * 2, threshold * 0.7)

    const combinedResults = this.combineResults(
      exactResults,
      semanticResults,
      exactWeight,
      semanticWeight
    )

    return combinedResults
      .sort((a, b) => b.similarity_score - a.similarity_score)
      .slice(0, limit)
  }

  private async exactSearchSuppliers(query: string, limit: number): Promise<SemanticSearchResult<BaanRecord>[]> {
    const client = await Database.getClient()

    try {
      const searchQuery = `
        SELECT *,
          CASE
            WHEN LOWER(supplier) = LOWER($1) THEN 1.0
            WHEN LOWER(supplier) LIKE LOWER($1 || '%') THEN 0.9
            WHEN LOWER(supplier) LIKE LOWER('%' || $1 || '%') THEN 0.8
            ELSE 0.7
          END AS similarity_score
        FROM baanspending
        WHERE LOWER(supplier) LIKE LOWER('%' || $1 || '%')
        ORDER BY similarity_score DESC
        LIMIT $2
      `

      const result = await client.query(searchQuery, [query, limit])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'exact' as const,
        confidence: parseFloat(row.similarity_score) * 100
      }))
    } catch (error) {
      console.error('Exact search for suppliers failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private async exactSearchCommodities(query: string, limit: number): Promise<SemanticSearchResult<BaanRecord>[]> {
    const client = await Database.getClient()

    try {
      const searchQuery = `
        SELECT *,
          CASE
            WHEN LOWER(commodity) = LOWER($1) THEN 1.0
            WHEN LOWER(commodity) LIKE LOWER($1 || '%') THEN 0.9
            WHEN LOWER(commodity) LIKE LOWER('%' || $1 || '%') THEN 0.8
            ELSE 0.7
          END AS similarity_score
        FROM baanspending
        WHERE LOWER(commodity) LIKE LOWER('%' || $1 || '%')
        ORDER BY similarity_score DESC
        LIMIT $2
      `

      const result = await client.query(searchQuery, [query, limit])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'exact' as const,
        confidence: parseFloat(row.similarity_score) * 100
      }))
    } catch (error) {
      console.error('Exact search for commodities failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private async exactSearchAccounts(query: string, limit: number): Promise<SemanticSearchResult<CoupaRecord>[]> {
    const client = await Database.getClient()

    try {
      const searchQuery = `
        SELECT *,
          CASE
            WHEN LOWER(account) = LOWER($1) THEN 1.0
            WHEN LOWER(account) LIKE LOWER($1 || '%') THEN 0.9
            WHEN LOWER(account) LIKE LOWER('%' || $1 || '%') THEN 0.8
            ELSE 0.7
          END AS similarity_score
        FROM coupaspending
        WHERE LOWER(account) LIKE LOWER('%' || $1 || '%')
        ORDER BY similarity_score DESC
        LIMIT $2
      `

      const result = await client.query(searchQuery, [query, limit])

      return result.rows.map(row => ({
        record: row as CoupaRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'exact' as const,
        confidence: parseFloat(row.similarity_score) * 100
      }))
    } catch (error) {
      console.error('Exact search for accounts failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  async fuzzySearchSuppliers(
    query: string,
    options: { limit?: number; threshold?: number } = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const { limit = 10, threshold = 0.3 } = options
    const client = await Database.getClient()

    try {
      const fuzzyQuery = `
        SELECT *,
          similarity(supplier, $1) AS similarity_score
        FROM baanspending
        WHERE similarity(supplier, $1) > $2
        ORDER BY similarity_score DESC
        LIMIT $3
      `

      const result = await client.query(fuzzyQuery, [query, threshold, limit])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'exact' as const,
        confidence: parseFloat(row.similarity_score) * 100
      }))
    } catch (error) {
      console.error('Fuzzy search for suppliers failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  async fuzzySearchCommodities(
    query: string,
    options: { limit?: number; threshold?: number } = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const { limit = 10, threshold = 0.3 } = options
    const client = await Database.getClient()

    try {
      const fuzzyQuery = `
        SELECT *,
          similarity(commodity, $1) AS similarity_score
        FROM baanspending
        WHERE similarity(commodity, $1) > $2
        ORDER BY similarity_score DESC
        LIMIT $3
      `

      const result = await client.query(fuzzyQuery, [query, threshold, limit])

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: parseFloat(row.similarity_score),
        match_type: 'exact' as const,
        confidence: parseFloat(row.similarity_score) * 100
      }))
    } catch (error) {
      console.error('Fuzzy search for commodities failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  async phraseSearchSuppliers(
    phrase: string,
    options: { limit?: number; caseSensitive?: boolean } = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const { limit = 10, caseSensitive = false } = options
    const client = await Database.getClient()

    try {
      let phraseQuery: string
      let queryParams: any[]

      if (caseSensitive) {
        phraseQuery = `
          SELECT *, 1.0 AS similarity_score
          FROM baanspending
          WHERE supplier = $1
          LIMIT $2
        `
        queryParams = [phrase, limit]
      } else {
        phraseQuery = `
          SELECT *, 1.0 AS similarity_score
          FROM baanspending
          WHERE LOWER(supplier) = LOWER($1)
          LIMIT $2
        `
        queryParams = [phrase, limit]
      }

      const result = await client.query(phraseQuery, queryParams)

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: 1.0,
        match_type: 'exact' as const,
        confidence: 100
      }))
    } catch (error) {
      console.error('Phrase search for suppliers failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  async phraseSearchCommodities(
    phrase: string,
    options: { limit?: number; caseSensitive?: boolean } = {}
  ): Promise<SemanticSearchResult<BaanRecord>[]> {
    const { limit = 10, caseSensitive = false } = options
    const client = await Database.getClient()

    try {
      let phraseQuery: string
      let queryParams: any[]

      if (caseSensitive) {
        phraseQuery = `
          SELECT *, 1.0 AS similarity_score
          FROM baanspending
          WHERE commodity = $1
          LIMIT $2
        `
        queryParams = [phrase, limit]
      } else {
        phraseQuery = `
          SELECT *, 1.0 AS similarity_score
          FROM baanspending
          WHERE LOWER(commodity) = LOWER($1)
          LIMIT $2
        `
        queryParams = [phrase, limit]
      }

      const result = await client.query(phraseQuery, queryParams)

      return result.rows.map(row => ({
        record: row as BaanRecord,
        similarity_score: 1.0,
        match_type: 'exact' as const,
        confidence: 100
      }))
    } catch (error) {
      console.error('Phrase search for commodities failed:', error)
      return []
    } finally {
      client.release()
    }
  }

  private combineResults<T>(
    exactResults: SemanticSearchResult<T>[],
    semanticResults: SemanticSearchResult<T>[],
    exactWeight: number,
    semanticWeight: number
  ): SemanticSearchResult<T>[] {
    const resultMap = new Map<number, SemanticSearchResult<T>>()

    for (const result of exactResults) {
      const id = (result.record as any).id
      resultMap.set(id, {
        ...result,
        similarity_score: result.similarity_score * exactWeight,
        match_type: 'exact'
      })
    }

    for (const result of semanticResults) {
      const id = (result.record as any).id
      if (resultMap.has(id)) {
        const existing = resultMap.get(id)!
        resultMap.set(id, {
          ...existing,
          similarity_score: existing.similarity_score + (result.similarity_score * semanticWeight),
          match_type: 'hybrid',
          confidence: Math.max(existing.confidence, result.confidence)
        })
      } else {
        resultMap.set(id, {
          ...result,
          similarity_score: result.similarity_score * semanticWeight,
          match_type: 'semantic'
        })
      }
    }

    return Array.from(resultMap.values())
  }

  private calculateConfidence(similarityScore: number): number {
    if (similarityScore >= 0.9) return 95
    if (similarityScore >= 0.8) return 85
    if (similarityScore >= 0.7) return 75
    if (similarityScore >= 0.6) return 65
    if (similarityScore >= 0.5) return 55
    return 45
  }

  private simpleTFIDFEmbedding(text: string): number[] {
    const words = text.toLowerCase().split(/\s+/)
    const embedding = new Array(768).fill(0)

    for (let i = 0; i < words.length; i++) {
      const word = words[i]
      for (let j = 0; j < word.length && j < 768; j++) {
        const charCode = word.charCodeAt(j)
        embedding[j] += charCode / (i + 1)
      }
    }

    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0))
    return embedding.map(val => norm > 0 ? val / norm : 0)
  }

  private hashQuery(query: string): string {
    let hash = 0
    for (let i = 0; i < query.length; i++) {
      const char = query.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash
    }
    return hash.toString(36)
  }
}
