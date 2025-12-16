/**
 * Complete V1 Evaluation - Run Remaining Queries (36-50)
 * No timeout - let queries complete no matter how long
 */

import { Pool } from 'pg'

const BASE_URL = 'http://localhost:5000'
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const REMAINING_QUERIES = [
  { id: 36, category: 'Commodity', query: 'Show monthly trends for IT Services commodity', persona: 'quick' },
  { id: 37, category: 'Supplier', query: 'Who are our top 10 suppliers?', persona: 'quick' },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture', persona: 'pro' },
  { id: 39, category: 'Supplier', query: 'Analyze supplier diversity by commodity', persona: 'quick' },
  { id: 40, category: 'Supplier', query: 'Which suppliers serve multiple entities?', persona: 'pro' },
  { id: 41, category: 'Supplier', query: 'Show supplier consolidation opportunities', persona: 'quick' },
  { id: 42, category: 'Supplier', query: 'Compare top suppliers 2023 vs 2024', persona: 'pro' },
  { id: 43, category: 'Temporal Trends', query: 'Show year-over-year spending comparison', persona: 'quick' },
  { id: 44, category: 'Temporal Trends', query: 'Analyze quarterly spending trends for 2024', persona: 'pro' },
  { id: 45, category: 'Temporal Trends', query: 'What was our spending growth rate in Q2 2024?', persona: 'quick' },
  { id: 46, category: 'Temporal Trends', query: 'Show monthly spending trends for the past year', persona: 'pro' },
  { id: 47, category: 'Insights', query: 'Tell me about Insight #1', persona: 'quick' },
  { id: 48, category: 'Insights', query: 'Show me the evidence for Professional Services Rationalization', persona: 'pro' },
  { id: 49, category: 'Insights', query: 'What savings opportunities do we have?', persona: 'quick' },
  { id: 50, category: 'Insights', query: 'Analyze the validation for Insight #1', persona: 'pro' }
]

interface TestResult {
  id: number
  category: string
  query: string
  persona: string
  response: string
  responseTime: number
  success: boolean
  error?: string
  quality: 'excellent' | 'good' | 'fair' | 'poor'
}

function analyzeQuality(response: string): 'excellent' | 'good' | 'fair' | 'poor' {
  if (!response || response.length < 50) return 'poor'
  
  // Detect generic placeholder responses
  if (response.includes('Found') && response.includes('records matching') && response.length < 100) {
    return 'poor'
  }
  
  const hasNumbers = /\$[\d,]+|[\d,]+%|\d+\s*(records|transactions|suppliers)/.test(response)
  const hasContext = response.length > 200
  const hasStructure = /\*\*|###|•|✓/.test(response)
  
  if (hasNumbers && hasContext && hasStructure && response.length > 500) return 'excellent'
  if (hasNumbers && hasContext) return 'good'
  if (hasNumbers || hasContext) return 'fair'
  return 'poor'
}

async function testQuery(query: typeof REMAINING_QUERIES[0]): Promise<TestResult> {
  const startTime = Date.now()
  
  try {
    console.log(`🧪 Query #${query.id}: ${query.query}`)
    
    const response = await fetch(`${BASE_URL}/api/chat/analyst`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-mode': 'true' },
      body: JSON.stringify({ message: query.query, persona: query.persona, action: 'new' })
    })
    
    const responseTime = Date.now() - startTime
    
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    
    const reader = response.body?.getReader()
    if (!reader) throw new Error('No response body')
    
    let fullResponse = ''
    const decoder = new TextDecoder()
    
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      
      for (const line of lines) {
        if (!line.trim() || !line.startsWith('data: ')) continue
        const data = line.slice(6)
        if (data === '[DONE]') continue
        
        try {
          const parsed = JSON.parse(data)
          if (parsed.type === 'text' && parsed.content) {
            fullResponse += parsed.content
          } else if (parsed.type === 'final' && parsed.answer && fullResponse.length < 50) {
            fullResponse = parsed.answer
          }
        } catch (e) {}
      }
    }
    
    const finalTime = Date.now() - startTime
    const quality = analyzeQuality(fullResponse)
    const icon = quality === 'excellent' ? '🌟' : quality === 'good' ? '✅' : quality === 'fair' ? '⚠️' : '❌'
    
    console.log(`   ${icon} ${quality.toUpperCase()} (${finalTime}ms) - ${fullResponse.length} chars`)
    
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      persona: query.persona,
      response: fullResponse,
      responseTime: finalTime,
      success: true,
      quality
    }
  } catch (error: any) {
    const finalTime = Date.now() - startTime
    console.log(`   ❌ FAILED: ${error.message} (${finalTime}ms)`)
    
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      persona: query.persona,
      response: '',
      responseTime: finalTime,
      success: false,
      error: error.message,
      quality: 'poor'
    }
  }
}

async function saveToDatabase(results: TestResult[]) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    
    for (const result of results) {
      await client.query(`
        INSERT INTO eval_query_results (
          test_run_id, query_id, category, query_text, persona,
          response_text, response_time_ms, success, quality, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [1, result.id, result.category, result.query, result.persona,
          result.response, result.responseTime, result.success, result.quality, result.error || null])
    }
    
    await client.query('COMMIT')
    console.log(`\n💾 Results saved to database (Test Run ID: 1)`)
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('❌ Database save error:', error)
    throw error
  } finally {
    client.release()
  }
}

async function main() {
  console.log('🚀 Completing V1 Evaluation - Queries 36-50\n')
  console.log('⏱️  No timeout - queries will run until completion\n')
  
  const results: TestResult[] = []
  
  for (const query of REMAINING_QUERIES) {
    const result = await testQuery(query)
    results.push(result)
    
    // Save after each query to prevent data loss
    await saveToDatabase([result])
    console.log(`   💾 Saved to database\n`)
  }
  
  console.log('\n✅ All remaining queries completed!\n')
  
  const successCount = results.filter(r => r.success).length
  const qualityCounts = {
    excellent: results.filter(r => r.quality === 'excellent').length,
    good: results.filter(r => r.quality === 'good').length,
    fair: results.filter(r => r.quality === 'fair').length,
    poor: results.filter(r => r.quality === 'poor').length
  }
  
  console.log('📊 SUMMARY (Queries 36-50):')
  console.log(`   Total: ${results.length}`)
  console.log(`   Success: ${successCount} (${((successCount/results.length)*100).toFixed(1)}%)`)
  console.log(`   🌟 Excellent: ${qualityCounts.excellent}`)
  console.log(`   ✅ Good: ${qualityCounts.good}`)
  console.log(`   ⚠️  Fair: ${qualityCounts.fair}`)
  console.log(`   ❌ Poor: ${qualityCounts.poor}`)
  
  await pool.end()
}

main().catch(console.error)
