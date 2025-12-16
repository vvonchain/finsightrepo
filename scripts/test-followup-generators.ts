#!/usr/bin/env ts-node
/**
 * Test script for followup query generators
 * Run with: npx ts-node scripts/test-followup-generators.ts
 */

import { generateProFollowups } from '../lib/services/pro-followup-generator'
import { generateInsightFollowups } from '../lib/services/insight-followup-generator'

// Mock data for Pro mode testing
const mockSupplierData = [
  { supplier: 'FASTENAL', total_spend: 1250000, entity: 'LEAsheville' },
  { supplier: 'GRAINGER', total_spend: 980000, entity: 'LEAsheville' },
  { supplier: 'McMaster-Carr', total_spend: 750000, entity: 'Asheville Facility' },
  { supplier: 'ULINE', total_spend: 520000, entity: 'LEAsheville' },
  { supplier: 'MSC Industrial', total_spend: 450000, entity: 'Buncombe TIF' }
]

// Mock insight context for Insight mode testing
const mockInsightContext = {
  insight: {
    id: 123,
    title: 'Professional Services Consolidation Opportunity',
    category: 'Supplier Consolidation',
    savings_amount: 450000,
    annualized_baseline: 2500000
  },
  evidenceQuery: {
    filters: {
      commodities: ['Professional Services'],
      fiscal_years: [2023, 2024],
      suppliers: null
    },
    source_table: 'baanspending'
  },
  evidenceFiles: [
    { filename: 'evidence_123_transactions.csv', size: 1024000 }
  ],
  metadata: {
    has_evidence_sql: true,
    evidence_file_count: 1,
    source_table: 'baanspending'
  }
}

async function testProFollowupGenerator() {
  console.log('\n🧪 Testing Pro Mode Followup Generator...\n')
  
  try {
    const result = await generateProFollowups(
      'Show top 5 suppliers by spending',
      mockSupplierData
    )
    
    console.log('✅ Pro Mode Results:')
    console.log(`   Execution Time: ${result.executionTime}ms`)
    console.log(`   Queries Generated: ${result.queries.length}\n`)
    
    result.queries.forEach((q, idx) => {
      console.log(`   ${idx + 1}. [${q.category}] ${q.query}`)
      console.log(`      → ${q.rationale}\n`)
    })
    
    // Validation
    const hasEntitySpecificQueries = result.queries.some(q => 
      q.query.includes('FASTENAL') || 
      q.query.includes('GRAINGER') || 
      q.query.includes('McMaster')
    )
    
    if (hasEntitySpecificQueries) {
      console.log('✅ PASS: Contains entity-specific queries')
    } else {
      console.log('❌ FAIL: Queries are too generic, should reference actual suppliers')
    }
    
  } catch (error) {
    console.error('❌ Pro Mode Test Failed:', error)
  }
}

async function testInsightFollowupGenerator() {
  console.log('\n🧪 Testing Insight Mode Followup Generator...\n')
  
  try {
    const result = generateInsightFollowups(mockInsightContext)
    
    console.log('✅ Insight Mode Results:')
    console.log(`   Queries Generated: ${result.length}\n`)
    
    result.forEach((q, idx) => {
      console.log(`   ${idx + 1}. [${q.category}] ${q.query}`)
      console.log(`      → ${q.description}\n`)
    })
    
    // Validation
    const hasEvidenceQueries = result.some(q => 
      q.category === 'evidence' || 
      q.query.toLowerCase().includes('evidence')
    )
    
    const hasValidationQueries = result.some(q => 
      q.category === 'validation' || 
      q.query.toLowerCase().includes('baseline')
    )
    
    if (hasEvidenceQueries && hasValidationQueries) {
      console.log('✅ PASS: Contains evidence and validation queries')
    } else {
      console.log('❌ FAIL: Missing evidence or validation queries')
    }
    
  } catch (error) {
    console.error('❌ Insight Mode Test Failed:', error)
  }
}

async function runTests() {
  console.log('🚀 FinSight Followup Generator Test Suite\n')
  console.log('=' .repeat(60))
  
  await testProFollowupGenerator()
  
  console.log('\n' + '='.repeat(60))
  
  testInsightFollowupGenerator()
  
  console.log('\n' + '='.repeat(60))
  console.log('\n✨ Test Suite Complete!\n')
}

runTests()
