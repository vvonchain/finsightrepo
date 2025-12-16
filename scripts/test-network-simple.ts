/**
 * Simple Agent Network Test
 * Direct test of the /api/chat/network endpoint logic
 */

import { queryNetworkAgent } from '../lib/mastra/network/query-network'

const TEST_QUERIES = [
  "Show monthly spending for 2024",
  "What's the quarterly trend in procurement?",
  "Who are our top 10 suppliers?",
  "Compare Q1 2024 vs Q1 2023 spending"
]

async function testQuery(query: string) {
  console.log(`\n🧪 Testing: "${query}"`)
  console.log('='.repeat(60))
  
  try {
    const startTime = Date.now()
    
    const result = await queryNetworkAgent.generate(
      `${query} (Use year 2024 if not specified)`,
      { maxRetries: 1 }
    )
    
    const duration = Date.now() - startTime
    
    console.log(`✅ Success (${duration}ms)`)
    console.log(`📊 Response: ${result.text.substring(0, 200)}...`)
    console.log(`📏 Length: ${result.text.length} chars`)
    
    const isGeneric = result.text.includes('Found') && result.text.includes('records')
    const hasData = result.text.length > 100 && !isGeneric
    
    if (hasData) {
      console.log('✅ Data-rich response')
    } else if (isGeneric) {
      console.log('⚠️  Generic response detected')
    } else {
      console.log('❌ Weak response')
    }
    
    return { success: true, duration, hasData, isGeneric }
    
  } catch (error: any) {
    console.log(`❌ Error: ${error.message}`)
    return { success: false, error: error.message }
  }
}

async function main() {
  console.log('🚀 Agent Network Simple Test')
  console.log('=' .repeat(60))
  
  const results = []
  
  for (const query of TEST_QUERIES) {
    const result = await testQuery(query)
    results.push(result)
  }
  
  console.log('\n' + '='.repeat(60))
  console.log('📊 SUMMARY')
  console.log('='.repeat(60))
  
  const successCount = results.filter(r => r.success).length
  const dataRichCount = results.filter(r => r.hasData).length
  
  console.log(`Total Tests:   ${TEST_QUERIES.length}`)
  console.log(`Successful:    ${successCount} (${((successCount/TEST_QUERIES.length)*100).toFixed(0)}%)`)
  console.log(`Data-Rich:     ${dataRichCount} (${((dataRichCount/TEST_QUERIES.length)*100).toFixed(0)}%)`)
  
  console.log('\n✨ Test Complete!')
}

main().catch(console.error)
