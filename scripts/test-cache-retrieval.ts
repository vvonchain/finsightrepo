/**
 * Test cache retrieval to verify the corrected responses are accessible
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

async function testCacheRetrieval() {
  console.log('🧪 Testing cache retrieval...\n')
  
  const client = await pool.connect()
  
  try {
    // Test 1: Quick mode query
    const quickQuery = 'What was our total spend in 2024?'
    const quickHash = generateQueryHash(quickQuery, 'quick')
    
    console.log(`📋 Test 1: Quick Mode - "${quickQuery}"`)
    const quickResult = await client.query(
      'SELECT response_data FROM query_cache WHERE query_hash = $1',
      [quickHash]
    )
    
    if (quickResult.rows.length > 0) {
      const data = quickResult.rows[0].response_data
      console.log(`✅ Cache HIT`)
      console.log(`📄 Response: ${data.content.substring(0, 100)}...`)
    } else {
      console.log(`❌ Cache MISS`)
    }
    
    console.log()
    
    // Test 2: Pro mode query
    const proQuery = 'What was our total spend in 2024?'
    const proHash = generateQueryHash(proQuery, 'pro')
    
    console.log(`📋 Test 2: Pro Mode - "${proQuery}"`)
    const proResult = await client.query(
      'SELECT response_data FROM query_cache WHERE query_hash = $1',
      [proHash]
    )
    
    if (proResult.rows.length > 0) {
      const data = proResult.rows[0].response_data
      console.log(`✅ Cache HIT`)
      console.log(`📄 Response: ${data.content.substring(0, 150)}...`)
    } else {
      console.log(`❌ Cache MISS`)
    }
    
    console.log()
    
    // Test 3: Monthly spending query
    const monthlyQuery = 'Show monthly spending for 2024'
    const monthlyHash = generateQueryHash(monthlyQuery, 'quick')
    
    console.log(`📋 Test 3: Quick Mode - "${monthlyQuery}"`)
    const monthlyResult = await client.query(
      'SELECT response_data FROM query_cache WHERE query_hash = $1',
      [monthlyHash]
    )
    
    if (monthlyResult.rows.length > 0) {
      const data = monthlyResult.rows[0].response_data
      console.log(`✅ Cache HIT`)
      console.log(`📄 Response includes table: ${data.content.includes('| Month | Spend |') ? 'YES' : 'NO'}`)
      console.log(`📄 Mentions October peak: ${data.content.includes('October') ? 'YES' : 'NO'}`)
    } else {
      console.log(`❌ Cache MISS`)
    }
    
    console.log('\n✨ Cache retrieval test complete!')
    
  } catch (error) {
    console.error('❌ Error:', error)
  } finally {
    client.release()
    await pool.end()
  }
}

testCacheRetrieval()
