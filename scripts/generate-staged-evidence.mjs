import { StagedEvidenceGenerator } from '../lib/services/staged-evidence-generator.js'

console.log('🚀 Generating Staged Evidence Files for All Insights\n')
console.log('This will create evidence_transactions.csv and pivot tables in evidence-staging/\n')
console.log('═'.repeat(80))

const generator = new StagedEvidenceGenerator()

try {
  const results = await generator.generateAllEvidence()
  
  console.log('\n' + '═'.repeat(80))
  console.log(`\n✅ Complete! Generated evidence for ${results.length} insights`)
  console.log(`\n📂 Review files in: evidence-staging/`)
  console.log(`📊 Summary report: evidence-staging/VALIDATION_SUMMARY.md\n`)
  
  // Show quick summary
  const validCount = results.filter(r => r.validationReport.isValid).length
  const invalidCount = results.length - validCount
  
  console.log(`✅ Valid (within ±2%): ${validCount}`)
  console.log(`❌ Needs Review: ${invalidCount}\n`)
  
  if (invalidCount > 0) {
    console.log('⚠️  Review insights with variance >2% before approval\n')
  }
  
  process.exit(0)
} catch (error) {
  console.error('\n❌ Error:', error)
  process.exit(1)
}
