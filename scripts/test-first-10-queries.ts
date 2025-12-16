/**
 * Test First 10 Sample Queries in Pro Mode
 * 
 * Executes the first 10 queries from SAMPLE_QUERIES and captures responses
 */

import { SAMPLE_QUERIES } from '../lib/config/sample-queries'

interface APIResponse {
  success: boolean
  answer?: string
  artifacts?: any[]
  thinkingSteps?: any[]
  executionTime?: number
  error?: string
}

async function executeQuery(query: string, index: number): Promise<APIResponse> {
  const startTime = Date.now()
  
  try {
    console.log(`\n[${ (index + 1).toString().padStart(2, '0')}] Testing: "${query}"`)
    
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-mode': 'true'
      },
      body: JSON.stringify({
        message: query,
        persona: 'pro',
        action: 'new'
      })
    })
    
    const responseTime = Date.now() - startTime
    
    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${response.statusText}`
      }
    }
    
    // Read the streaming response
    const text = await response.text()
    
    // Extract data from stream
    const lines = text.split('\n').filter(line => line.startsWith('data: '))
    let finalAnswer = ''
    let artifacts: any[] = []
    let thinkingSteps: any[] = []
    
    for (const line of lines) {
      try {
        const data = JSON.parse(line.substring(6))
        
        if (data.type === 'text') {
          finalAnswer += data.content
        } else if (data.type === 'artifact') {
          artifacts.push(data)
        } else if (data.type === 'thinking') {
          thinkingSteps.push(data)
        } else if (data.type === 'final') {
          console.log(`    ✓ Completed in ${responseTime}ms`)
          console.log(`    Answer length: ${finalAnswer.length} chars`)
          console.log(`    Artifacts: ${artifacts.length}`)
          console.log(`    Thinking steps: ${thinkingSteps.length}`)
        }
      } catch (e) {
        // Skip invalid lines
      }
    }
    
    return {
      success: true,
      answer: finalAnswer,
      artifacts,
      thinkingSteps,
      executionTime: responseTime
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }
  }
}

async function runTests() {
  console.log('=' .repeat(80))
  console.log('TESTING FIRST 10 SAMPLE QUERIES IN PRO MODE')
  console.log('='.repeat(80))
  
  const queries = SAMPLE_QUERIES.slice(0, 10)
  const results: any[] = []
  
  for (let i = 0; i < queries.length; i++) {
    const query = queries[i]
    const result = await executeQuery(query.query, i)
    
    results.push({
      index: i + 1,
      query: query.query,
      category: query.category,
      ...result
    })
    
    // Small delay between queries
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  
  // Print summary
  console.log('\n' + '='.repeat(80))
  console.log('TEST SUMMARY')
  console.log('='.repeat(80))
  
  const successful = results.filter(r => r.success).length
  const failed = results.filter(r => !r.success).length
  
  console.log(`\nTotal: ${results.length} | Success: ${successful} | Failed: ${failed}`)
  
  if (failed > 0) {
    console.log('\nFAILED QUERIES:')
    results.filter(r => !r.success).forEach(r => {
      console.log(`  [${r.index}] ${r.query}`)
      console.log(`      Error: ${r.error}`)
    })
  }
  
  // Save results to file
  const fs = require('fs')
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `test-results-${timestamp}.json`
  fs.writeFileSync(filename, JSON.stringify(results, null, 2))
  console.log(`\n✓ Results saved to: ${filename}`)
  
  return results
}

runTests().catch(console.error)
