/**
 * CacheManager - Centralized cache clearing for Rerun action
 * 
 * This service coordinates cache clearing across multiple cache systems:
 * - ReplitKVCache (browseCache) - stores query results
 * - FunctionCache instances - stores SQL query results and static lookups
 * 
 * When the user clicks "Rerun", we need to clear ALL caches to fetch fresh
 * data from the database. "Regenerate" keeps cached data but generates new text.
 */

import { ReplitKVCache } from '@/lib/services/replit-kv-cache'
import { FunctionCache } from '@/lib/cache/function-cache'

class CacheManagerService {
  private browseCache: ReplitKVCache
  private functionCaches: Map<string, FunctionCache<any>> = new Map()

  constructor() {
    this.browseCache = new ReplitKVCache(604800) // 7 days TTL for browse queries
  }

  /**
   * Register a FunctionCache instance for coordinated cache clearing
   */
  registerFunctionCache(name: string, cache: FunctionCache<any>): void {
    this.functionCaches.set(name, cache)
    console.log(`[CacheManager] Registered FunctionCache: ${name}`)
  }

  /**
   * Get the browseCache instance for normal cache operations
   */
  getBrowseCache(): ReplitKVCache {
    return this.browseCache
  }

  /**
   * Clear all caches for a given cache key (used by Rerun action)
   * This ensures fresh data is fetched from the database
   */
  async clearAllCaches(cacheKey: string): Promise<void> {
    console.log('[CacheManager] Clearing ALL caches for Rerun action...')
    
    // Clear browseCache (Replit KV Store)
    try {
      await this.browseCache.delete(cacheKey)
      console.log(`[CacheManager] ✓ Cleared browseCache for key: ${cacheKey}`)
    } catch (error) {
      console.error('[CacheManager] ✗ Failed to clear browseCache:', error)
    }

    // Clear all registered FunctionCache instances
    for (const [name, cache] of this.functionCaches.entries()) {
      try {
        cache.clear()
        console.log(`[CacheManager] ✓ Cleared FunctionCache: ${name}`)
      } catch (error) {
        console.error(`[CacheManager] ✗ Failed to clear FunctionCache ${name}:`, error)
      }
    }

    console.log('[CacheManager] Cache clearing complete. Fresh data will be fetched on next query.')
  }

  /**
   * Get cache statistics for monitoring
   */
  async getCacheStats(): Promise<{
    browseCache: { totalKeys: number; isConnected: boolean }
    functionCaches: Record<string, { size: number; hitRate: number; hits: number; misses: number }>
  }> {
    const browseCacheStats = await this.browseCache.getStats()
    
    const functionCacheStats: Record<string, any> = {}
    for (const [name, cache] of this.functionCaches.entries()) {
      functionCacheStats[name] = cache.getStats()
    }

    return {
      browseCache: browseCacheStats,
      functionCaches: functionCacheStats
    }
  }
}

// Export singleton instance
export const CacheManager = new CacheManagerService()
