// TODO: Consolidation - StagedEvidenceGenerator service removed

async function main() {
  console.log('='.repeat(80))
  console.log('REGENERATE INSIGHT #10 EVIDENCE WITH PAYMENT PIVOTS')
  console.log('='.repeat(80))
  console.log()

  // TODO: Consolidation - service removed
  // const generator = new StagedEvidenceGenerator()
  
  console.log('Generating evidence for Insight #10: Early Payment Discount Capture...\n')
  
  throw new Error('StagedEvidenceGenerator service removed during consolidation')
  // const result = await generator.generateEvidenceForInsight(10)
  
  console.log('\n' + '='.repeat(80))
  console.log('GENERATION COMPLETE')
  console.log('='.repeat(80))
  console.log()
  console.log(`Output Directory: ${result.outputDir}`)
  console.log(`Evidence File: ${result.evidenceFile}`)
  console.log(`Pivot Files:`)
  result.pivotFiles.forEach(file => console.log(`  - ${file}`))
  console.log()
  console.log(`Baseline: $${result.validationReport.annualizedBaseline.toLocaleString()}`)
  console.log(`Evidence Total: $${result.validationReport.evidenceTotal.toLocaleString()}`)
  console.log(`Variance: ${result.validationReport.variancePercent.toFixed(2)}%`)
  console.log(`Status: ${result.validationReport.isValid ? '✅ VALID' : '❌ INVALID'}`)
  console.log()
}

main().catch(console.error)
