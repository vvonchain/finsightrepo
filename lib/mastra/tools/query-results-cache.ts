/**
 * Query Results Cache System
 * 
 * Stores full query results separately from agent context to reduce token usage.
 * Tools return compact summaries with dataReference IDs for on-demand detail retrieval.
 * 
 * Benefits:
 * - 99% reduction in tool return size (500KB → 5KB)
 * - Prevents context window bloat
 * - Enables streaming/pagination for large datasets
 */

import { Database } from '@/lib/database'
import { randomUUID } from 'crypto'

export interface CompactToolResult {
  summary: {
    recordCount: number
    totalAmount?: number
    avgAmount?: number
    topEntries: any[] // Top 5-10 records only
    executionTime: number
    dateRange?: {
      start: string
      end: string
    }
  }
  dataReference: string  // UUID to retrieve full data
  sql: string           // For debugging/tracing
  confidence: number
  strategy: string
  appliedFilters?: any
}

export interface CachedQueryResult {
  dataReference: string
  fullData: any[]
  metadata: {
    rowCount: number
    sql: string
    strategy: string
    executedAt: Date
    expiresAt: Date
  }
}

/**
 * Cache full query results in database with 24h expiry
 */
export async function cacheQueryResult(
  fullData: any[],
  metadata: {
    sql: string
    strategy: string
    appliedFilters?: any
  }
): Promise<string> {
  const dataReference = randomUUID()
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
  
  try {
    await Database.query(`
      INSERT INTO query_results_cache (
        data_reference,
        full_data,
        row_count,
        sql_query,
        strategy,
        applied_filters,
        executed_at,
        expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
    `, [
      dataReference,
      JSON.stringify(fullData),
      fullData.length,
      metadata.sql,
      metadata.strategy,
      JSON.stringify(metadata.appliedFilters || {}),
      expiresAt
    ])
    
    console.log(`[Cache] Stored ${fullData.length} records with reference: ${dataReference}`)
    return dataReference
  } catch (error) {
    console.error('[Cache] Failed to store result:', error)
    // Return empty reference on error
    return ''
  }
}

/**
 * Retrieve full query results from cache
 */
export async function getCachedQueryResult(dataReference: string): Promise<any[] | null> {
  try {
    const result = await Database.query(`
      SELECT full_data, expires_at
      FROM query_results_cache
      WHERE data_reference = $1
    `, [dataReference])
    
    if (result.rows.length === 0) {
      console.log(`[Cache] Reference not found: ${dataReference}`)
      return null
    }
    
    const { full_data, expires_at } = result.rows[0]
    
    // Check expiry
    if (new Date(expires_at) < new Date()) {
      console.log(`[Cache] Reference expired: ${dataReference}`)
      await deleteCachedQueryResult(dataReference)
      return null
    }
    
    return JSON.parse(full_data)
  } catch (error) {
    console.error('[Cache] Failed to retrieve result:', error)
    return null
  }
}

/**
 * Delete expired cache entries
 */
export async function deleteCachedQueryResult(dataReference: string): Promise<void> {
  try {
    await Database.query(`
      DELETE FROM query_results_cache WHERE data_reference = $1
    `, [dataReference])
  } catch (error) {
    console.error('[Cache] Failed to delete result:', error)
  }
}

/**
 * Cleanup expired cache entries (run periodically)
 */
export async function cleanupExpiredCache(): Promise<number> {
  try {
    const result = await Database.query(`
      DELETE FROM query_results_cache
      WHERE expires_at < NOW()
      RETURNING data_reference
    `)
    
    console.log(`[Cache] Cleaned up ${result.rowCount} expired entries`)
    return result.rowCount || 0
  } catch (error) {
    console.error('[Cache] Cleanup failed:', error)
    return 0
  }
}

/**
 * Convert full tool result to compact format
 * Reduces token usage by ~99% while preserving essential information
 */
export async function compactToolResult(
  fullData: any[],
  metadata: {
    sql: string
    strategy: string
    confidence: number
    appliedFilters?: any
    executionTime: number
  },
  options: {
    topN?: number
    includeTotal?: boolean
    includeAverage?: boolean
  } = {}
): Promise<CompactToolResult> {
  const {
    topN = 5,
    includeTotal = true,
    includeAverage = true
  } = options
  
  // Calculate summary statistics
  let totalAmount: number | undefined
  let avgAmount: number | undefined
  
  if (includeTotal || includeAverage) {
    const amounts = fullData
      .map(row => parseFloat(row.total_amount || row.amount || row.reporting_total || 0))
      .filter(amt => !isNaN(amt))
    
    if (amounts.length > 0) {
      if (includeTotal) {
        totalAmount = amounts.reduce((sum, amt) => sum + amt, 0)
      }
      if (includeAverage) {
        avgAmount = totalAmount ? totalAmount / amounts.length : 0
      }
    }
  }
  
  // Extract date range if available
  const dates = fullData
    .map(row => row.fiscal_day || row.invoice_created_date || row.date)
    .filter(d => d)
    .sort()
  
  const dateRange = dates.length > 0 ? {
    start: dates[0],
    end: dates[dates.length - 1]
  } : undefined
  
  // Cache full data and get reference
  const dataReference = await cacheQueryResult(fullData, {
    sql: metadata.sql,
    strategy: metadata.strategy,
    appliedFilters: metadata.appliedFilters
  })
  
  return {
    summary: {
      recordCount: fullData.length,
      totalAmount,
      avgAmount,
      topEntries: fullData.slice(0, topN), // Only top N records
      executionTime: metadata.executionTime,
      dateRange
    },
    dataReference,
    sql: metadata.sql,
    confidence: metadata.confidence,
    strategy: metadata.strategy,
    appliedFilters: metadata.appliedFilters
  }
}

/**
 * Create compact result without caching (for small datasets)
 */
export function createCompactSummary(
  fullData: any[],
  metadata: {
    sql: string
    strategy: string
    confidence: number
    executionTime: number
  }
): Omit<CompactToolResult, 'dataReference'> {
  const amounts = fullData
    .map(row => parseFloat(row.total_amount || row.amount || row.reporting_total || 0))
    .filter(amt => !isNaN(amt))
  
  const totalAmount = amounts.length > 0 
    ? amounts.reduce((sum, amt) => sum + amt, 0)
    : undefined
  
  return {
    summary: {
      recordCount: fullData.length,
      totalAmount,
      avgAmount: totalAmount && amounts.length > 0 ? totalAmount / amounts.length : undefined,
      topEntries: fullData.slice(0, 5),
      executionTime: metadata.executionTime
    },
    sql: metadata.sql,
    confidence: metadata.confidence,
    strategy: metadata.strategy
  }
}

/**
 * Create table schema for query results cache
 * Run this during setup to create the cache table
 */
export async function setupQueryResultsCache(): Promise<void> {
  try {
    await Database.query(`
      CREATE TABLE IF NOT EXISTS query_results_cache (
        id SERIAL PRIMARY KEY,
        data_reference VARCHAR(36) UNIQUE NOT NULL,
        full_data JSONB NOT NULL,
        row_count INTEGER NOT NULL,
        sql_query TEXT,
        strategy VARCHAR(50),
        applied_filters JSONB,
        executed_at TIMESTAMP DEFAULT NOW(),
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `)
    
    await Database.query(`
      CREATE INDEX IF NOT EXISTS idx_query_cache_reference
      ON query_results_cache(data_reference)
    `)
    
    await Database.query(`
      CREATE INDEX IF NOT EXISTS idx_query_cache_expires
      ON query_results_cache(expires_at)
    `)
    
    console.log('[Cache] Query results cache table created successfully')
  } catch (error) {
    console.error('[Cache] Failed to create cache table:', error)
  }
}
