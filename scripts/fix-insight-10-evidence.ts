// TODO: Consolidation - StagedEvidenceGenerator service removed

async function regenerateInsight10Evidence() {
  console.log('=== Regenerating Evidence for Insight #10 ===\n')
  
  // TODO: Consolidation - service removed
  // const generator = new StagedEvidenceGenerator()
  
  try {
    throw new Error('StagedEvidenceGenerator service removed during consolidation')
    // const result = await generator.generateEvidenceForInsight(10)
    
    console.log('\n=== REGENERATION COMPLETE ===')
    console.log(`Output Directory: ${result.outputDir}`)
    console.log(`Evidence File: ${result.evidenceFile}`)
    console.log(`Pivot Files: ${result.pivotFiles.length}`)
    console.log('\n=== VALIDATION REPORT ===')
    console.log(JSON.stringify(result.validationReport, null, 2))
    
    const variance = result.validationReport.variancePercent
    if (Math.abs(variance) <= 5) {
      console.log(`\n✅ SUCCESS: Variance is ${variance.toFixed(2)}% (within ±5% tolerance)`)
    } else {
      console.log(`\n⚠️ WARNING: Variance is ${variance.toFixed(2)}% (exceeds ±5% tolerance)`)
      console.log('\nAdjustment needed:')
      console.log(`Current baseline: $${result.validationReport.annualizedBaseline.toLocaleString()}`)
      console.log(`Evidence total: $${result.validationReport.evidenceTotal.toLocaleString()}`)
      console.log(`Suggested baseline adjustment: $${result.validationReport.evidenceTotal.toLocaleString()}`)
    }
    
    process.exit(0)
  } catch (error) {
    console.error('Error regenerating evidence:', error)
    process.exit(1)
  }
}

regenerateInsight10Evidence()
