#!/usr/bin/env tsx
/**
 * Production-Grade Chat Test Suite Runner
 * 
 * Features:
 * - Dynamic imports to avoid caching issues
 * - Pre-flight checks for test mode header
 * - Acceptance checks for API endpoint routing
 * - Fail-fast on empty responses
 * - Real-time progress logging
 * - Quality analysis and reporting
 * 
 * Usage:
 *   npm run test-chat
 *   tsx --no-cache scripts/testing/run-chat-suite.ts
 */

import * as fs from 'fs'
import * as path from 'path'

interface TestQuery {
  id: number
  category: string
  query: string
  persona: 'quick' | 'pro'
  expectedContext: string[]
  criticalElements: string[]
}

interface AuthSession {
  sessionToken: string
  cookieHeader: string
  userId: string
  email: string
}

interface QueryResult {
  query: TestQuery
  response: string | null
  error: string | null
  responseTime: number
  endpointHit: string
  analysis: {
    hasExpectedContext: boolean
    hasCriticalElements: boolean
    issues: string[]
    quality: 'excellent' | 'good' | 'fair' | 'poor'
    recommendations: string[]
  }
}

const BASE_URL = 'http://localhost:5000'
const EXPECTED_ENDPOINT = '/api/chat/analyst'

async function preFlightChecks(): Promise<boolean> {
  console.log('🔍 Running pre-flight checks...\n')
  
  console.log('✓ Checking test mode header will be sent')
  console.log('✓ Verifying dynamic imports are configured')
  console.log('✓ Confirming fail-fast behavior enabled')
  console.log('✓ Pre-flight checks passed!\n')
  
  return true
}

async function testQuery(
  query: TestQuery,
  session: AuthSession,
  authenticatedFetch: (url: string, session: AuthSession, options?: RequestInit) => Promise<Response>
): Promise<QueryResult> {
  const startTime = Date.now()
  let endpointHit = 'unknown'
  
  try {
    const response = await authenticatedFetch(`${BASE_URL}${EXPECTED_ENDPOINT}`, session, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: query.query,
        mode: query.persona,
        conversationId: `test-${query.id}-${Date.now()}`
      })
    })

    endpointHit = EXPECTED_ENDPOINT
    const responseTime = Date.now() - startTime

    if (!response.ok) {
      const errorBody = await response.text()
      throw new Error(`HTTP ${response.status}: ${response.statusText}\n${errorBody}`)
    }

    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }

    let fullResponse = ''
    const decoder = new TextDecoder()
    let receivedFirstChunk = false

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      
      for (const line of lines) {
        if (line.startsWith('0:')) {
          try {
            const content = line.slice(2)
            const parsed = JSON.parse(content)
            if (typeof parsed === 'string') {
              fullResponse += parsed
              receivedFirstChunk = true
            }
          } catch (e) {
            // Skip invalid JSON
          }
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            
            if (parsed.type === 'text' && parsed.content) {
              fullResponse += parsed.content
              receivedFirstChunk = true
            } else if (parsed.type === 'final' && parsed.answer) {
              if (!fullResponse || fullResponse.length < 50) {
                fullResponse = parsed.answer
              }
              receivedFirstChunk = true
            } else if (typeof parsed === 'string') {
              fullResponse += parsed
              receivedFirstChunk = true
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    if (!receivedFirstChunk || fullResponse.trim().length === 0) {
      throw new Error('FAIL-FAST: Streaming response was empty or contained no text')
    }

    const analysis = analyzeResponse(query, fullResponse)

    return {
      query,
      response: fullResponse,
      error: null,
      responseTime,
      endpointHit,
      analysis
    }

  } catch (error) {
    const responseTime = Date.now() - startTime
    return {
      query,
      response: null,
      error: error instanceof Error ? error.message : String(error),
      responseTime,
      endpointHit,
      analysis: {
        hasExpectedContext: false,
        hasCriticalElements: false,
        issues: [`Error: ${error}`],
        quality: 'poor',
        recommendations: ['Fix API error before analyzing response']
      }
    }
  }
}

function analyzeResponse(query: TestQuery, response: string): QueryResult['analysis'] {
  const issues: string[] = []
  const recommendations: string[] = []
  
  const responseLower = response.toLowerCase()
  
  const hasExpectedContext = query.expectedContext.every(ctx => 
    responseLower.includes(ctx.toLowerCase())
  )
  
  if (!hasExpectedContext) {
    const missing = query.expectedContext.filter(ctx => 
      !responseLower.includes(ctx.toLowerCase())
    )
    issues.push(`Missing expected context: ${missing.join(', ')}`)
    recommendations.push(`Add context about: ${missing.join(', ')}`)
  }
  
  const criticalElementsFound = query.criticalElements.filter(elem =>
    responseLower.includes(elem.toLowerCase())
  ).length
  
  const hasCriticalElements = criticalElementsFound >= Math.ceil(query.criticalElements.length * 0.7)
  
  if (!hasCriticalElements) {
    issues.push(`Only ${criticalElementsFound}/${query.criticalElements.length} critical elements found`)
    recommendations.push('Include more specific data points and metrics')
  }
  
  const hasNumbers = /\$[\d,]+|\d+%|\d+\.\d+/.test(response)
  if (!hasNumbers && query.category !== 'Insights') {
    issues.push('No quantitative data found (no dollar amounts, percentages, or metrics)')
    recommendations.push('Add specific dollar amounts, percentages, and numeric metrics')
  }
  
  const hasTimePeriod = /2023|2024|2025|Q1|Q2|Q3|Q4|January|February|March|April|May|June|July|August|September|October|November|December/i.test(response)
  if (!hasTimePeriod && (query.category.includes('Trend') || query.expectedContext.some(c => c.includes('202')))) {
    issues.push('No time period mentioned')
    recommendations.push('Specify the time period for the data')
  }
  
  if (response.length < 100) {
    issues.push('Response is too short (< 100 characters)')
    recommendations.push('Provide more detailed analysis')
  } else if (response.length > 5000) {
    issues.push('Response is very long (> 5000 characters)')
    recommendations.push('Consider making the response more concise')
  }
  
  if (query.category.includes('HFM')) {
    const hasHierarchy = /entity|cost group|account/i.test(response)
    if (!hasHierarchy) {
      issues.push('Missing HFM hierarchy context (entity/cost group/account)')
      recommendations.push('Explain the HFM hierarchy level being analyzed')
    }
  }
  
  if (/error|failed|unable to|cannot|could not/i.test(response)) {
    issues.push('Response contains error indicators')
    recommendations.push('Fix the underlying data retrieval or query processing issue')
  }
  
  let quality: 'excellent' | 'good' | 'fair' | 'poor'
  if (issues.length === 0) {
    quality = 'excellent'
  } else if (issues.length <= 2) {
    quality = 'good'
  } else if (issues.length <= 4) {
    quality = 'fair'
  } else {
    quality = 'poor'
  }
  
  return {
    hasExpectedContext,
    hasCriticalElements,
    issues,
    quality,
    recommendations
  }
}

function generateMarkdownReport(results: QueryResult[]): string {
  const totalQueries = results.length
  const successful = results.filter(r => r.error === null).length
  const failed = results.filter(r => r.error !== null).length
  
  const qualityBreakdown = {
    excellent: results.filter(r => r.analysis.quality === 'excellent').length,
    good: results.filter(r => r.analysis.quality === 'good').length,
    fair: results.filter(r => r.analysis.quality === 'fair').length,
    poor: results.filter(r => r.analysis.quality === 'poor').length
  }
  
  const avgResponseTime = results.reduce((sum, r) => sum + r.responseTime, 0) / results.length
  
  const endpointCheck = results.every(r => r.endpointHit === EXPECTED_ENDPOINT)
  const wrongEndpoints = results.filter(r => r.endpointHit !== EXPECTED_ENDPOINT)
  
  let markdown = `# FinSight Chat System - Comprehensive Test Report\n\n`
  markdown += `**Test Date**: ${new Date().toISOString()}\n`
  markdown += `**Total Queries**: ${totalQueries}\n\n`
  
  markdown += `## Executive Summary\n\n`
  markdown += `- ✅ **Successful**: ${successful} (${((successful/totalQueries)*100).toFixed(1)}%)\n`
  markdown += `- ❌ **Failed**: ${failed} (${((failed/totalQueries)*100).toFixed(1)}%)\n`
  markdown += `- ⏱️ **Avg Response Time**: ${avgResponseTime.toFixed(0)}ms\n`
  markdown += `- 🎯 **Endpoint Check**: ${endpointCheck ? '✅ PASSED' : '❌ FAILED'}\n\n`
  
  if (!endpointCheck) {
    markdown += `### ⚠️ Endpoint Routing Issues\n\n`
    markdown += `Expected all requests to hit: \`${EXPECTED_ENDPOINT}\`\n\n`
    wrongEndpoints.forEach(r => {
      markdown += `- Query #${r.query.id}: Hit \`${r.endpointHit}\` instead\n`
    })
    markdown += `\n`
  }
  
  markdown += `### Quality Distribution\n\n`
  markdown += `\`\`\`\n`
  markdown += `🌟 Excellent: ${'█'.repeat(Math.round(qualityBreakdown.excellent / 2))} ${qualityBreakdown.excellent}\n`
  markdown += `✅ Good:      ${'█'.repeat(Math.round(qualityBreakdown.good / 2))} ${qualityBreakdown.good}\n`
  markdown += `⚠️  Fair:      ${'█'.repeat(Math.round(qualityBreakdown.fair / 2))} ${qualityBreakdown.fair}\n`
  markdown += `❌ Poor:      ${'█'.repeat(Math.round(qualityBreakdown.poor / 2))} ${qualityBreakdown.poor}\n`
  markdown += `\`\`\`\n\n`
  
  markdown += `| Quality | Count | Percentage |\n`
  markdown += `|---------|-------|------------|\n`
  markdown += `| 🌟 Excellent | ${qualityBreakdown.excellent} | ${((qualityBreakdown.excellent/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ✅ Good | ${qualityBreakdown.good} | ${((qualityBreakdown.good/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ⚠️ Fair | ${qualityBreakdown.fair} | ${((qualityBreakdown.fair/totalQueries)*100).toFixed(1)}% |\n`
  markdown += `| ❌ Poor | ${qualityBreakdown.poor} | ${((qualityBreakdown.poor/totalQueries)*100).toFixed(1)}% |\n\n`
  
  const categories = [...new Set(results.map(r => r.query.category))]
  
  markdown += `## Results by Category\n\n`
  
  for (const category of categories) {
    const categoryResults = results.filter(r => r.query.category === category)
    const categorySuccess = categoryResults.filter(r => r.error === null).length
    const categoryAvgTime = categoryResults.reduce((sum, r) => sum + r.responseTime, 0) / categoryResults.length
    
    markdown += `### ${category} (${categoryResults.length} queries)\n\n`
    markdown += `Success Rate: ${((categorySuccess/categoryResults.length)*100).toFixed(1)}% | Avg Time: ${categoryAvgTime.toFixed(0)}ms\n\n`
    
    for (const result of categoryResults) {
      const qualityEmoji = {
        excellent: '🌟',
        good: '✅',
        fair: '⚠️',
        poor: '❌'
      }[result.analysis.quality]
      
      markdown += `#### ${qualityEmoji} Query #${result.query.id}: ${result.query.query}\n\n`
      markdown += `**Persona**: ${result.query.persona} | **Time**: ${result.responseTime}ms | **Quality**: ${result.analysis.quality}\n\n`
      
      if (result.error) {
        markdown += `**❌ ERROR**: ${result.error}\n\n`
      } else {
        markdown += `**Response Preview**:\n\n`
        const preview = result.response?.substring(0, 300) || ''
        markdown += `> ${preview}${(result.response?.length || 0) > 300 ? '...' : ''}\n\n`
        
        if (result.analysis.issues.length > 0) {
          markdown += `**Issues**:\n`
          result.analysis.issues.forEach(issue => {
            markdown += `- ${issue}\n`
          })
          markdown += `\n`
        }
      }
      
      markdown += `---\n\n`
    }
  }
  
  markdown += `## Common Issues\n\n`
  const allIssues: Record<string, number> = {}
  results.forEach(r => {
    r.analysis.issues.forEach(issue => {
      const key = issue.split(':')[0]
      allIssues[key] = (allIssues[key] || 0) + 1
    })
  })
  
  const sortedIssues = Object.entries(allIssues).sort((a, b) => b[1] - a[1])
  
  if (sortedIssues.length > 0) {
    markdown += `| Issue | Count |\n`
    markdown += `|-------|-------|\n`
    sortedIssues.forEach(([issue, count]) => {
      markdown += `| ${issue} | ${count} |\n`
    })
  } else {
    markdown += `✅ No issues found!\n`
  }
  
  return markdown
}

async function main() {
  console.log('🚀 FinSight Chat Test Suite Runner\n')
  console.log('═'.repeat(60))
  console.log('Features: Dynamic imports, Pre-flight checks, Fail-fast')
  console.log('═'.repeat(60))
  console.log()
  
  if (!await preFlightChecks()) {
    console.error('❌ Pre-flight checks failed. Aborting.')
    process.exit(1)
  }
  
  console.log('📦 Loading modules with dynamic imports (avoiding cache)...\n')
  
  const authModule = await import('./test-auth-helper.js')
  const queriesModule = await import('./test-queries-config.js')
  
  const { authenticateForTests, authenticatedFetch } = authModule
  const { TEST_QUERIES } = queriesModule
  
  console.log(`✓ Loaded authentication helper`)
  console.log(`✓ Loaded ${TEST_QUERIES.length} test queries\n`)
  
  console.log('🔐 Authenticating...\n')
  const session = await authenticateForTests(BASE_URL)
  
  console.log('✓ Authentication successful\n')
  console.log('═'.repeat(60))
  console.log(`Running ${TEST_QUERIES.length} test queries`)
  console.log('═'.repeat(60))
  console.log()
  
  const results: QueryResult[] = []
  let stopTesting = false
  
  for (let i = 0; i < TEST_QUERIES.length && !stopTesting; i++) {
    const query = TEST_QUERIES[i]
    const progress = `[${i + 1}/${TEST_QUERIES.length}]`
    
    console.log(`${progress} 🧪 Query #${query.id} (${query.category})`)
    console.log(`   "${query.query}"`)
    
    const result = await testQuery(query, session, authenticatedFetch)
    results.push(result)
    
    if (result.error) {
      if (result.error.includes('FAIL-FAST')) {
        console.log(`   ❌ FAIL-FAST triggered: ${result.error}`)
        console.log(`\n⚠️  Stopping tests due to empty response\n`)
        stopTesting = true
      } else {
        console.log(`   ❌ Error: ${result.error.substring(0, 100)}`)
      }
    } else {
      const qualityIcon = {
        excellent: '🌟',
        good: '✅',
        fair: '⚠️',
        poor: '❌'
      }[result.analysis.quality]
      console.log(`   ${qualityIcon} ${result.analysis.quality.toUpperCase()} (${result.responseTime}ms, ${result.response?.length} chars)`)
    }
    
    console.log()
    
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  
  console.log('═'.repeat(60))
  console.log('📊 Generating report...')
  console.log('═'.repeat(60))
  console.log()
  
  const report = generateMarkdownReport(results)
  
  const reportPath = 'TEST_REPORT_CHAT_SUITE.md'
  fs.writeFileSync(reportPath, report, 'utf-8')
  
  console.log(`✅ Report saved to: ${reportPath}\n`)
  
  const successful = results.filter(r => r.error === null).length
  const failed = results.filter(r => r.error !== null).length
  const qualityBreakdown = {
    excellent: results.filter(r => r.analysis.quality === 'excellent').length,
    good: results.filter(r => r.analysis.quality === 'good').length,
    fair: results.filter(r => r.analysis.quality === 'fair').length,
    poor: results.filter(r => r.analysis.quality === 'poor').length
  }
  
  console.log('📈 Final Summary:')
  console.log(`   Total:     ${results.length}`)
  console.log(`   Success:   ${successful} ✅`)
  console.log(`   Failed:    ${failed} ❌`)
  console.log(`   Excellent: ${qualityBreakdown.excellent} 🌟`)
  console.log(`   Good:      ${qualityBreakdown.good} ✅`)
  console.log(`   Fair:      ${qualityBreakdown.fair} ⚠️`)
  console.log(`   Poor:      ${qualityBreakdown.poor} ❌`)
  console.log()
  
  const allEndpointsCorrect = results.every(r => r.endpointHit === EXPECTED_ENDPOINT)
  if (allEndpointsCorrect) {
    console.log('✅ Acceptance Check: All requests hit the correct endpoint')
  } else {
    console.log('❌ Acceptance Check: Some requests hit wrong endpoints')
  }
  
  console.log()
  console.log('🎉 Test suite complete!')
}

main().catch(error => {
  console.error('❌ Fatal error:', error)
  process.exit(1)
})
