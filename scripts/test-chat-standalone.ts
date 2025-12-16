/**
 * Standalone Chat API Test Suite
 * Self-contained with zero module dependencies to avoid caching issues
 * Tests 50 queries across 9 categories with quality analysis
 */

const BASE_URL = 'http://localhost:5000'

// Test queries organized by category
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
  
  // Cost Center (3)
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
  query: string
  persona: string
  category: string
  response: string
  responseTime: number
  success: boolean
  error?: string
  quality: 'excellent' | 'good' | 'fair' | 'poor'
}

/**
 * Analyze response quality based on content
 */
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

/**
 * Test a single query
 */
async function testQuery(query: typeof TEST_QUERIES[0]): Promise<TestResult> {
  const startTime = Date.now()
  
  try {
    console.log(`\n🧪 Testing Query #${query.id}: ${query.query}`)
    
    const response = await fetch(`${BASE_URL}/api/chat/analyst`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-mode': 'true' // DEV mode bypass - no authentication needed
      },
      body: JSON.stringify({
        message: query.query,
        persona: query.persona,
        action: 'new'
      })
    })
    
    const responseTime = Date.now() - startTime
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }
    
    // Parse streaming response
    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }
    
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
          
          // Handle different event types
          if (parsed.type === 'text' && parsed.content) {
            fullResponse += parsed.content
          } else if (parsed.type === 'final' && parsed.answer) {
            // Only use final answer if we haven't accumulated text
            if (!fullResponse || fullResponse.length < 50) {
              fullResponse = parsed.answer
            }
          }
        } catch (e) {
          // Skip invalid JSON
        }
      }
    }
    
    const quality = analyzeQuality(fullResponse)
    
    return {
      id: query.id,
      query: query.query,
      persona: query.persona,
      category: query.category,
      response: fullResponse,
      responseTime,
      success: true,
      quality
    }
  } catch (error: any) {
    return {
      id: query.id,
      query: query.query,
      persona: query.persona,
      category: query.category,
      response: '',
      responseTime: Date.now() - startTime,
      success: false,
      error: error.message,
      quality: 'poor'
    }
  }
}

/**
 * Generate markdown report
 */
function generateReport(results: TestResult[]): string {
  const totalQueries = results.length
  const successCount = results.filter(r => r.success).length
  const failCount = totalQueries - successCount
  
  const qualityCounts = {
    excellent: results.filter(r => r.quality === 'excellent').length,
    good: results.filter(r => r.quality === 'good').length,
    fair: results.filter(r => r.quality === 'fair').length,
    poor: results.filter(r => r.quality === 'poor').length
  }
  
  const avgResponseTime = Math.round(
    results.reduce((sum, r) => sum + r.responseTime, 0) / totalQueries
  )
  
  let report = `# FinSight Chat System - Standalone Test Report\n\n`
  report += `**Test Date**: ${new Date().toISOString()}\n`
  report += `**Total Queries**: ${totalQueries}\n\n`
  
  report += `## Executive Summary\n\n`
  report += `- ✅ **Successful**: ${successCount} (${((successCount/totalQueries)*100).toFixed(1)}%)\n`
  report += `- ❌ **Failed**: ${failCount} (${((failCount/totalQueries)*100).toFixed(1)}%)\n`
  report += `- ⏱️ **Average Response Time**: ${avgResponseTime}ms\n\n`
  
  report += `### Quality Distribution\n\n`
  report += `| Quality | Count | Percentage |\n`
  report += `|---------|-------|------------|\n`
  report += `| 🌟 Excellent | ${qualityCounts.excellent} | ${((qualityCounts.excellent/totalQueries)*100).toFixed(1)}% |\n`
  report += `| ✅ Good | ${qualityCounts.good} | ${((qualityCounts.good/totalQueries)*100).toFixed(1)}% |\n`
  report += `| ⚠️ Fair | ${qualityCounts.fair} | ${((qualityCounts.fair/totalQueries)*100).toFixed(1)}% |\n`
  report += `| ❌ Poor | ${qualityCounts.poor} | ${((qualityCounts.poor/totalQueries)*100).toFixed(1)}% |\n\n`
  
  // Group by category
  const categories = [...new Set(results.map(r => r.category))]
  
  report += `## Results by Category\n\n`
  
  for (const category of categories) {
    const categoryResults = results.filter(r => r.category === category)
    report += `### ${category} (${categoryResults.length} queries)\n\n`
    
    for (const result of categoryResults) {
      const icon = result.success ? (result.quality === 'excellent' ? '🌟' : result.quality === 'good' ? '✅' : result.quality === 'fair' ? '⚠️' : '❌') : '❌'
      report += `#### ${icon} Query #${result.id}: ${result.query}\n\n`
      report += `**Persona**: ${result.persona} | **Response Time**: ${result.responseTime}ms | **Quality**: ${result.quality.toUpperCase()}\n\n`
      
      if (result.error) {
        report += `**Error**: ${result.error}\n\n`
      } else {
        report += `**Response Preview** (first 300 chars):\n\n`
        report += `\`\`\`\n${result.response.substring(0, 300)}${result.response.length > 300 ? '...' : ''}\n\`\`\`\n\n`
      }
      
      report += `---\n\n`
    }
  }
  
  return report
}

/**
 * Main test runner
 */
async function main() {
  console.log('🚀 Starting Standalone Chat API Test Suite...\n')
  console.log(`📋 Testing ${TEST_QUERIES.length} queries across ${[...new Set(TEST_QUERIES.map(q => q.category))].length} categories\n`)
  
  const results: TestResult[] = []
  
  for (const query of TEST_QUERIES) {
    const result = await testQuery(query)
    results.push(result)
  }
  
  console.log('\n\n✅ All tests completed!\n')
  
  // Generate report
  const report = generateReport(results)
  
  // Write to file
  const fs = require('fs')
  fs.writeFileSync('TEST_REPORT_STANDALONE.md', report)
  console.log('📝 Report saved to: TEST_REPORT_STANDALONE.md\n')
  
  // Print summary
  const successCount = results.filter(r => r.success).length
  const qualityCounts = {
    excellent: results.filter(r => r.quality === 'excellent').length,
    good: results.filter(r => r.quality === 'good').length,
    fair: results.filter(r => r.quality === 'fair').length,
    poor: results.filter(r => r.quality === 'poor').length
  }
  
  console.log('📊 Summary:')
  console.log(`   Total: ${TEST_QUERIES.length}`)
  console.log(`   Success: ${successCount}`)
  console.log(`   Failed: ${TEST_QUERIES.length - successCount}`)
  console.log(`   Excellent: ${qualityCounts.excellent}`)
  console.log(`   Good: ${qualityCounts.good}`)
  console.log(`   Fair: ${qualityCounts.fair}`)
  console.log(`   Poor: ${qualityCounts.poor}`)
}

main().catch(console.error)
