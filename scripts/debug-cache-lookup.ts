/**
 * Debug cache lookup for problematic queries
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
  'Analyze supplier diversity by commodity',
  'Show supplier consolidation opportunities',
  'What are our top spending categories?'
]

async function debugCacheLookup() {
  console.log('🔍 Debugging cache lookup for problematic queries\n')
  
  const client = await pool.connect()
  
  try {
    for (const query of TEST_QUERIES) {
      console.log(`\n📋 Testing: "${query}"`)
      console.log('=' .repeat(80))
      
      const hash = generateQueryHash(query, 'quick')
      console.log(`Generated hash: ${hash}`)
      
      const result = await client.query(
        'SELECT * FROM query_cache WHERE query_hash = $1',
        [hash]
      )
      
      if (result.rows.length > 0) {
        console.log('✅ FOUND IN CACHE')
        const responseData = result.rows[0].response_data
        console.log(`Response preview: ${responseData.content?.substring(0, 200)}...`)
      } else {
        console.log('❌ NOT IN CACHE')
        
        // Try fuzzy match
        const fuzzyResult = await client.query(
          `SELECT query_text, query_hash 
           FROM query_cache 
           WHERE LOWER(query_text) LIKE LOWER($1)
           LIMIT 5`,
          [`%${query}%`]
        )
        
        if (fuzzyResult.rows.length > 0) {
          console.log('\n🔍 Similar queries in cache:')
          fuzzyResult.rows.forEach(row => {
            console.log(`  - "${row.query_text}"`)
            console.log(`    Hash: ${row.query_hash}`)
          })
        } else {
          console.log('\n🔍 No similar queries found in cache')
        }
      }
    }
    
    // Show all cached queries for Quick mode
    console.log('\n\n📊 All Quick mode cached queries:')
    console.log('=' .repeat(80))
    const allQueries = await client.query(
      `SELECT query_text 
       FROM query_cache 
       WHERE model_used = 'corrected-report'
       ORDER BY query_text`
    )
    allQueries.rows.forEach((row, idx) => {
      console.log(`${idx + 1}. ${row.query_text}`)
    })
    
  } finally {
    client.release()
    await pool.end()
  }
}

debugCacheLookup()
