/**
 * Performance Logger
 * 
 * Centralized timing and metrics collection for query pipeline performance analysis.
 * Tracks stage-level granularity, cache hits, SQL execution times, and identifies bottlenecks.
 */

export interface PerformanceMetric {
  stage: string
  startTime: number
  endTime?: number
  duration?: number
  metadata?: Record<string, any>
  cacheHit?: boolean
  sqlQuery?: string
  rowCount?: number
}

export interface PerformanceReport {
  queryId: string
  query: string
  totalDuration: number
  stages: PerformanceMetric[]
  bottlenecks: string[]
  cacheHitRate: number
  recommendations: string[]
}

class PerformanceLogger {
  private metrics: Map<string, PerformanceMetric[]> = new Map()
  private activeTimers: Map<string, number> = new Map()
  
  /**
   * Start timing a stage
   */
  startStage(queryId: string, stage: string, metadata?: Record<string, any>): void {
    const key = `${queryId}:${stage}`
    this.activeTimers.set(key, Date.now())
    
    if (!this.metrics.has(queryId)) {
      this.metrics.set(queryId, [])
    }
    
    this.metrics.get(queryId)!.push({
      stage,
      startTime: Date.now(),
      metadata
    })
  }
  
  /**
   * End timing a stage
   */
  endStage(queryId: string, stage: string, metadata?: Record<string, any>): number {
    const key = `${queryId}:${stage}`
    const startTime = this.activeTimers.get(key)
    
    if (!startTime) {
      console.warn(`[PerformanceLogger] No start time found for ${key}`)
      return 0
    }
    
    const endTime = Date.now()
    const duration = endTime - startTime
    
    this.activeTimers.delete(key)
    
    // Update the metric
    const queryMetrics = this.metrics.get(queryId)
    if (queryMetrics) {
      const metric = queryMetrics.find(m => m.stage === stage && !m.endTime)
      if (metric) {
        metric.endTime = endTime
        metric.duration = duration
        if (metadata) {
          metric.metadata = { ...metric.metadata, ...metadata }
        }
      }
    }
    
    return duration
  }
  
  /**
   * Log a cache hit/miss
   */
  logCache(queryId: string, stage: string, hit: boolean): void {
    const queryMetrics = this.metrics.get(queryId)
    if (queryMetrics) {
      const metric = queryMetrics.find(m => m.stage === stage)
      if (metric) {
        metric.cacheHit = hit
      }
    }
  }
  
  /**
   * Log SQL query execution
   */
  logSQL(queryId: string, stage: string, sqlQuery: string, rowCount: number): void {
    const queryMetrics = this.metrics.get(queryId)
    if (queryMetrics) {
      const metric = queryMetrics.find(m => m.stage === stage)
      if (metric) {
        metric.sqlQuery = sqlQuery
        metric.rowCount = rowCount
      }
    }
  }
  
  /**
   * Generate performance report for a query
   */
  generateReport(queryId: string, query: string): PerformanceReport {
    const stages = this.metrics.get(queryId) || []
    const totalDuration = stages.reduce((sum, m) => sum + (m.duration || 0), 0)
    
    // Calculate cache hit rate
    const cacheableStages = stages.filter(s => s.cacheHit !== undefined)
    const cacheHits = cacheableStages.filter(s => s.cacheHit).length
    const cacheHitRate = cacheableStages.length > 0 
      ? (cacheHits / cacheableStages.length) * 100 
      : 0
    
    // Identify bottlenecks (stages taking >30% of total time)
    const bottlenecks: string[] = []
    const threshold = totalDuration * 0.3
    
    for (const stage of stages) {
      if (stage.duration && stage.duration > threshold) {
        bottlenecks.push(`${stage.stage} (${stage.duration}ms, ${((stage.duration/totalDuration)*100).toFixed(1)}%)`)
      }
    }
    
    // Generate recommendations
    const recommendations = this.generateRecommendations(stages, cacheHitRate, bottlenecks)
    
    return {
      queryId,
      query,
      totalDuration,
      stages,
      bottlenecks,
      cacheHitRate,
      recommendations
    }
  }
  
  /**
   * Generate performance recommendations
   */
  private generateRecommendations(
    stages: PerformanceMetric[], 
    cacheHitRate: number, 
    bottlenecks: string[]
  ): string[] {
    const recommendations: string[] = []
    
    // Low cache hit rate
    if (cacheHitRate < 50) {
      recommendations.push('Cache hit rate is low (<50%). Consider expanding cache TTL or pre-computing common queries.')
    }
    
    // Slow embedding generation
    const embeddingStage = stages.find(s => s.stage.includes('embedding'))
    if (embeddingStage && embeddingStage.duration && embeddingStage.duration > 2000) {
      recommendations.push('Embedding generation is slow (>2s). Consider batch processing or pre-computing embeddings for common queries.')
    }
    
    // Slow SQL execution
    const sqlStage = stages.find(s => s.stage.includes('sql') || s.stage.includes('execution'))
    if (sqlStage && sqlStage.duration && sqlStage.duration > 3000) {
      recommendations.push('SQL execution is slow (>3s). Run EXPLAIN ANALYZE to identify missing indexes.')
    }
    
    // Slow schema matching
    const schemaStage = stages.find(s => s.stage.includes('schema'))
    if (schemaStage && schemaStage.duration && schemaStage.duration > 1500) {
      recommendations.push('Schema matching is slow (>1.5s). Consider caching schema embeddings or using simpler matching algorithm.')
    }
    
    // Multiple bottlenecks
    if (bottlenecks.length > 2) {
      recommendations.push(`Multiple bottlenecks detected: ${bottlenecks.join(', ')}. Focus on the largest one first.`)
    }
    
    return recommendations
  }
  
  /**
   * Clear metrics for a query
   */
  clear(queryId: string): void {
    this.metrics.delete(queryId)
    
    // Clear any active timers
    for (const key of this.activeTimers.keys()) {
      if (key.startsWith(queryId + ':')) {
        this.activeTimers.delete(key)
      }
    }
  }
  
  /**
   * Get all metrics (for debugging)
   */
  getAllMetrics(): Map<string, PerformanceMetric[]> {
    return this.metrics
  }
  
  /**
   * Log performance summary to console
   */
  logSummary(queryId: string, query: string): void {
    const report = this.generateReport(queryId, query)
    
    console.log(`\n[Performance Report] ${query.substring(0, 60)}...`)
    console.log(`  Total Duration: ${report.totalDuration}ms`)
    console.log(`  Cache Hit Rate: ${report.cacheHitRate.toFixed(1)}%`)
    console.log(`  Stages:`)
    
    for (const stage of report.stages) {
      const duration = stage.duration || 0
      const pct = report.totalDuration > 0 ? ((duration / report.totalDuration) * 100).toFixed(1) : '0'
      const cacheIcon = stage.cacheHit === true ? '✓' : stage.cacheHit === false ? '✗' : '-'
      console.log(`    [${cacheIcon}] ${stage.stage}: ${duration}ms (${pct}%)`)
    }
    
    if (report.bottlenecks.length > 0) {
      console.log(`  Bottlenecks: ${report.bottlenecks.join(', ')}`)
    }
    
    if (report.recommendations.length > 0) {
      console.log(`  Recommendations:`)
      for (const rec of report.recommendations) {
        console.log(`    - ${rec}`)
      }
    }
  }
}

// Singleton instance
export const performanceLogger = new PerformanceLogger()

/**
 * Helper function to wrap async operations with timing
 */
export async function timeStage<T>(
  queryId: string,
  stage: string,
  operation: () => Promise<T>,
  metadata?: Record<string, any>
): Promise<T> {
  performanceLogger.startStage(queryId, stage, metadata)
  try {
    const result = await operation()
    performanceLogger.endStage(queryId, stage)
    return result
  } catch (error) {
    performanceLogger.endStage(queryId, stage, { error: (error as Error).message })
    throw error
  }
}
