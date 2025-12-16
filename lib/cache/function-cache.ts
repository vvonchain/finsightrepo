/**
 * Simple LRU Cache for caching function results
 * Used for embedding generation and semantic search operations
 */

interface CacheEntry<T> {
  value: T
  timestamp: number
  hits: number
}

interface CacheOptions {
  ttl: number // milliseconds
  maxSize?: number
  onHit?: (key: string) => void
  onMiss?: (key: string) => void
  debug?: boolean
}

interface CacheStats {
  hits: number
  misses: number
  size: number
  maxSize: number
  hitRate: number
}

export class FunctionCache<T> {
  private cache = new Map<string, CacheEntry<T>>()
  private stats = {
    hits: 0,
    misses: 0
  }
  private options: Required<CacheOptions>

  constructor(options: CacheOptions) {
    this.options = {
      ttl: options.ttl,
      maxSize: options.maxSize ?? 1000,
      onHit: options.onHit ?? (() => {}),
      onMiss: options.onMiss ?? (() => {}),
      debug: options.debug ?? false
    }
  }

  get(key: string): T | undefined {
    const entry = this.cache.get(key)
    
    if (!entry) {
      this.stats.misses++
      this.options.onMiss(key)
      if (this.options.debug) {
        console.log(`[Cache MISS] ${key}`)
      }
      return undefined
    }

    // Check if expired
    const now = Date.now()
    if (now - entry.timestamp > this.options.ttl) {
      this.cache.delete(key)
      this.stats.misses++
      this.options.onMiss(key)
      if (this.options.debug) {
        console.log(`[Cache EXPIRED] ${key}`)
      }
      return undefined
    }

    // Cache hit
    entry.hits++
    this.stats.hits++
    this.options.onHit(key)
    if (this.options.debug) {
      console.log(`[Cache HIT] ${key} (hits: ${entry.hits})`)
    }
    return entry.value
  }

  set(key: string, value: T): void {
    // Enforce max size with LRU eviction
    if (this.cache.size >= this.options.maxSize && !this.cache.has(key)) {
      // Find oldest entry
      let oldestKey: string | null = null
      let oldestTime = Infinity
      
      for (const [k, entry] of this.cache.entries()) {
        if (entry.timestamp < oldestTime) {
          oldestTime = entry.timestamp
          oldestKey = k
        }
      }
      
      if (oldestKey) {
        this.cache.delete(oldestKey)
        if (this.options.debug) {
          console.log(`[Cache EVICT] ${oldestKey}`)
        }
      }
    }

    this.cache.set(key, {
      value,
      timestamp: Date.now(),
      hits: 0
    })
    
    if (this.options.debug) {
      console.log(`[Cache SET] ${key}`)
    }
  }

  delete(key: string): boolean {
    const deleted = this.cache.delete(key)
    if (deleted && this.options.debug) {
      console.log(`[Cache DELETE] ${key}`)
    }
    return deleted
  }

  clear(): void {
    const previousSize = this.cache.size
    this.cache.clear()
    this.stats = { hits: 0, misses: 0 }
    // Always log cache clears (important for debugging Rerun action)
    console.log(`[FunctionCache] CLEARED cache (removed ${previousSize} entries)`)
  }

  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: this.cache.size,
      maxSize: this.options.maxSize,
      hitRate: total > 0 ? this.stats.hits / total : 0
    }
  }

  has(key: string): boolean {
    const entry = this.cache.get(key)
    if (!entry) return false
    
    // Check if expired
    const now = Date.now()
    if (now - entry.timestamp > this.options.ttl) {
      this.cache.delete(key)
      return false
    }
    
    return true
  }
}

/**
 * Create a cached version of an async function
 */
export function createCachedFunction<TArgs extends any[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  options: CacheOptions & {
    keyGenerator: (...args: TArgs) => string
  }
): (...args: TArgs) => Promise<TResult> {
  const cache = new FunctionCache<TResult>(options)

  return async (...args: TArgs): Promise<TResult> => {
    const key = options.keyGenerator(...args)
    
    // Try to get from cache
    const cached = cache.get(key)
    if (cached !== undefined) {
      return cached
    }

    // Execute function and cache result
    const result = await fn(...args)
    cache.set(key, result)
    return result
  }
}

/**
 * Hash function for generating cache keys from strings
 */
export function hashString(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36)
}
