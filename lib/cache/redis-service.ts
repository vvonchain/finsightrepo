// Enhanced Cache Service for Smart Head Platform
// Now uses Replit KV Store instead of Redis
import { ReplitKVCache } from '../services/replit-kv-cache'

export interface CacheConfig {
  redis: {
    host: string
    port: number
    password?: string
    db: number
    ttl: {
      queries: number      // 1 hour for SQL results
      conversations: number // 24 hours for chat context  
      greetings: number    // 7 days for greeting responses
      reports: number      // 4 hours for generated reports
      embeddings: number   // 30 days for vector embeddings
      charts: number       // 2 hours for chart configs
    }
  }
}

// Cache Key Patterns
export const CACHE_PATTERNS = {
  SQL_QUERY: 'sql:hash:',
  CONVERSATION: 'conv:',
  USER_MEMORY: 'memory:',
  GREETING: 'greeting:',
  REPORT: 'report:',
  EMBEDDING: 'embed:',
  CHART_CONFIG: 'chart:',
  BULK_INSIGHTS: 'insights:bulk:',
  THINKING_CACHE: 'thinking:',
  ROUTE_CACHE: 'route:'
} as const

export interface CachedQuery {
  sqlHash: string
  results: any[]
  metadata: {
    dataSource: string
    executionTime: number
    recordCount: number
    timestamp: string
  }
}

export interface ConversationCache {
  userId: string
  conversationId: string
  context: any
  messages: any[]
  metadata: {
    lastUpdated: string
    messageCount: number
    expertiseLevel: string
  }
}

export interface GreetingCache {
  userId: string
  greetingType: string
  response: string
  personalized: boolean
  metadata: {
    createdAt: string
    usageCount: number
  }
}

export class SmartHeadCacheService {
  private kvCache: ReplitKVCache
  private config: CacheConfig['redis']
  private static instance: SmartHeadCacheService

  private constructor() {
    this.kvCache = new ReplitKVCache(3600) // 1 hour default TTL
    this.config = {
      host: 'replit-kv',
      port: 0,
      db: 0,
      ttl: {
        queries: 3600,      // 1 hour
        conversations: 86400, // 24 hours
        greetings: 604800,  // 7 days
        reports: 14400,     // 4 hours
        embeddings: 2592000, // 30 days
        charts: 7200        // 2 hours
      }
    }
  }

  static getInstance(): SmartHeadCacheService {
    if (!SmartHeadCacheService.instance) {
      SmartHeadCacheService.instance = new SmartHeadCacheService()
    }
    return SmartHeadCacheService.instance
  }

  private generateKey(pattern: string, ...parts: string[]): string {
    return pattern + parts.join(':')
  }

  async safeSet(key: string, value: any, ttl?: number): Promise<boolean> {
    try {
      const effectiveTTL = ttl || 3600
      await this.kvCache.set(key, value, effectiveTTL)
      return true
    } catch (error) {
      console.error('Cache set error:', error)
      return false
    }
  }

  async safeGet<T>(key: string): Promise<T | null> {
    try {
      return await this.kvCache.get<T>(key)
    } catch (error) {
      console.error('Cache get error:', error)
      return null
    }
  }

  async safeDelete(key: string): Promise<boolean> {
    try {
      return await this.kvCache.delete(key)
    } catch (error) {
      console.error('Cache delete error:', error)
      return false
    }
  }

  async cacheQuery(sqlHash: string, results: any[], dataSource: string, executionTime: number): Promise<void> {
    const key = this.generateKey(CACHE_PATTERNS.SQL_QUERY, sqlHash)
    const cached: CachedQuery = {
      sqlHash,
      results,
      metadata: {
        dataSource,
        executionTime,
        recordCount: results.length,
        timestamp: new Date().toISOString()
      }
    }
    await this.safeSet(key, cached, this.config.ttl.queries)
  }

  async getCachedQuery(sqlHash: string): Promise<CachedQuery | null> {
    const key = this.generateKey(CACHE_PATTERNS.SQL_QUERY, sqlHash)
    return await this.safeGet<CachedQuery>(key)
  }

  async cacheConversation(userId: string, conversationId: string, context: any, messages: any[]): Promise<void> {
    const key = this.generateKey(CACHE_PATTERNS.CONVERSATION, userId, conversationId)
    const cached: ConversationCache = {
      userId,
      conversationId,
      context,
      messages,
      metadata: {
        lastUpdated: new Date().toISOString(),
        messageCount: messages.length,
        expertiseLevel: context.expertiseLevel || 'intermediate'
      }
    }
    await this.safeSet(key, cached, this.config.ttl.conversations)
  }

  async getCachedConversation(userId: string, conversationId: string): Promise<ConversationCache | null> {
    const key = this.generateKey(CACHE_PATTERNS.CONVERSATION, userId, conversationId)
    return await this.safeGet<ConversationCache>(key)
  }

  async cacheGreeting(userId: string, greetingType: string, response: string, personalized: boolean = false): Promise<void> {
    const key = this.generateKey(CACHE_PATTERNS.GREETING, userId, greetingType)
    const cached: GreetingCache = {
      userId,
      greetingType,
      response,
      personalized,
      metadata: {
        createdAt: new Date().toISOString(),
        usageCount: 1
      }
    }
    await this.safeSet(key, cached, this.config.ttl.greetings)
  }

  async getCachedGreeting(userId: string, greetingType: string): Promise<GreetingCache | null> {
    const key = this.generateKey(CACHE_PATTERNS.GREETING, userId, greetingType)
    return await this.safeGet<GreetingCache>(key)
  }

  async cacheThinking(cacheKey: string, thinkingResult: any): Promise<void> {
    const key = this.generateKey(CACHE_PATTERNS.THINKING_CACHE, cacheKey)
    await this.safeSet(key, thinkingResult, this.config.ttl.queries)
  }

  async getCachedThinking(cacheKey: string): Promise<any | null> {
    const key = this.generateKey(CACHE_PATTERNS.THINKING_CACHE, cacheKey)
    return await this.safeGet(key)
  }

  async clearPattern(pattern: string): Promise<number> {
    try {
      return await this.kvCache.clear(pattern)
    } catch (error) {
      console.error('Cache clear pattern error:', error)
      return 0
    }
  }

  async clearAll(): Promise<void> {
    try {
      await this.kvCache.clear()
    } catch (error) {
      console.error('Cache clear all error:', error)
    }
  }

  async getStats(): Promise<{ totalKeys: number; isConnected: boolean }> {
    return await this.kvCache.getStats()
  }
}
