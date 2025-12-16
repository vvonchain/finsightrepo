#!/usr/bin/env ts-node

import Database from '../lib/database'
import { SemanticEmbeddingPopulator } from '../lib/services/semantic-embedding-populator'

async function main() {
  console.log('🚀 Starting Full Semantic Embedding Population\n')
  console.log('=' .repeat(70))
  
  const startTime = Date.now()
  
  try {
    // Initialize and run population
    const populator = new SemanticEmbeddingPopulator()
    const stats = await populator.populateAllEmbeddings()
    
    const duration = ((Date.now() - startTime) / 1000).toFixed(2)
    
    console.log('\n' + '=' .repeat(70))
    console.log('✅ POPULATION COMPLETED SUCCESSFULLY')
    console.log('=' .repeat(70))
    console.log('\n📊 Final Statistics:')
    console.log(JSON.stringify(stats, null, 2))
    console.log(`\n⏱️  Total Duration: ${duration} seconds`)
    console.log(`📈 Success Rate: ${((stats.totalProcessed - stats.errors) / stats.totalProcessed * 100).toFixed(2)}%`)
    
    // Verify population
    console.log('\n' + '=' .repeat(70))
    console.log('🔍 Verifying Population...')
    console.log('=' .repeat(70))
    
    const client = await Database.getClient()
    try {
      const dimCheck = await client.query(`
        SELECT dimension_type, COUNT(*) as count 
        FROM dimension_embeddings 
        GROUP BY dimension_type
      `)
      
      const termCheck = await client.query(`
        SELECT category, COUNT(*) as count 
        FROM accounting_terminology_embeddings 
        GROUP BY category
      `)
      
      const factCheck = await client.query(`
        SELECT embedding_type, COUNT(*) as count 
        FROM fact_table_embeddings 
        GROUP BY embedding_type
      `)
      
      console.log('\n✅ Dimension Embeddings:')
      dimCheck.rows.forEach(row => {
        console.log(`   ${row.dimension_type}: ${row.count} records`)
      })
      
      console.log('\n✅ Accounting Terminology:')
      termCheck.rows.forEach(row => {
        console.log(`   ${row.category}: ${row.count} records`)
      })
      
      console.log('\n✅ Fact Table Embeddings:')
      factCheck.rows.forEach(row => {
        console.log(`   ${row.embedding_type}: ${row.count} records`)
      })
      
    } finally {
      client.release()
    }
    
    console.log('\n' + '=' .repeat(70))
    console.log('🎉 All semantic embeddings populated and verified!')
    console.log('=' .repeat(70) + '\n')
    
  } catch (error) {
    console.error('\n❌ Population failed:', error)
    throw error
  }
}

main()
  .then(() => {
    process.exit(0)
  })
  .catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
  })
