/**
 * Test the 3 previously problematic queries
 */

import { createHash } from 'crypto'
import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

function generateQueryHash(queryText: string, persona: string): string {
  const normalized = `${queryText.toLowerCase().trim()}|${persona}`
  return createHash('sha256').update(normalized).digest('hex')
}

const TEST_QUERIES = [
  {
    query: 'Analyze supplier diversity by commodity',
    persona: 'quick',
    expectedContent: 'Product Services'
  },
  {
    query: 'Show supplier consolidation opportunities',
    persona: 'quick',
    expectedContent: 'Consolidation'
  },
  {
    query: 'What are our top spending categories?',
    persona: 'quick',
    expectedContent: 'Professional Services'
  }
]

async function testQueries() {
  console.log('🧪 Testing 3 previously problematic queries\n')
  
  const client = await pool.connect()
  
  try {
    let passCount = 0
    let failCount = 0
    
    for (const { query, persona, expectedContent } of TEST_QUERIES) {
      console.log(`\n📋 Test: "${query}"`)
      console.log('=' .repeat(80))
      
      const hash = generateQueryHash(query, persona)
      const result = await client.query(
        'SELECT * FROM query_cache WHERE query_hash = $1',
        [hash]
      )
      
      if (result.rows.length > 0) {
        const responseData = result.rows[0].response_data
        const content = responseData.content || ''
        
        if (content.length > 0 && content.includes(expectedContent)) {
          console.log(`✅ PASS - Found cached response`)
          console.log(`   Expected content: "${expectedContent}" ✓`)
          console.log(`   Response preview: ${content.substring(0, 150)}...`)
          passCount++
        } else if (content.length === 0) {
          console.log(`❌ FAIL - Empty response`)
          failCount++
        } else {
          console.log(`❌ FAIL - Missing expected content "${expectedContent}"`)
          console.log(`   Response preview: ${content.substring(0, 200)}...`)
          failCount++
        }
      } else {
        console.log(`❌ FAIL - Not in cache`)
        failCount++
      }
    }
    
    console.log('\n\n📊 Test Results:')
    console.log(`   ✅ Pass: ${passCount}/3`)
    console.log(`   ❌ Fail: ${failCount}/3`)
    
    if (passCount === 3) {
      console.log('\n🎉 All 3 queries are now working correctly!')
    } else {
      console.log('\n⚠️  Some queries still have issues')
    }
    
  } finally {
    client.release()
    await pool.end()
  }
}

testQueries()
