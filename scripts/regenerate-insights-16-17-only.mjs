import { StagedEvidenceGenerator } from '../lib/services/staged-evidence-generator.js'
import fs from 'fs'
import path from 'path'

console.log('=' .repeat(80))
console.log('REGENERATING EVIDENCE FOR INSIGHTS #16 AND #17')
console.log('='.repeat(80))

const generator = new StagedEvidenceGenerator()

try {
  // Regenerate Insight #16
  console.log('\n\n🔄 REGENERATING INSIGHT #16...\n')
  const result16 = await generator.generateEvidenceForInsight(16)
  
  console.log('\n📊 INSIGHT #16 RESULTS:')
  console.log('='.repeat(80))
  console.log(`Title: ${result16.insightTitle}`)
  console.log(`Baseline: $${result16.validationReport.annualizedBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`Evidence Total: $${result16.validationReport.evidenceTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`Variance: $${result16.validationReport.variance.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${result16.validationReport.variancePercent.toFixed(2)}%)`)
  console.log(`Valid: ${result16.validationReport.isValid ? '✅ YES' : '❌ NO'}`)
  console.log(`Records: ${result16.validationReport.recordCount.toLocaleString()}`)
  console.log(`Output Directory: ${result16.outputDir}`)
  console.log('='.repeat(80))
  
  // Regenerate Insight #17
  console.log('\n\n🔄 REGENERATING INSIGHT #17...\n')
  const result17 = await generator.generateEvidenceForInsight(17)
  
  console.log('\n📊 INSIGHT #17 RESULTS:')
  console.log('='.repeat(80))
  console.log(`Title: ${result17.insightTitle}`)
  console.log(`Baseline: $${result17.validationReport.annualizedBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`Evidence Total: $${result17.validationReport.evidenceTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
  console.log(`Variance: $${result17.validationReport.variance.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${result17.validationReport.variancePercent.toFixed(2)}%)`)
  console.log(`Valid: ${result17.validationReport.isValid ? '✅ YES' : '❌ NO'}`)
  console.log(`Records: ${result17.validationReport.recordCount.toLocaleString()}`)
  console.log(`Output Directory: ${result17.outputDir}`)
  console.log('='.repeat(80))
  
  // Summary
  console.log('\n\n📋 SUMMARY')
  console.log('='.repeat(80))
  console.log(`✅ Insight #16: ${result16.validationReport.isValid ? 'PASSED' : 'FAILED'} (${result16.validationReport.variancePercent.toFixed(2)}% variance)`)
  console.log(`✅ Insight #17: ${result17.validationReport.isValid ? 'PASSED' : 'FAILED'} (${result17.validationReport.variancePercent.toFixed(2)}% variance)`)
  console.log('='.repeat(80))
  
  // Check all 4 insights variance
  console.log('\n\n🔍 CHECKING ALL 4 INSIGHTS VARIANCE...\n')
  
  console.log('📊 VARIANCE STATUS FOR ALL 4 INSIGHTS:')
  console.log('='.repeat(80))
  
  const insightsToCheck = [6, 15, 16, 17]
  
  for (const insightId of insightsToCheck) {
    // Find the evidence staging directory for this insight
    const stagingDir = 'evidence-staging'
    const dirs = fs.readdirSync(stagingDir)
    const insightDir = dirs.find(d => d.startsWith(`insight_${insightId}_`))
    
    if (insightDir) {
      const reportPath = path.join(stagingDir, insightDir, 'validation_report.json')
      
      if (fs.existsSync(reportPath)) {
        const reportData = JSON.parse(fs.readFileSync(reportPath, 'utf8'))
        const status = Math.abs(reportData.variancePercent) < 5 ? '✅' : '❌'
        console.log(`${status} Insight #${insightId}: ${reportData.insightTitle}`)
        console.log(`   Baseline: $${reportData.annualizedBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
        console.log(`   Evidence: $${reportData.evidenceTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
        console.log(`   Variance: ${reportData.variancePercent.toFixed(2)}%`)
        console.log()
      } else {
        console.log(`⚠️  Insight #${insightId}: No validation report found`)
      }
    } else {
      console.log(`⚠️  Insight #${insightId}: No evidence directory found`)
    }
  }
  
  console.log('='.repeat(80))
  console.log('\n✅ REGENERATION COMPLETE!\n')
  
  process.exit(0)
} catch (error) {
  console.error('\n❌ ERROR:', error)
  process.exit(1)
}
