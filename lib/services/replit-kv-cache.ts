/**
 * Replit Key-Value Store Cache Adapter
 * 
 * Provides caching using Replit's built-in Key-Value Store
 * as a drop-in replacement for Redis.
 * 
 * Features:
 * - Zero configuration (uses REPLIT_DB_URL)
 * - Supports TTL-based expiration
 * - Same interface as Redis cache
 * - Automatic cleanup of expired keys
 * 
 * Limits:
 * - 50 MiB per store
 * - 5,000 keys max
 * - 1,000 bytes per key
 * - 5 MiB per value
 */

import Database from '@replit/database'

interface CacheEntry<T> {
  value: T
  expiresAt: number | null
}

export class ReplitKVCache {
  private db: Database
  private defaultTTL: number
  private cleanupInterval: NodeJS.Timeout | null = null

  constructor(defaultTTL: number = 3600) {
    this.db = new Database()
    this.defaultTTL = defaultTTL
    this.startCleanupTask()
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const rawEntry = await this.db.get(key)
      
      if (!rawEntry) {
        return null
      }

      const entry = rawEntry as unknown as CacheEntry<T>

      if (entry.expiresAt && Date.now() > entry.expiresAt) {
        await this.db.delete(key)
        return null
      }

      return entry.value
    } catch (error) {
      console.error('Replit KV get error:', error)
      return null
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<boolean> {
    try {
      const expirySeconds = ttl ?? this.defaultTTL
      const expiresAt = expirySeconds > 0 ? Date.now() + (expirySeconds * 1000) : null

      const entry: CacheEntry<T> = {
        value,
        expiresAt
      }

      await this.db.set(key, entry)
      return true
    } catch (error) {
      console.error('Replit KV set error:', error)
      return false
    }
  }

  async delete(key: string): Promise<boolean> {
    try {
      await this.db.delete(key)
      return true
    } catch (error) {
      console.error('Replit KV delete error:', error)
      return false
    }
  }

  async clear(prefix?: string): Promise<number> {
    try {
      const rawKeys = prefix ? await this.db.list(prefix) : await this.db.list()
      const keysToDelete = rawKeys as unknown as string[]

      let deletedCount = 0
      for (const key of keysToDelete) {
        const success = await this.delete(key)
        if (success) deletedCount++
      }

      return deletedCount
    } catch (error) {
      console.error('Replit KV clear error:', error)
      return 0
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const value = await this.db.get(key)
      return value !== null && value !== undefined
    } catch (error) {
      console.error('Replit KV exists error:', error)
      return false
    }
  }

  async keys(pattern?: string): Promise<string[]> {
    try {
      const rawKeys = pattern ? await this.db.list(pattern) : await this.db.list()
      return rawKeys as unknown as string[]
    } catch (error) {
      console.error('Replit KV keys error:', error)
      return []
    }
  }

  async size(): Promise<number> {
    try {
      const rawKeys = await this.db.list()
      const allKeys = rawKeys as unknown as string[]
      return allKeys.length
    } catch (error) {
      console.error('Replit KV size error:', error)
      return 0
    }
  }

  async ping(): Promise<boolean> {
    try {
      const testKey = '__replit_kv_ping__'
      await this.db.set(testKey, 'pong')
      const rawValue = await this.db.get(testKey)
      const value = rawValue as unknown as string
      await this.db.delete(testKey)
      return value === 'pong'
    } catch (error) {
      console.error('Replit KV ping error:', error)
      return false
    }
  }

  private startCleanupTask(): void {
    const CLEANUP_INTERVAL = 5 * 60 * 1000

    this.cleanupInterval = setInterval(async () => {
      await this.cleanupExpiredKeys()
    }, CLEANUP_INTERVAL)

    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref()
    }
  }

  private async cleanupExpiredKeys(): Promise<void> {
    try {
      const rawKeys = await this.db.list()
      
      if (!rawKeys || typeof rawKeys !== 'object') {
        return
      }

      const allKeys = Array.isArray(rawKeys) ? rawKeys : Object.keys(rawKeys)
      let cleanedCount = 0

      for (const key of allKeys) {
        try {
          const rawEntry = await this.db.get(key)
          const entry = rawEntry as unknown as CacheEntry<any> | null
          
          if (entry && entry.expiresAt && Date.now() > entry.expiresAt) {
            await this.db.delete(key)
            cleanedCount++
          }
        } catch (err) {
          continue
        }
      }

      if (cleanedCount > 0) {
        console.log(`[ReplitKV] Cleaned up ${cleanedCount} expired keys`)
      }
    } catch (error) {
      console.error('Replit KV cleanup error:', error)
    }
  }

  async getStats(): Promise<{
    totalKeys: number
    isConnected: boolean
  }> {
    const isConnected = await this.ping()
    const totalKeys = await this.size()

    return {
      totalKeys,
      isConnected
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
      this.cleanupInterval = null
    }
  }
}

export const replitKVCache = new ReplitKVCache(3600)
