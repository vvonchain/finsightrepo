/**
 * Test 10 Sample Queries on New Agent Network Endpoint
 * Tests the new /api/chat/network route with temporal and analytical queries
 */

const TEST_QUERIES = [
  // Temporal queries (should route to temporal-analyst)
  { id: 1, query: "Show monthly spending for 2024", category: "temporal", expected_agent: "temporal-analyst" },
  { id: 2, query: "What's the quarterly trend in procurement?", category: "temporal", expected_agent: "temporal-analyst" },
  { id: 3, query: "Compare Q1 2024 vs Q1 2023 spending", category: "temporal", expected_agent: "temporal-analyst" },
  { id: 4, query: "How has spending changed month by month this year?", category: "temporal", expected_agent: "temporal-analyst" },
  
  // Analytical queries (should route to analytical-agent or direct tools)
  { id: 5, query: "Who are our top 10 suppliers?", category: "analytical", expected_agent: "analytical-agent" },
  { id: 6, query: "Show spending breakdown by commodity", category: "analytical", expected_agent: "analytical-agent" },
  { id: 7, query: "What entities have the highest spend?", category: "analytical", expected_agent: "analytical-agent" },
  { id: 8, query: "List top cost centers by spending", category: "analytical", expected_agent: "analytical-agent" },
  
  // Mixed queries
  { id: 9, query: "Total spend in 2024", category: "simple", expected_agent: "tool" },
  { id: 10, query: "Year over year comparison for all entities", category: "temporal", expected_agent: "temporal-analyst" }
]

interface TestResult {
  query_id: number
  query: string
  category: string
  success: boolean
  response_length: number
  has_data: boolean
  is_generic: boolean
  error?: string
  duration_ms: number
  agent_used?: string
}

async function testQuery(queryData: typeof TEST_QUERIES[0]): Promise<TestResult> {
  const startTime = Date.now()
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/network', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Note: In real usage, you'd need auth cookies
        // For testing, we'll rely on test mode or handle auth separately
      },
      body: JSON.stringify({
        message: queryData.query,
        persona: 'pro'
      })
    })

    const duration = Date.now() - startTime
    
    if (!response.ok) {
      const errorText = await response.text()
      return {
        query_id: queryData.id,
        query: queryData.query,
        category: queryData.category,
        success: false,
        response_length: 0,
        has_data: false,
        is_generic: false,
        error: `HTTP ${response.status}: ${errorText}`,
        duration_ms: duration
      }
    }

    // Parse streaming response
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    let fullResponse = ''
    let agentUsed = ''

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
                fullResponse += data.content
              }
              if (data.type === 'tool_call') {
                agentUsed = data.tool_name
              }
              if (data.type === 'final' && data.pipeline_stage) {
                agentUsed = data.pipeline_stage
              }
            } catch (e) {
              // Skip unparseable lines
            }
          }
        }
      }
    }

    // Validate response quality
    const responseLength = fullResponse.length
    const isGeneric = fullResponse.includes('Found') && fullResponse.includes('records matching')
    const hasData = responseLength > 100 && !isGeneric

    return {
      query_id: queryData.id,
      query: queryData.query,
      category: queryData.category,
      success: true,
      response_length: responseLength,
      has_data: hasData,
      is_generic: isGeneric,
      duration_ms: duration,
      agent_used: agentUsed || 'unknown'
    }
    
  } catch (error: any) {
    return {
      query_id: queryData.id,
      query: queryData.query,
      category: queryData.category,
      success: false,
      response_length: 0,
      has_data: false,
      is_generic: false,
      error: error.message,
      duration_ms: Date.now() - startTime
    }
  }
}

async function main() {
  console.log('🚀 Testing New Agent Network Endpoint')
  console.log('=' .repeat(60))
  console.log(`Testing ${TEST_QUERIES.length} queries...\n`)

  const results: TestResult[] = []
  
  for (const queryData of TEST_QUERIES) {
    console.log(`[${queryData.id}/10] Testing: "${queryData.query.substring(0, 50)}..."`)
    const result = await testQuery(queryData)
    results.push(result)
    
    if (result.success) {
      const status = result.has_data ? '✅ DATA-RICH' : result.is_generic ? '⚠️  GENERIC' : '❌ WEAK'
      console.log(`  ${status} | ${result.response_length} chars | ${result.duration_ms}ms | Agent: ${result.agent_used}`)
    } else {
      console.log(`  ❌ FAILED | ${result.error}`)
    }
    
    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 500))
  }

  // Summary
  console.log('\n' + '='.repeat(60))
  console.log('📊 SUMMARY')
  console.log('=' .repeat(60))
  
  const totalTests = results.length
  const successCount = results.filter(r => r.success).length
  const dataRichCount = results.filter(r => r.has_data).length
  const genericCount = results.filter(r => r.is_generic).length
  const failedCount = results.filter(r => !r.success).length
  
  const avgDuration = results.reduce((sum, r) => sum + r.duration_ms, 0) / totalTests
  const avgResponseLength = results.filter(r => r.success).reduce((sum, r) => sum + r.response_length, 0) / successCount

  console.log(`Total Tests:       ${totalTests}`)
  console.log(`Successful:        ${successCount} (${((successCount/totalTests)*100).toFixed(1)}%)`)
  console.log(`Data-Rich:         ${dataRichCount} (${((dataRichCount/totalTests)*100).toFixed(1)}%)`)
  console.log(`Generic:           ${genericCount} (${((genericCount/totalTests)*100).toFixed(1)}%)`)
  console.log(`Failed:            ${failedCount} (${((failedCount/totalTests)*100).toFixed(1)}%)`)
  console.log(`Avg Duration:      ${avgDuration.toFixed(0)}ms`)
  console.log(`Avg Response Len:  ${avgResponseLength.toFixed(0)} chars`)

  // Agent routing analysis
  console.log('\n📋 ROUTING ANALYSIS')
  console.log('=' .repeat(60))
  
  const temporalQueries = results.filter(r => r.category === 'temporal')
  const temporalCorrectRouting = temporalQueries.filter(r => 
    r.agent_used?.includes('temporal') || r.agent_used?.includes('monthly') || r.agent_used?.includes('quarterly')
  ).length
  
  console.log(`Temporal Queries:  ${temporalQueries.length}`)
  console.log(`Routed to Temporal Agent: ${temporalCorrectRouting} (${((temporalCorrectRouting/temporalQueries.length)*100).toFixed(1)}%)`)

  // Detailed failures
  const failures = results.filter(r => !r.success || r.is_generic || !r.has_data)
  if (failures.length > 0) {
    console.log('\n⚠️  ISSUES DETECTED')
    console.log('='.repeat(60))
    failures.forEach(f => {
      console.log(`Query ${f.query_id}: ${f.query}`)
      if (f.error) {
        console.log(`  Error: ${f.error}`)
      } else if (f.is_generic) {
        console.log(`  Issue: Generic "Found X records" response`)
      } else if (!f.has_data) {
        console.log(`  Issue: Response too short (${f.response_length} chars)`)
      }
    })
  }

  console.log('\n✨ Test Complete!')
}

main().catch(console.error)
