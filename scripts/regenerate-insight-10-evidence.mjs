#!/usr/bin/env node
import { fileURLToPath } from 'url'
import { dirname } from 'path'
import path from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

async function main() {
  console.log('='.repeat(80))
  console.log('REGENERATE INSIGHT #10 EVIDENCE WITH PAYMENT PIVOTS')
  console.log('='.repeat(80))
  console.log()

  // Import the generator
  const { StagedEvidenceGenerator } = await import(path.join(__dirname, '../lib/services/staged-evidence-generator.js'))
  
  const generator = new StagedEvidenceGenerator()
  
  console.log('Generating evidence for Insight #10: Early Payment Discount Capture...\n')
  
  const result = await generator.generateEvidenceForInsight(10)
  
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
