import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { SampleQueryCache } from '@/lib/services/sample-query-cache'
import { getAllQueryPersonaCombinations, getTotalCombinations } from '@/lib/config/sample-queries'
import { regenerateSampleQueryCache } from '@/lib/services/sample-query-cache-regenerator'
import { Database } from '@/lib/database'
import { createHash } from 'crypto'

interface CacheStatus {
  query: string
  persona: string
  category: string
  cached: boolean
  cacheKey: string
  cachedAt: string | null
  expiresAt: string | null
}

/**
 * Generate a unique hash for a query + persona combination (must match SampleQueryCache)
 */
function generateQueryHash(queryText: string, persona: string): string {
  const normalized = `${queryText.toLowerCase().trim()}|${persona}`
  return createHash('sha256').update(normalized).digest('hex')
}

/**
 * GET /api/admin/sample-query-cache
 * Returns detailed cache status for all query/persona combinations
 */
export async function GET(req: Request) {
  try {
    await requireAuth()
    
    const combinations = getAllQueryPersonaCombinations()
    const status: CacheStatus[] = []
    
    // Check cache status for each combination
    for (const combo of combinations) {
      const queryHash = generateQueryHash(combo.query, combo.persona)
      
      // Query the database for cache entry
      const result = await Database.query(
        `SELECT created_at, expires_at 
         FROM query_cache 
         WHERE query_hash = $1 AND expires_at > NOW()
         LIMIT 1`,
        [queryHash]
      )
      
      const cached = result.rows.length > 0
      const cacheData = result.rows[0]
      
      status.push({
        query: combo.query,
        persona: combo.persona,
        category: combo.category,
        cached,
        cacheKey: queryHash,
        cachedAt: cached ? cacheData.created_at : null,
        expiresAt: cached ? cacheData.expires_at : null
      })
    }
    
    // Get cache statistics
    const stats = await SampleQueryCache.getStats()
    
    // Calculate summary
    const cachedCount = status.filter(s => s.cached).length
    const uncachedCount = status.filter(s => !s.cached).length
    const totalCombinations = getTotalCombinations()
    const cachePercentage = totalCombinations > 0 
      ? Math.round((cachedCount / totalCombinations) * 100) 
      : 0
    
    return NextResponse.json({
      success: true,
      status,
      summary: {
        total: totalCombinations,
        cached: cachedCount,
        uncached: uncachedCount,
        cachePercentage
      },
      cacheStats: stats
    })
    
  } catch (error) {
    console.error('[Admin] Error fetching cache status:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/sample-query-cache
 * Handles cache generation and clearing actions
 */
export async function POST(req: Request) {
  try {
    const session = await requireAuth()
    
    const body = await req.json().catch(() => ({}))
    const action = body.action as 'generate' | 'clear'
    
    if (!action || !['generate', 'clear'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Invalid action. Must be "generate" or "clear"' },
        { status: 400 }
      )
    }
    
    // Handle clear action
    if (action === 'clear') {
      console.log('[Admin] Clearing all sample query cache...')
      await SampleQueryCache.clearAllCache()
      
      return NextResponse.json({
        success: true,
        message: 'All sample query cache cleared successfully'
      })
    }
    
    // Handle generate action
    if (action === 'generate') {
      console.log('[Admin] Starting sample query cache generation...')
      
      // Build a secure base URL using trusted environment variables only
      // SECURITY: Never use unvalidated request headers for URL construction (SSRF risk)
      let baseUrl: string
      
      if (process.env.VERCEL_URL) {
        // Production on Vercel
        baseUrl = `https://${process.env.VERCEL_URL}`
      } else if (process.env.REPLIT_DEV_DOMAIN) {
        // Replit development environment
        baseUrl = `https://${process.env.REPLIT_DEV_DOMAIN}`
      } else {
        // Local development only
        baseUrl = 'http://localhost:5000'
      }
      
      console.log(`[Admin] Using base URL: ${baseUrl}`)
      
      // Get session cookie from request
      const sessionCookie = req.headers.get('cookie') || ''
      
      // Whether to clear cache before regenerating (default: true)
      const clearCache = body.clearCache !== false
      
      // Regenerate cache using the service
      const regenerationStats = await regenerateSampleQueryCache(
        baseUrl,
        sessionCookie,
        clearCache
      )
      
      // Get updated cache stats
      const cacheStats = await SampleQueryCache.getStats()
      
      return NextResponse.json({
        success: true,
        message: `Generated ${regenerationStats.totalGenerated} responses (${regenerationStats.totalFailed} failed)`,
        stats: {
          totalGenerated: regenerationStats.totalGenerated,
          totalFailed: regenerationStats.totalFailed,
          cacheStats
        },
        results: regenerationStats.results
      })
    }
    
    // Should never reach here
    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
    
  } catch (error) {
    console.error('[Admin] Cache operation error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
