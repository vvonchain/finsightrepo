/**
 * Service for regenerating sample query cache
 * Used by admin endpoints to pre-generate all query/persona combinations
 */

import { getAllQueryPersonaCombinations, type Persona } from '@/lib/config/sample-queries'
import { SampleQueryCache, type CachedResponse } from './sample-query-cache'

export interface RegenerationResult {
  query: string
  persona: string
  category: string
  status: 'success' | 'failed'
  contentLength?: number
  artifactsCount?: number
  error?: string
}

export interface RegenerationStats {
  totalGenerated: number
  totalFailed: number
  results: RegenerationResult[]
}

/**
 * Regenerate cache for all sample query/persona combinations
 * @param baseUrl - The base URL for the API (e.g., https://example.com)
 * @param sessionCookie - The session cookie for authentication
 * @param clearCache - Whether to clear existing cache before regenerating (default: true)
 * @returns Statistics about the regeneration process
 */
export async function regenerateSampleQueryCache(
  baseUrl: string,
  sessionCookie: string,
  clearCache: boolean = true
): Promise<RegenerationStats> {
  console.log('[CacheRegenerator] Starting sample query cache regeneration...')
  
  // Clear existing cache if requested
  if (clearCache) {
    console.log('[CacheRegenerator] Clearing existing cache...')
    await SampleQueryCache.clearAllCache()
  }
  
  const combinations = getAllQueryPersonaCombinations()
  const results: RegenerationResult[] = []
  let successCount = 0
  let failureCount = 0
  
  // Generate responses for each query + persona combination
  for (const combo of combinations) {
    try {
      console.log(`[CacheRegenerator] Processing: "${combo.query}" (${combo.persona} mode)`)
      
      // Call the chat API to generate a response
      // Use action='regenerate' to bypass cache and force fresh generation
      const response = await fetch(`${baseUrl}/api/chat/analyst`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Cookie': sessionCookie
        },
        body: JSON.stringify({
          message: combo.query,
          persona: 'Pro Mode', // Unified to single Pro mode
          action: 'regenerate'
        })
      })
      
      if (!response.ok) {
        throw new Error(`API returned ${response.status}`)
      }
      
      // Parse the streaming response
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let fullContent = ''
      const artifacts: any[] = []
      const followUpQuestions: string[] = []
      let executionTimeMs = 0
      
      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          
          const chunk = decoder.decode(value)
          const lines = chunk.split('\n')
          
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))
                
                if (data.type === 'text') {
                  fullContent += data.content
                } else if (data.type === 'artifact') {
                  artifacts.push(data.content)
                } else if (data.type === 'follow_up_questions') {
                  if (data.content?.questions) {
                    followUpQuestions.push(...data.content.questions)
                  }
                } else if (data.type === 'final') {
                  executionTimeMs = data.executionTime || 0
                }
              } catch (e) {
                // Ignore parse errors for partial chunks
              }
            }
          }
        }
      }
      
      // Cache the complete response
      const cachedResponse: CachedResponse = {
        content: fullContent,
        artifacts,
        followUpQuestions,
        executionTimeMs,
        modelUsed: 'gemini-3.0-pro-preview'
      }
      
      await SampleQueryCache.cacheResponse(
        combo.query,
        combo.persona,
        cachedResponse,
        30 // 30 days TTL
      )
      
      successCount++
      results.push({
        query: combo.query,
        persona: combo.persona,
        category: combo.category,
        status: 'success',
        contentLength: fullContent.length,
        artifactsCount: artifacts.length
      })
      
      console.log(`[CacheRegenerator] ✓ Cached: "${combo.query}" (${combo.persona})`)
      
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 1000))
      
    } catch (error) {
      failureCount++
      console.error(`[CacheRegenerator] ✗ Failed: "${combo.query}" (${combo.persona})`, error)
      results.push({
        query: combo.query,
        persona: combo.persona,
        category: combo.category,
        status: 'failed',
        error: error instanceof Error ? error.message : 'Unknown error'
      })
    }
  }
  
  console.log(`[CacheRegenerator] Complete! Success: ${successCount}, Failed: ${failureCount}`)
  
  return {
    totalGenerated: successCount,
    totalFailed: failureCount,
    results
  }
}
