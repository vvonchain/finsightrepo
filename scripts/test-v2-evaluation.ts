/**
 * V2 Evaluation - Complete 50-Query Test
 * With Bug Fixes:
 * 1. AI-generated responses (no more generic placeholders)
 * 2. Improved quality scoring (detects placeholders)
 * 3. 60-second timeout (safe production setting)
 */

import { Pool } from 'pg'

const BASE_URL = 'http://localhost:5000'
const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const QUERY_TIMEOUT_MS = 60000 // 60 seconds

const TEST_QUERIES = [
  // HFM Entity (10)
  { id: 1, category: 'HFM Entity', query: 'What is our total spend for LEAsheville?', persona: 'quick' },
  { id: 2, category: 'HFM Entity', query: 'Show me spending trends for LEAsheville over the past 2 years', persona: 'pro' },
  { id: 3, category: 'HFM Entity', query: 'Compare spending between LEAsheville and other entities', persona: 'quick' },
  { id: 4, category: 'HFM Entity', query: 'What are the top cost centers in LEAsheville?', persona: 'quick' },
  { id: 5, category: 'HFM Entity', query: 'Break down LEAsheville spending by HFM cost group', persona: 'pro' },
  { id: 6, category: 'HFM Entity', query: 'Show LEAsheville spending by commodity category', persona: 'quick' },
  { id: 7, category: 'HFM Entity', query: 'Which suppliers does LEAsheville use most?', persona: 'pro' },
  { id: 8, category: 'HFM Entity', query: 'What is the monthly spending pattern for LEAsheville in 2024?', persona: 'pro' },
  { id: 9, category: 'HFM Entity', query: 'Show me Direct vs Indirect spend for LEAsheville', persona: 'quick' },
  { id: 10, category: 'HFM Entity', query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023', persona: 'pro' },
  
  // HFM Cost Group (8)
  { id: 11, category: 'HFM Cost Group', query: 'What is our total G&A spending?', persona: 'quick' },
  { id: 12, category: 'HFM Cost Group', query: 'Compare G&A spending between 2023 and 2024', persona: 'pro' },
  { id: 13, category: 'HFM Cost Group', query: 'Show COGS spending by entity', persona: 'quick' },
  { id: 14, category: 'HFM Cost Group', query: 'What percentage of our total spend is G&A vs COGS?', persona: 'pro' },
  { id: 15, category: 'HFM Cost Group', query: 'Show monthly G&A trends for 2024', persona: 'quick' },
  { id: 16, category: 'HFM Cost Group', query: 'Which accounts contribute most to G&A spending?', persona: 'pro' },
  { id: 17, category: 'HFM Cost Group', query: 'Analyze COGS spending by supplier', persona: 'quick' },
  { id: 18, category: 'HFM Cost Group', query: 'What is the quarterly breakdown of G&A for 2024?', persona: 'pro' },
  
  // FIM Account (6)
  { id: 19, category: 'FIM Account', query: 'Show spending for Professional Services account', persona: 'quick' },
  { id: 20, category: 'FIM Account', query: 'What are our top 5 accounts by spend?', persona: 'pro' },
  { id: 21, category: 'FIM Account', query: 'Compare Professional Services spending 2023 vs 2024', persona: 'quick' },
  { id: 22, category: 'FIM Account', query: 'Show me all accounts under G&A cost group', persona: 'pro' },
  { id: 23, category: 'FIM Account', query: 'Which account has the highest growth rate in 2024?', persona: 'quick' },
  { id: 24, category: 'FIM Account', query: 'Break down Professional Services by supplier', persona: 'pro' },
  
  // Cost Center (4)
  { id: 25, category: 'Cost Center', query: 'What are our top cost centers by spend?', persona: 'quick' },
  { id: 26, category: 'Cost Center', query: 'Show spending for cost center 1000', persona: 'pro' },
  { id: 27, category: 'Cost Center', query: 'Compare cost center spending across entities', persona: 'quick' },
  { id: 28, category: 'Cost Center', query: 'Which cost centers have the most suppliers?', persona: 'pro' },
  
  // GL Code (3)
  { id: 29, category: 'GL Code', query: 'Show spending by GL account code', persona: 'quick' },
  { id: 30, category: 'GL Code', query: 'What is the top GL code by spend in 2024?', persona: 'pro' },
  { id: 31, category: 'GL Code', query: 'Analyze GL code 61200 spending over time', persona: 'quick' },
  
  // Commodity (5)
  { id: 32, category: 'Commodity', query: 'What are our top commodities by spend?', persona: 'quick' },
  { id: 33, category: 'Commodity', query: 'Show Professional Services commodity spending', persona: 'pro' },
  { id: 34, category: 'Commodity', query: 'Compare commodity spending 2023 vs 2024', persona: 'quick' },
  { id: 35, category: 'Commodity', query: 'Which commodities have the most suppliers?', persona: 'pro' },
  { id: 36, category: 'Commodity', query: 'Show monthly trends for IT Services commodity', persona: 'quick' },
  
  // Supplier (6)
  { id: 37, category: 'Supplier', query: 'Who are our top 10 suppliers?', persona: 'quick' },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture', persona: 'pro' },
  { id: 39, category: 'Supplier', query: 'Analyze supplier diversity by commodity', persona: 'quick' },
  { id: 40, category: 'Supplier', query: 'Which suppliers serve multiple entities?', persona: 'pro' },
  { id: 41, category: 'Supplier', query: 'Show supplier consolidation opportunities', persona: 'quick' },
  { id: 42, category: 'Supplier', query: 'Compare top suppliers 2023 vs 2024', persona: 'pro' },
  
  // Temporal Trends (4)
  { id: 43, category: 'Temporal Trends', query: 'Show year-over-year spending comparison', persona: 'quick' },
  { id: 44, category: 'Temporal Trends', query: 'Analyze quarterly spending trends for 2024', persona: 'pro' },
  { id: 45, category: 'Temporal Trends', query: 'What was our spending growth rate in Q2 2024?', persona: 'quick' },
  { id: 46, category: 'Temporal Trends', query: 'Show monthly spending trends for the past year', persona: 'pro' },
  
  // Insights (4)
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
  timedOut: boolean
}

function analyzeQuality(response: string): 'excellent' | 'good' | 'fair' | 'poor' {
  if (!response || response.length < 50) return 'poor'
  
  // CRITICAL FIX: Detect generic placeholder responses
  if (response.includes('Found') && response.includes('records matching') && response.length < 150) {
    console.log('   ⚠️  DETECTED GENERIC PLACEHOLDER - Marking as POOR')
    return 'poor'
  }
  
  if (response.includes('No data found') && response.length < 100) {
    return 'poor'
  }
  
  const hasNumbers = /\$[\d,]+|[\d,]+%|\d+\s*(records|transactions|suppliers)/.test(response)
  const hasContext = response.length > 200
  const hasStructure = /\*\*|###|•|✓|\|/.test(response)
  const hasSpecificData = /supplier|entity|account|cost\s*center/i.test(response)
  
  // ENHANCED SCORING: Require specific data for excellent
  if (hasNumbers && hasContext && hasStructure && hasSpecificData && response.length > 500) return 'excellent'
  if (hasNumbers && hasContext && response.length > 300) return 'good'
  if (hasNumbers || hasContext) return 'fair'
  return 'poor'
}

async function testQuery(query: typeof TEST_QUERIES[0]): Promise<TestResult> {
  const startTime = Date.now()
  const abortController = new AbortController()
  const timeoutId = setTimeout(() => abortController.abort(), QUERY_TIMEOUT_MS)
  
  try {
    console.log(`🧪 Query #${query.id}: ${query.query}`)
    
    const response = await fetch(`${BASE_URL}/api/chat/analyst`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-mode': 'true' },
      body: JSON.stringify({ message: query.query, persona: query.persona, action: 'new' }),
      signal: abortController.signal
    })
    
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
    
    clearTimeout(timeoutId)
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
      quality,
      timedOut: false
    }
  } catch (error: any) {
    clearTimeout(timeoutId)
    const isTimeout = error.name === 'AbortError'
    const finalTime = Date.now() - startTime
    const errorMsg = isTimeout ? `Timeout (>${QUERY_TIMEOUT_MS}ms)` : error.message
    
    console.log(`   ❌ FAILED: ${errorMsg} (${finalTime}ms)`)
    
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      persona: query.persona,
      response: '',
      responseTime: finalTime,
      success: false,
      error: errorMsg,
      quality: 'poor',
      timedOut: isTimeout
    }
  }
}

async function saveToDatabase(version: string, results: TestResult[]) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    
    const qualityCounts = {
      excellent: results.filter(r => r.quality === 'excellent').length,
      good: results.filter(r => r.quality === 'good').length,
      fair: results.filter(r => r.quality === 'fair').length,
      poor: results.filter(r => r.quality === 'poor').length
    }
    const successCount = results.filter(r => r.success).length
    const timeoutCount = results.filter(r => r.timedOut).length
    const avgResponseTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length)
    
    const runResult = await client.query(`
      INSERT INTO eval_test_runs (
        version, total_queries, success_count, failed_count,
        excellent_count, good_count, fair_count, poor_count, avg_response_time_ms,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id
    `, [version, results.length, successCount, results.length - successCount, 
        qualityCounts.excellent, qualityCounts.good, qualityCounts.fair, qualityCounts.poor, 
        avgResponseTime, `V2 with fixes: AI-generated responses, improved quality scoring, 60s timeout. ${timeoutCount} timeouts.`])
    
    const runId = runResult.rows[0].id
    
    for (const result of results) {
      await client.query(`
        INSERT INTO eval_query_results (
          test_run_id, query_id, category, query_text, persona,
          response_text, response_time_ms, success, quality, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [runId, result.id, result.category, result.query, result.persona,
          result.response, result.responseTime, result.success, result.quality, result.error || null])
    }
    
    await client.query('COMMIT')
    console.log(`\n💾 Results saved to database as ${version} (Run ID: ${runId})`)
    return runId
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('❌ Database save error:', error)
    throw error
  } finally {
    client.release()
  }
}

async function main() {
  console.log('🚀 V2 Evaluation - Complete 50-Query Test\n')
  console.log(`⏱️  Timeout: ${QUERY_TIMEOUT_MS}ms (${QUERY_TIMEOUT_MS/1000} seconds)\n`)
  console.log('🔧 Fixes Applied:')
  console.log('   ✅ AI-generated responses (no generic placeholders)')
  console.log('   ✅ Improved quality scoring (detects placeholders)')
  console.log('   ✅ 60-second timeout (production safe)\n')
  
  const results: TestResult[] = []
  
  for (const query of TEST_QUERIES) {
    const result = await testQuery(query)
    results.push(result)
  }
  
  console.log('\n✅ All queries completed!\n')
  
  const finalRunId = await saveToDatabase('v2', results)
  
  const successCount = results.filter(r => r.success).length
  const timeoutCount = results.filter(r => r.timedOut).length
  const qualityCounts = {
    excellent: results.filter(r => r.quality === 'excellent').length,
    good: results.filter(r => r.quality === 'good').length,
    fair: results.filter(r => r.quality === 'fair').length,
    poor: results.filter(r => r.quality === 'poor').length
  }
  const avgTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length)
  
  console.log('📊 FINAL SUMMARY:')
  console.log(`   Version: v2`)
  console.log(`   Total: ${results.length}`)
  console.log(`   Success: ${successCount} (${((successCount/results.length)*100).toFixed(1)}%)`)
  console.log(`   Timeouts: ${timeoutCount} (${((timeoutCount/results.length)*100).toFixed(1)}%)`)
  console.log(`   🌟 Excellent: ${qualityCounts.excellent} (${((qualityCounts.excellent/results.length)*100).toFixed(1)}%)`)
  console.log(`   ✅ Good: ${qualityCounts.good} (${((qualityCounts.good/results.length)*100).toFixed(1)}%)`)
  console.log(`   ⚠️  Fair: ${qualityCounts.fair} (${((qualityCounts.fair/results.length)*100).toFixed(1)}%)`)
  console.log(`   ❌ Poor: ${qualityCounts.poor} (${((qualityCounts.poor/results.length)*100).toFixed(1)}%)`)
  console.log(`   ⏱️  Avg Time: ${avgTime}ms (${(avgTime/1000).toFixed(1)}s)`)
  
  console.log('\n🔍 Comparison vs V1:')
  const v1Result = await pool.query('SELECT * FROM eval_test_runs WHERE version = $1', ['v1'])
  if (v1Result.rows.length > 0) {
    const v1 = v1Result.rows[0]
    console.log(`   Success: V1 ${v1.success_count}/50 (62%) → V2 ${successCount}/50 (${((successCount/50)*100).toFixed(1)}%)`)
    console.log(`   Excellent: V1 ${v1.excellent_count} (32%) → V2 ${qualityCounts.excellent} (${((qualityCounts.excellent/50)*100).toFixed(1)}%)`)
    console.log(`   Poor: V1 ${v1.poor_count} (38%) → V2 ${qualityCounts.poor} (${((qualityCounts.poor/50)*100).toFixed(1)}%)`)
  }
  
  await pool.end()
}

main().catch(console.error)
