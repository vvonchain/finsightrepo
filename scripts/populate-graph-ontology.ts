#!/usr/bin/env ts-node
/**
 * Populate Complete Graph Ontology with 7-Dimension Hierarchy
 * 
 * This script populates the entity_relationships table with:
 * 1. Entity → Cost Group → FIM Account → Cost Center → Account → Commodity → Supplier
 * 2. Dimensional metadata (strength, frequency, total_amount)
 * 3. Embeddings for semantic search
 */

import { PGEntityRelationships } from '../lib/graph/pg-entity-relationships'

async function main() {
  try {
    console.log('🚀 Starting complete graph ontology population...\n')
    console.log('=' .repeat(70))
    
    // Step 1: Setup table structure
    console.log('\n📊 Step 1: Creating entity_relationships table...')
    await PGEntityRelationships.setupTable()
    console.log('✅ Table created successfully')
    
    // Step 2: Sync legacy relationships (for backward compatibility)
    console.log('\n📊 Step 2: Syncing legacy relationships...')
    const baanCount = await PGEntityRelationships.syncFromBaanData()
    console.log(`  ✓ Baan: ${baanCount} supplier-commodity relationships`)
    
    const coupaCount = await PGEntityRelationships.syncFromCoupaData()
    console.log(`  ✓ Coupa: ${coupaCount} account-costcenter relationships`)
    
    // Step 3: Sync all 6 hierarchical relationships from fact_full_hierarchy
    console.log('\n📊 Step 3: Building complete 7-dimension hierarchy...')
    const hierarchyStats = await PGEntityRelationships.syncAllHierarchicalRelationships()
    
    console.log('\n✅ Hierarchical relationships synced:')
    console.log(`  • Entity → Cost Group:        ${hierarchyStats.entity_costgroup.toLocaleString()} relationships`)
    console.log(`  • Cost Group → FIM Account:   ${hierarchyStats.costgroup_fimaccount.toLocaleString()} relationships`)
    console.log(`  • FIM Account → Cost Center:  ${hierarchyStats.fimaccount_costcenter.toLocaleString()} relationships`)
    console.log(`  • Cost Center → GL Account:   ${hierarchyStats.costcenter_account.toLocaleString()} relationships`)
    console.log(`  • GL Account → Commodity:     ${hierarchyStats.account_commodity.toLocaleString()} relationships`)
    console.log(`  • Commodity → Supplier:       ${hierarchyStats.commodity_supplier.toLocaleString()} relationships`)
    console.log(`  • Total hierarchical:         ${hierarchyStats.total.toLocaleString()} relationships`)
    
    // Step 4: Generate embeddings for semantic search
    console.log('\n📊 Step 4: Generating embeddings for semantic search...')
    console.log('   (This may take several minutes depending on the number of relationships)')
    const embeddingCount = await PGEntityRelationships.generateEmbeddings()
    console.log(`✅ Generated ${embeddingCount.toLocaleString()} embeddings`)
    
    // Step 5: Get final statistics
    console.log('\n📊 Step 5: Gathering statistics...')
    const stats = await PGEntityRelationships.getRelationshipStats()
    
    const totalRelationships = baanCount + coupaCount + hierarchyStats.total
    
    console.log('\n' + '=' .repeat(70))
    console.log('\n🎉 Complete graph ontology setup successful!')
    console.log('\n📈 Final Statistics:')
    console.log(`  Total relationships: ${totalRelationships.toLocaleString()}`)
    console.log(`  Embeddings generated: ${embeddingCount.toLocaleString()}`)
    
    console.log('\n📊 Breakdown by type:')
    stats.forEach(stat => {
      const amount = Number(stat.total_amount).toLocaleString('en-US', { 
        style: 'currency', 
        currency: 'USD',
        maximumFractionDigits: 0
      })
      console.log(`  • ${stat.relationship_type.padEnd(25)}: ${String(stat.count).padStart(6)} relationships (${amount})`)
    })
    
    console.log('\n✅ Graph Query Capabilities Enabled:')
    console.log('  1. Find commodities rolling up to a cost group')
    console.log('  2. Find hierarchy path from entity to supplier')
    console.log('  3. Find all suppliers linked to FIM Account')
    console.log('  4. Find child entities at any hierarchy level')
    console.log('  5. Semantic search across all relationships')
    
    console.log('\n' + '=' .repeat(70))
    console.log('\n✅ Script completed successfully!')
    
    process.exit(0)
  } catch (error) {
    console.error('\n❌ Error populating graph ontology:', error)
    if (error instanceof Error) {
      console.error('Stack trace:', error.stack)
    }
    process.exit(1)
  }
}

main()
