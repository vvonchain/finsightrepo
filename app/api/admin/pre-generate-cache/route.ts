import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import { SampleQueryCache } from '@/lib/services/sample-query-cache'
import { SAMPLE_QUERIES, PERSONAS, getTotalCombinations } from '@/lib/config/sample-queries'

export async function POST(req: Request) {
  try {
    // Require authentication for all requests
    await requireAuth()
    
    const body = await req.json().catch(() => ({}))
    const clearCache = body.clearCache !== false // Default to true
    
    console.log('[Pre-Generate] Starting sample query cache pre-generation...')
    
    // Clear existing cache if requested (default behavior)
    if (clearCache) {
      console.log('[Pre-Generate] Clearing existing cache...')
      await SampleQueryCache.clearAllCache()
    }
    
    const results = []
    let successCount = 0
    let failureCount = 0
    
    // Generate responses for each query + persona combination
    for (const sample of SAMPLE_QUERIES) {
      for (const persona of PERSONAS) {
        try {
          console.log(`[Pre-Generate] Processing: "${sample.query}" (${persona} mode)`)
          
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
          
          console.log(`[Pre-Generate] Using base URL: ${baseUrl}`)
          
          // Call the chat API to generate a response
          // Use action='regenerate' to bypass cache and force fresh generation
          const response = await fetch(`${baseUrl}/api/chat/analyst`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Cookie': req.headers.get('cookie') || ''
            },
            body: JSON.stringify({
              message: sample.query,
              persona: persona === 'quick' ? 'Quick Mode' : 'Pro Mode',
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
          await SampleQueryCache.cacheResponse(
            sample.query,
            persona,
            {
              content: fullContent,
              artifacts,
              followUpQuestions,
              executionTimeMs,
              modelUsed: 'gemini-3.0-pro-preview'
            },
            30 // 30 days TTL
          )
          
          successCount++
          results.push({
            query: sample.query,
            persona,
            status: 'success',
            contentLength: fullContent.length,
            artifactsCount: artifacts.length
          })
          
          console.log(`[Pre-Generate] ✓ Cached: "${sample.query}" (${persona})`)
          
          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 1000))
          
        } catch (error) {
          failureCount++
          console.error(`[Pre-Generate] ✗ Failed: "${sample.query}" (${persona})`, error)
          results.push({
            query: sample.query,
            persona,
            status: 'failed',
            error: error instanceof Error ? error.message : 'Unknown error'
          })
        }
      }
    }
    
    const stats = await SampleQueryCache.getStats()
    
    console.log(`[Pre-Generate] Complete! Success: ${successCount}, Failed: ${failureCount}`)
    
    return NextResponse.json({
      success: true,
      message: `Pre-generated ${successCount} responses (${failureCount} failed)`,
      stats: {
        totalGenerated: successCount,
        totalFailed: failureCount,
        cacheStats: stats
      },
      results
    })
    
  } catch (error) {
    console.error('[Pre-Generate] Error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}

export async function GET(req: Request) {
  try {
    await requireAuth()
    
    const stats = await SampleQueryCache.getStats()
    
    return NextResponse.json({
      success: true,
      stats,
      queries: SAMPLE_QUERIES,
      personas: PERSONAS,
      totalCombinations: getTotalCombinations()
    })
    
  } catch (error) {
    console.error('[Pre-Generate] Stats error:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      },
      { status: 500 }
    )
  }
}
