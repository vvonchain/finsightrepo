/**
 * Direct cache generation script - bypasses authentication
 * Generates all 24 sample query responses
 */

import { Database } from '../lib/database'
import { SampleQueryCache } from '../lib/services/sample-query-cache'
import { SAMPLE_QUERIES, PERSONAS } from '../lib/config/sample-queries'

async function generateSampleCache() {
  console.log('🚀 Starting sample cache generation...\n')
  
  let successCount = 0
  let failureCount = 0
  
  // Clear existing cache
  console.log('🗑️  Clearing existing cache...')
  await SampleQueryCache.clearAllCache()
  
  for (const sample of SAMPLE_QUERIES) {
    for (const persona of PERSONAS) {
      try {
        console.log(`\n📝 Generating: "${sample.query}" (${persona} mode)`)
        
        // Make internal API call to chat endpoint
        const response = await fetch('http://localhost:5000/api/chat/analyst', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: sample.query,
            persona: persona === 'quick' ? 'Quick Mode' : 'Pro Mode',
            action: 'regenerate'
          })
        })
        
        if (!response.ok) {
          console.error(`   ❌ API returned ${response.status}`)
          failureCount++
          continue
        }
        
        // Parse streaming response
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
                  // Ignore parse errors
                }
              }
            }
          }
        }
        
        // Cache the response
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
        
        console.log(`   ✅ Cached ${fullContent.length} chars, ${artifacts.length} artifacts`)
        successCount++
        
        // Small delay to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1500))
        
      } catch (error) {
        console.error(`   ❌ Failed: ${error instanceof Error ? error.message : 'Unknown error'}`)
        failureCount++
      }
    }
  }
  
  const stats = await SampleQueryCache.getStats()
  
  console.log(`\n${'='.repeat(60)}`)
  console.log(`✅ Cache generation complete!`)
  console.log(`   Success: ${successCount}`)
  console.log(`   Failed: ${failureCount}`)
  console.log(`   Total cached: ${stats.totalCached}`)
  console.log(`   Total hits: ${stats.totalHits}`)
  console.log(`${'='.repeat(60)}\n`)
  
  await Database.close()
}

generateSampleCache().catch(console.error)
