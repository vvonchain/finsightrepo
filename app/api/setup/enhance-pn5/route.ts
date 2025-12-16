import { NextResponse } from 'next/server'
import { SchemaEnhancer } from '@/lib/setup/enhance-schema'
import { OntologySeeder } from '@/lib/setup/seed-ontology'
import { HierarchyGenerator } from '@/lib/setup/generate-hierarchies'
import { FuzzyPatternSeeder } from '@/lib/setup/seed-fuzzy-patterns'

/**
 * API Endpoint to run Phase 1 & 2 enhancements
 * 
 * POST /api/setup/enhance-pn5
 * 
 * Runs:
 * - Phase 1.1-1.3: Schema enhancements
 * - Phase 2.1-2.3: Ontology, hierarchy, and fuzzy pattern seeding with embeddings
 */
export async function POST() {
  try {
    console.log('\n' + '='.repeat(80))
    console.log('🚀 PN5 SEMANTIC LAYER ENHANCEMENT')
    console.log('='.repeat(80) + '\n')
    
    const startTime = Date.now()
    const results = {
      phase1: { status: 'pending', duration: 0 },
      phase2_ontology: { status: 'pending', duration: 0 },
      phase2_hierarchy: { status: 'pending', duration: 0 },
      phase2_fuzzy: { status: 'pending', duration: 0 },
    }
    
    // Phase 1: Schema Enhancement
    try {
      const phase1Start = Date.now()
      console.log('📊 PHASE 1: DATABASE SCHEMA ENHANCEMENT')
      console.log('-'.repeat(80))
      
      await SchemaEnhancer.enhanceAll()
      
      results.phase1.status = 'completed'
      results.phase1.duration = Date.now() - phase1Start
      console.log(`✅ Phase 1 completed in ${results.phase1.duration}ms\n`)
    } catch (error) {
      results.phase1.status = 'failed'
      console.error('❌ Phase 1 failed:', error)
      throw error
    }
    
    // Phase 2.1: Ontology Seeding
    try {
      const phase2_1Start = Date.now()
      console.log('📚 PHASE 2.1: SEMANTIC ONTOLOGY SEEDING')
      console.log('-'.repeat(80))
      
      await OntologySeeder.seedOntology()
      
      results.phase2_ontology.status = 'completed'
      results.phase2_ontology.duration = Date.now() - phase2_1Start
      console.log(`✅ Phase 2.1 completed in ${results.phase2_ontology.duration}ms\n`)
    } catch (error) {
      results.phase2_ontology.status = 'failed'
      console.error('❌ Phase 2.1 failed:', error)
      throw error
    }
    
    // Phase 2.2: Hierarchy Generation
    try {
      const phase2_2Start = Date.now()
      console.log('🌳 PHASE 2.2: HIERARCHY PATH GENERATION')
      console.log('-'.repeat(80))
      
      await HierarchyGenerator.generateAll()
      
      results.phase2_hierarchy.status = 'completed'
      results.phase2_hierarchy.duration = Date.now() - phase2_2Start
      console.log(`✅ Phase 2.2 completed in ${results.phase2_hierarchy.duration}ms\n`)
    } catch (error) {
      results.phase2_hierarchy.status = 'failed'
      console.error('❌ Phase 2.2 failed:', error)
      throw error
    }
    
    // Phase 2.3: Fuzzy Pattern Seeding
    try {
      const phase2_3Start = Date.now()
      console.log('🔍 PHASE 2.3: FUZZY MATCH PATTERN SEEDING')
      console.log('-'.repeat(80))
      
      await FuzzyPatternSeeder.seedPatterns()
      
      results.phase2_fuzzy.status = 'completed'
      results.phase2_fuzzy.duration = Date.now() - phase2_3Start
      console.log(`✅ Phase 2.3 completed in ${results.phase2_fuzzy.duration}ms\n`)
    } catch (error) {
      results.phase2_fuzzy.status = 'failed'
      console.error('❌ Phase 2.3 failed:', error)
      throw error
    }
    
    const totalDuration = Date.now() - startTime
    
    console.log('='.repeat(80))
    console.log('🎉 PN5 SEMANTIC LAYER ENHANCEMENT COMPLETE!')
    console.log('='.repeat(80))
    console.log(`\n📊 Summary:`)
    console.log(`  Total Duration: ${totalDuration}ms (${(totalDuration / 1000).toFixed(2)}s)`)
    console.log(`  Phase 1: ${results.phase1.status} (${results.phase1.duration}ms)`)
    console.log(`  Phase 2.1: ${results.phase2_ontology.status} (${results.phase2_ontology.duration}ms)`)
    console.log(`  Phase 2.2: ${results.phase2_hierarchy.status} (${results.phase2_hierarchy.duration}ms)`)
    console.log(`  Phase 2.3: ${results.phase2_fuzzy.status} (${results.phase2_fuzzy.duration}ms)\n`)
    
    return NextResponse.json({
      success: true,
      message: 'PN5 semantic layer enhancement completed successfully',
      results,
      totalDuration
    })
    
  } catch (error) {
    console.error('\n❌ PN5 Enhancement Failed:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: 'Enhancement failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
