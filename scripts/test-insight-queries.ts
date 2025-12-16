/**
 * Test Chat Endpoint with Insight-Related Queries
 * Run with: npx tsx scripts/test-insight-queries.ts
 */

const INSIGHT_QUERIES = [
  "Tell me about insight #1 - Professional Services Rationalization",
  "What are the key findings for the Equipment Rental optimization insight?",
  "Summarize the R&D Process Streamlining insight",
  "Which insights have the highest savings potential?",
  "What are the top 5 cost savings opportunities?",
  "Show me insights with savings over $200K",
  "What insights are related to Manufacturing Overhead?",
  "List all vendor consolidation opportunities",
  "Show insights for LEAsheville entity",
  "What are the quick wins I can implement this quarter?",
  "Which insights have the highest confidence scores?",
  "What governance improvements are recommended?"
]

async function testQuery(query: string, index: number): Promise<{ query: string; success: boolean; summary: string }> {
  const conversationId = `test-insight-${Date.now()}-${index}`
  
  try {
    const response = await fetch('http://localhost:5000/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: query,
        conversationId,
        persona: 'pro'
      })
    })
    
    if (!response.ok) {
      return {
        query,
        success: false,
        summary: `HTTP ${response.status}: ${response.statusText}`
      }
    }
    
    const reader = response.body?.getReader()
    if (!reader) {
      return { query, success: false, summary: 'No response body' }
    }
    
    let fullContent = ''
    const decoder = new TextDecoder()
    
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      fullContent += decoder.decode(value, { stream: true })
    }
    
    const lines = fullContent.split('\n')
    let hasData = false
    let hasText = false
    let recordCount = 0
    let textLength = 0
    
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const jsonStr = line.substring(6).trim()
          if (jsonStr && jsonStr !== '[DONE]') {
            const parsed = JSON.parse(jsonStr)
            
            if (parsed.type === 'data') {
              hasData = true
              recordCount = parsed.recordCount || 0
            }
            
            if (parsed.type === 'text') {
              hasText = true
              textLength += (parsed.content || '').length
            }
            
            if (parsed.type === 'response') {
              hasText = true
              textLength += (parsed.content || '').length
            }
          }
        } catch (e) {
          // Ignore parse errors
        }
      }
    }
    
    const isSuccess = hasData || hasText || textLength > 50
    
    return {
      query,
      success: isSuccess,
      summary: isSuccess 
        ? `Data: ${hasData ? 'yes' : 'no'}, Records: ${recordCount}, Text: ${textLength} chars`
        : `No meaningful response (data: ${hasData}, text: ${textLength})`
    }
  } catch (error: any) {
    return {
      query,
      success: false,
      summary: `Error: ${error.message}`
    }
  }
}

async function main() {
  console.log('=' .repeat(70))
  console.log('TESTING CHAT ENDPOINT WITH INSIGHT-RELATED QUERIES')
  console.log('=' .repeat(70))
  console.log('')
  
  let passed = 0
  let failed = 0
  
  for (let i = 0; i < INSIGHT_QUERIES.length; i++) {
    const query = INSIGHT_QUERIES[i]
    console.log(`\n[${i + 1}/${INSIGHT_QUERIES.length}] Testing: "${query.substring(0, 50)}..."`)
    
    const result = await testQuery(query, i)
    
    if (result.success) {
      console.log(`  ✅ PASS: ${result.summary}`)
      passed++
    } else {
      console.log(`  ❌ FAIL: ${result.summary}`)
      failed++
    }
    
    await new Promise(r => setTimeout(r, 1000))
  }
  
  console.log('\n' + '=' .repeat(70))
  console.log(`RESULTS: ${passed} passed, ${failed} failed out of ${INSIGHT_QUERIES.length} queries`)
  console.log('=' .repeat(70))
}

main().catch(console.error)
