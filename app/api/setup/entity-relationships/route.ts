import { NextResponse } from 'next/server'
import { PGEntityRelationships } from '@/lib/graph/pg-entity-relationships'

export async function POST() {
  try {
    console.log('🚀 Setting up complete graph ontology with 7 hierarchical dimensions...\n')
    
    // Step 1: Setup table structure
    console.log('📊 Step 1: Creating entity_relationships table...')
    await PGEntityRelationships.setupTable()
    console.log('✅ Table created successfully\n')
    
    // Step 2: Sync legacy relationships (for backward compatibility)
    console.log('📊 Step 2: Syncing legacy relationships...')
    const baanCount = await PGEntityRelationships.syncFromBaanData()
    console.log(`  ✓ Baan: ${baanCount} supplier-commodity relationships`)
    
    const coupaCount = await PGEntityRelationships.syncFromCoupaData()
    console.log(`  ✓ Coupa: ${coupaCount} account-costcenter relationships\n`)
    
    // Step 3: Sync all 6 hierarchical relationships from fact_full_hierarchy
    console.log('📊 Step 3: Building complete 7-dimension hierarchy...')
    const hierarchyStats = await PGEntityRelationships.syncAllHierarchicalRelationships()
    console.log('\n✅ Hierarchical relationships synced:\n')
    console.log(`  • Entity → Cost Group:        ${hierarchyStats.entity_costgroup} relationships`)
    console.log(`  • Cost Group → FIM Account:   ${hierarchyStats.costgroup_fimaccount} relationships`)
    console.log(`  • FIM Account → Cost Center:  ${hierarchyStats.fimaccount_costcenter} relationships`)
    console.log(`  • Cost Center → GL Account:   ${hierarchyStats.costcenter_account} relationships`)
    console.log(`  • GL Account → Commodity:     ${hierarchyStats.account_commodity} relationships`)
    console.log(`  • Commodity → Supplier:       ${hierarchyStats.commodity_supplier} relationships`)
    console.log(`  • Total hierarchical:         ${hierarchyStats.total} relationships\n`)
    
    // Step 4: Generate embeddings for semantic search
    console.log('📊 Step 4: Generating embeddings for semantic search...')
    const embeddingCount = await PGEntityRelationships.generateEmbeddings()
    console.log(`✅ Generated ${embeddingCount} embeddings\n`)
    
    // Step 5: Get final statistics
    console.log('📊 Step 5: Gathering statistics...')
    const stats = await PGEntityRelationships.getRelationshipStats()
    
    const totalRelationships = baanCount + coupaCount + hierarchyStats.total
    
    console.log('\n🎉 Complete graph ontology setup successful!\n')
    console.log('=' .repeat(70))
    console.log('\n📈 Final Statistics:')
    console.log(`  Total relationships: ${totalRelationships}`)
    console.log(`  Embeddings generated: ${embeddingCount}`)
    console.log('\n📊 Breakdown by type:')
    stats.forEach(stat => {
      console.log(`  • ${stat.relationship_type}: ${stat.count} (${Number(stat.total_amount).toLocaleString('en-US', { style: 'currency', currency: 'USD' })})`)
    })
    console.log('\n' + '=' .repeat(70))
    
    return NextResponse.json({
      success: true,
      message: 'Complete graph ontology with 7 dimensions successfully created',
      stats: {
        legacy: {
          baan_relationships: baanCount,
          coupa_relationships: coupaCount,
        },
        hierarchical: {
          entity_costgroup: hierarchyStats.entity_costgroup,
          costgroup_fimaccount: hierarchyStats.costgroup_fimaccount,
          fimaccount_costcenter: hierarchyStats.fimaccount_costcenter,
          costcenter_account: hierarchyStats.costcenter_account,
          account_commodity: hierarchyStats.account_commodity,
          commodity_supplier: hierarchyStats.commodity_supplier,
          total: hierarchyStats.total
        },
        embeddings_generated: embeddingCount,
        total_relationships: totalRelationships,
        breakdown_by_type: stats
      },
      capabilities: {
        graph_queries: [
          'Find commodities rolling up to a cost group',
          'Find hierarchy path from entity to supplier',
          'Find all suppliers linked to FIM Account',
          'Find child entities at any hierarchy level',
          'Semantic search across all relationships'
        ]
      }
    })
  } catch (error) {
    console.error('❌ Entity relationships setup failed:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    }, { status: 500 })
  }
}
