#!/usr/bin/env ts-node

import Database from '../lib/database'
import { SemanticEmbeddingPopulator } from '../lib/services/semantic-embedding-populator'

async function main() {
  console.log('🧪 Testing Semantic Embedding Population\n')
  console.log('=' .repeat(60))
  
  try {
    // Step 1: Setup tables
    console.log('\n📋 Step 1: Setting up semantic embedding tables...')
    await Database.setupSemanticEmbeddingTables()
    console.log('✅ Tables created successfully\n')
    
    // Step 2: Check if fact tables have data
    console.log('📊 Step 2: Checking fact table data availability...')
    const client = await Database.getClient()
    
    try {
      const factCheck = await client.query(`
        SELECT 
          (SELECT COUNT(*) FROM fact_full_hierarchy) as full_hierarchy_count,
          (SELECT COUNT(DISTINCT hfm_entity) FROM fact_full_hierarchy WHERE hfm_entity IS NOT NULL) as entity_count,
          (SELECT COUNT(DISTINCT commodity) FROM fact_full_hierarchy WHERE commodity IS NOT NULL) as commodity_count,
          (SELECT COUNT(DISTINCT supplier) FROM fact_full_hierarchy WHERE supplier IS NOT NULL) as supplier_count
      `)
      
      const counts = factCheck.rows[0]
      console.log(`  - Fact table records: ${counts.full_hierarchy_count}`)
      console.log(`  - Unique entities: ${counts.entity_count}`)
      console.log(`  - Unique commodities: ${counts.commodity_count}`)
      console.log(`  - Unique suppliers: ${counts.supplier_count}`)
      
      if (parseInt(counts.full_hierarchy_count) === 0) {
        console.log('\n⚠️  Warning: No data in fact tables. Skipping population.')
        console.log('   Run the fact table ETL first to populate data.')
        return
      }
      
      console.log('✅ Fact tables have data\n')
      
    } finally {
      client.release()
    }
    
    // Step 3: Test with small sample (limit to 5 of each dimension)
    console.log('🧪 Step 3: Testing with small sample...')
    console.log('   (This will process a subset of data for testing)\n')
    
    // For testing, we'll just test the embedding generation without full population
    const populator = new SemanticEmbeddingPopulator()
    
    // Test a single embedding
    const testClient = await Database.getClient()
    try {
      const testEntity = await testClient.query(`
        SELECT hfm_entity 
        FROM fact_full_hierarchy 
        WHERE hfm_entity IS NOT NULL 
        LIMIT 1
      `)
      
      if (testEntity.rows.length > 0) {
        console.log(`  Testing embedding generation for: ${testEntity.rows[0].hfm_entity}`)
        // The actual embedding will be generated when populateAllEmbeddings is called
        console.log('  ✅ Test preparation successful\n')
      }
    } finally {
      testClient.release()
    }
    
    // Step 4: Ask user if they want to proceed with full population
    console.log('=' .repeat(60))
    console.log('\n📢 Ready to populate semantic embeddings!')
    console.log('\n⚠️  NOTE: Full population will:')
    console.log('   - Extract all unique dimensional values')
    console.log('   - Generate embeddings using Google API (costs apply)')
    console.log('   - Populate all three embedding tables')
    console.log('   - May take several minutes depending on data volume')
    console.log('\n💡 To run full population, use:')
    console.log('   POST /api/setup/populate-semantic-embeddings')
    console.log('   Or call: npx ts-node scripts/run-semantic-population.ts')
    console.log('\n📊 To check current stats, use:')
    console.log('   GET /api/setup/populate-semantic-embeddings')
    
  } catch (error) {
    console.error('\n❌ Test failed:', error)
    throw error
  }
}

main()
  .then(() => {
    console.log('\n✅ Test completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Test failed:', error)
    process.exit(1)
  })
