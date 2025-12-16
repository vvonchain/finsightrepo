import { createHash } from 'crypto'
import { Database } from '@/lib/database'

export interface CachedResponse {
  content: string
  artifacts: any[]
  followUpQuestions?: string[]
  citations?: any[]
  thinkingTrace?: string
  executionTimeMs?: number
  modelUsed?: string
}

export class SampleQueryCache {
  /**
   * Generate a unique hash for a query + persona combination
   */
  private static generateQueryHash(queryText: string, persona: string): string {
    const normalized = `${queryText.toLowerCase().trim()}|${persona}`
    return createHash('sha256').update(normalized).digest('hex')
  }

  /**
   * Check if a cached response exists and is still valid
   */
  static async getCachedResponse(
    queryText: string,
    persona: string
  ): Promise<CachedResponse | null> {
    try {
      const queryHash = this.generateQueryHash(queryText, persona)
      
      const result = await Database.query(
        `SELECT response_data, id, hit_count 
         FROM query_cache 
         WHERE query_hash = $1 AND expires_at > NOW() 
         LIMIT 1`,
        [queryHash]
      )

      if (result.rows.length === 0) {
        return null
      }

      const cached = result.rows[0]

      // Update hit count
      await Database.query(
        `UPDATE query_cache SET hit_count = $1 WHERE id = $2`,
        [(cached.hit_count || 0) + 1, cached.id]
      )

      console.log(`[SampleQueryCache] Cache HIT for query: "${queryText}" (persona: ${persona})`)

      return cached.response_data as CachedResponse
    } catch (error) {
      console.error('[SampleQueryCache] Error retrieving cached response:', error)
      return null
    }
  }

  /**
   * Store a response in the cache
   */
  static async cacheResponse(
    queryText: string,
    persona: string,
    response: CachedResponse,
    ttlDays: number = 30
  ): Promise<void> {
    try {
      const queryHash = this.generateQueryHash(queryText, persona)
      const expiresAt = new Date()
      expiresAt.setDate(expiresAt.getDate() + ttlDays)

      // Upsert the cache entry
      await Database.query(
        `INSERT INTO query_cache (
          query_hash, query_text, response_data, expires_at, 
          model_used, execution_time_ms, hit_count
        ) VALUES ($1, $2, $3, $4, $5, $6, 1)
        ON CONFLICT (query_hash) DO UPDATE SET
          response_data = $3,
          expires_at = $4,
          model_used = $5,
          execution_time_ms = $6,
          hit_count = 1`,
        [
          queryHash,
          queryText,
          JSON.stringify(response),
          expiresAt,
          response.modelUsed || 'unknown',
          response.executionTimeMs || 0
        ]
      )

      console.log(`[SampleQueryCache] Cached response for query: "${queryText}" (persona: ${persona})`)
    } catch (error) {
      console.error('[SampleQueryCache] Error caching response:', error)
      throw error
    }
  }

  /**
   * Clear all cached sample queries (useful for testing or updates)
   */
  static async clearAllCache(): Promise<void> {
    try {
      await Database.query('DELETE FROM query_cache')
      console.log('[SampleQueryCache] Cleared all cached responses')
    } catch (error) {
      console.error('[SampleQueryCache] Error clearing cache:', error)
      throw error
    }
  }

  /**
   * Get cache statistics
   */
  static async getStats(): Promise<{
    totalCached: number
    totalHits: number
    averageHitCount: number
  }> {
    try {
      const result = await Database.query(
        'SELECT COUNT(*) as total, SUM(hit_count) as total_hits FROM query_cache'
      )
      
      const totalCached = parseInt(result.rows[0].total) || 0
      const totalHits = parseInt(result.rows[0].total_hits) || 0
      const averageHitCount = totalCached > 0 ? totalHits / totalCached : 0

      return {
        totalCached,
        totalHits,
        averageHitCount
      }
    } catch (error) {
      console.error('[SampleQueryCache] Error getting stats:', error)
      return { totalCached: 0, totalHits: 0, averageHitCount: 0 }
    }
  }
}
