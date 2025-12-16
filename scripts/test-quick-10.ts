/**
 * Quick 10-Query Test - For immediate results demonstration
 */

const BASE_URL = 'http://localhost:5000'

const TEST_QUERIES = [
  { id: 1, query: 'What is our total spend for LEAsheville?', persona: 'quick' },
  { id: 2, query: 'Show me spending trends for LEAsheville over the past 2 years', persona: 'pro' },
  { id: 3, query: 'What is our total G&A spending?', persona: 'quick' },
  { id: 4, query: 'Compare G&A spending between 2023 and 2024', persona: 'pro' },
  { id: 5, query: 'What are our top 5 accounts by spend?', persona: 'quick' },
  { id: 6, query: 'Who are our top 10 suppliers?', persona: 'quick' },
  { id: 7, query: 'Show year-over-year spending comparison', persona: 'quick' },
  { id: 8, query: 'What are our top commodities by spend?', persona: 'quick' },
  { id: 9, query: 'Tell me about Insight #1', persona: 'quick' },
  { id: 10, query: 'What savings opportunities do we have?', persona: 'quick' }
]

interface TestResult {
  id: number
  query: string
  persona: string
  response: string
  responseTime: number
  success: boolean
  quality: 'excellent' | 'good' | 'fair' | 'poor'
}

function analyzeQuality(response: string): 'excellent' | 'good' | 'fair' | 'poor' {
  if (!response || response.length < 50) return 'poor'
  const hasNumbers = /\$[\d,]+|[\d,]+%|\d+\s*(records|transactions|suppliers)/.test(response)
  const hasContext = response.length > 200
  const hasStructure = /\*\*|###|•|✓/.test(response)
  if (hasNumbers && hasContext && hasStructure && response.length > 500) return 'excellent'
  if (hasNumbers && hasContext) return 'good'
  if (hasNumbers || hasContext) return 'fair'
  return 'poor'
}

async function testQuery(query: typeof TEST_QUERIES[0]): Promise<TestResult> {
  const startTime = Date.now()
  try {
    console.log(`\n🧪 Query #${query.id}: ${query.query}`)
    const response = await fetch(`${BASE_URL}/api/chat/analyst`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-mode': 'true'
      },
      body: JSON.stringify({
        message: query.query,
        persona: query.persona,
        action: 'new'
      })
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
          } else if (parsed.type === 'final' && parsed.answer) {
            if (!fullResponse || fullResponse.length < 50) {
              fullResponse = parsed.answer
            }
          }
        } catch (e) {}
      }
    }
    const quality = analyzeQuality(fullResponse)
    const icon = quality === 'excellent' ? '🌟' : quality === 'good' ? '✅' : quality === 'fair' ? '⚠️' : '❌'
    console.log(`   ${icon} ${quality.toUpperCase()} (${responseTime}ms, ${fullResponse.length} chars)`)
    return { id: query.id, query: query.query, persona: query.persona, response: fullResponse, responseTime, success: true, quality }
  } catch (error: any) {
    console.log(`   ❌ FAILED: ${error.message}`)
    return { id: query.id, query: query.query, persona: query.persona, response: '', responseTime: Date.now() - startTime, success: false, quality: 'poor' }
  }
}

async function main() {
  console.log('🚀 Quick 10-Query Test Suite\n')
  const results: TestResult[] = []
  for (const query of TEST_QUERIES) {
    const result = await testQuery(query)
    results.push(result)
  }
  const successCount = results.filter(r => r.success).length
  const qualityCounts = {
    excellent: results.filter(r => r.quality === 'excellent').length,
    good: results.filter(r => r.quality === 'good').length,
    fair: results.filter(r => r.quality === 'fair').length,
    poor: results.filter(r => r.quality === 'poor').length
  }
  const avgResponseTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length)
  console.log('\n\n📊 RESULTS:')
  console.log(`   Total: ${results.length}`)
  console.log(`   Success: ${successCount} (${((successCount/results.length)*100).toFixed(0)}%)`)
  console.log(`   Avg Response Time: ${avgResponseTime}ms`)
  console.log(`\n   Quality Distribution:`)
  console.log(`   🌟 Excellent: ${qualityCounts.excellent} (${((qualityCounts.excellent/results.length)*100).toFixed(0)}%)`)
  console.log(`   ✅ Good:      ${qualityCounts.good} (${((qualityCounts.good/results.length)*100).toFixed(0)}%)`)
  console.log(`   ⚠️  Fair:      ${qualityCounts.fair} (${((qualityCounts.fair/results.length)*100).toFixed(0)}%)`)
  console.log(`   ❌ Poor:      ${qualityCounts.poor} (${((qualityCounts.poor/results.length)*100).toFixed(0)}%)`)
  console.log(`\n✅ Test complete!\n`)
}

main().catch(console.error)
