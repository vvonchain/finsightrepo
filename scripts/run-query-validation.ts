/**
 * Query Validation Script
 * Tests queries against the unified Explore mode and captures responses + SQL
 */

const SAMPLE_QUERIES = [
  // Category: Entity Analysis
  { id: 1, category: 'Entity Analysis', query: 'What is our total spend for LEAsheville?' },
  { id: 2, category: 'Entity Analysis', query: 'Show me spending trends for LEAsheville over the past 2 years' },
  
  // Category: Cost Group Analysis
  { id: 3, category: 'Cost Group Analysis', query: 'What is our total Manufacturing Overhead spending?' },
  { id: 4, category: 'Cost Group Analysis', query: 'Compare Manufacturing Overhead spending between 2023 and 2024' },
  
  // Category: Supplier Analysis  
  { id: 5, category: 'Supplier Analysis', query: 'Who are our top 10 suppliers?' },
  { id: 6, category: 'Supplier Analysis', query: 'Compare CYIENT spending FY2023 vs FY2024' },
  
  // Category: Commodity Analysis
  { id: 7, category: 'Commodity Analysis', query: 'What are our top commodities by spend?' },
  { id: 8, category: 'Commodity Analysis', query: 'Show Professional Services spending by year' },
  
  // Category: Temporal Analysis
  { id: 9, category: 'Temporal Analysis', query: 'Show quarterly spending trends' },
  { id: 10, category: 'Temporal Analysis', query: 'Analyze quarterly spending trends for 2024' },
]

interface QueryResult {
  id: number
  category: string
  query: string
  success: boolean
  responsePreview: string
  sqlQuery?: string
  executionTimeMs: number
  error?: string
}

async function runQuery(query: typeof SAMPLE_QUERIES[0]): Promise<QueryResult> {
  const startTime = Date.now()
  
  try {
    const response = await fetch('http://localhost:5000/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Request': 'true'
      },
      body: JSON.stringify({
        message: query.query,
        persona: 'pro'
      })
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`)
    }

    const reader = response.body?.getReader()
    if (!reader) throw new Error('No response body')

    let fullText = ''
    let sqlQuery = ''
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            
            if (parsed.type === 'text' && parsed.content) {
              fullText += parsed.content
            } else if (parsed.type === 'final' && parsed.answer) {
              if (!fullText) fullText = parsed.answer
            } else if (parsed.type === 'artifact' && parsed.artifactType === 'sql') {
              sqlQuery = parsed.content
            } else if (parsed.type === 'tool_call' && parsed.name === 'sql_query') {
              sqlQuery = parsed.args?.query || sqlQuery
            }
          } catch {}
        }
      }
    }

    const executionTimeMs = Date.now() - startTime
    
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      success: true,
      responsePreview: fullText.slice(0, 500) + (fullText.length > 500 ? '...' : ''),
      sqlQuery: sqlQuery || undefined,
      executionTimeMs
    }
    
  } catch (error) {
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      success: false,
      responsePreview: '',
      executionTimeMs: Date.now() - startTime,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

async function main() {
  console.log('='.repeat(80))
  console.log('FINSIGHT QUERY VALIDATION REPORT')
  console.log('='.repeat(80))
  console.log(`Started: ${new Date().toISOString()}`)
  console.log(`Testing ${SAMPLE_QUERIES.length} queries in unified Explore mode\n`)
  
  const results: QueryResult[] = []
  
  for (const query of SAMPLE_QUERIES) {
    console.log(`\n[${query.id}/${SAMPLE_QUERIES.length}] Testing: ${query.query}`)
    const result = await runQuery(query)
    results.push(result)
    
    if (result.success) {
      console.log(`   ✓ Success (${result.executionTimeMs}ms)`)
      console.log(`   Response: ${result.responsePreview.slice(0, 100)}...`)
      if (result.sqlQuery && typeof result.sqlQuery === 'string') {
        console.log(`   SQL: ${result.sqlQuery.slice(0, 100)}...`)
      }
    } else {
      console.log(`   ✗ Failed: ${result.error}`)
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(80))
  console.log('SUMMARY')
  console.log('='.repeat(80))
  
  const successful = results.filter(r => r.success)
  const failed = results.filter(r => !r.success)
  
  console.log(`Total: ${results.length}`)
  console.log(`Successful: ${successful.length}`)
  console.log(`Failed: ${failed.length}`)
  console.log(`Success Rate: ${((successful.length / results.length) * 100).toFixed(1)}%`)
  
  if (failed.length > 0) {
    console.log('\nFailed Queries:')
    for (const f of failed) {
      console.log(`  - #${f.id}: ${f.query}`)
      console.log(`    Error: ${f.error}`)
    }
  }
  
  // Write detailed results to file
  const reportPath = `./query-validation-results-${Date.now()}.json`
  const fs = await import('fs')
  fs.writeFileSync(reportPath, JSON.stringify(results, null, 2))
  console.log(`\nDetailed results written to: ${reportPath}`)
}

main().catch(console.error)
