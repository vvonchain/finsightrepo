/**
 * Script to regenerate sample query cache with Gemini 3.0 Pro Preview
 * Run with: npx ts-node scripts/regenerate-sample-cache.ts
 */

import { Database } from '../lib/database'
import { SAMPLE_QUERIES, PERSONAS } from '../lib/config/sample-queries'

async function main() {
  console.log('🚀 Starting sample query cache regeneration...')
  console.log(`📊 Total combinations: ${SAMPLE_QUERIES.length} queries × ${PERSONAS.length} personas = ${SAMPLE_QUERIES.length * PERSONAS.length}`)
  
  try {
    // First, clear existing cache
    console.log('\n🧹 Clearing existing cache...')
    await Database.query(`DELETE FROM sample_query_cache`)
    console.log('✅ Cache cleared')
    
    let successCount = 0
    let failureCount = 0
    
    // Note: The actual regeneration happens via the API endpoint
    // This script just provides instructions
    console.log('\n📝 To regenerate cache:')
    console.log('1. Make sure the server is running')
    console.log('2. Login to the admin panel')
    console.log('3. Navigate to: http://localhost:5000/admin/cache-review')
    console.log('4. Click "Pre-Generate All Queries"')
    console.log('\nOR use curl:')
    console.log('curl -X POST http://localhost:5000/api/admin/pre-generate-cache \\')
    console.log('  -H "Content-Type: application/json" \\')
    console.log('  -H "Cookie: your-session-cookie" \\')
    console.log('  -d \'{"clearCache": true}\'')
    
    console.log('\n✨ Cache regeneration instructions provided')
    
  } catch (error) {
    console.error('❌ Error:', error)
    process.exit(1)
  }
}

main()
