// TODO: Consolidation - StagedEvidenceGenerator service removed
import fs from 'fs'
import path from 'path'

interface StagedEvidenceResult {
  insightId: number
  insightTitle: string
  outputDir: string
  evidenceFile: string
  pivotFiles: string[]
  validationReport: {
    insightId: number
    annualizedBaseline: number
    evidenceTotal: number
    variance: number
    variancePercent: number
    recordCount: number
    isValid: boolean
  }
}

interface InsightSummary {
  insightId: number
  insightTitle: string
  baselineTotal: number
  evidenceTotal: number
  variance: number
  variancePercent: number
  recordCount: number
  filesCreated: string[]
  status: 'PASS' | 'FAIL'
  expectedVariance?: number
}

const INSIGHTS_TO_REGENERATE = [
  { id: 6, title: 'Rush Premium & Spot-Buy Reduction', expectedVariance: -0.52 },
  { id: 15, title: 'Integrated Facilities Management', expectedVariance: -1.82 },
  { id: 16, title: 'Strategic Asset Management', expectedVariance: -4.43 },
  { id: 17, title: 'Integrated MRO & Factory Services', expectedVariance: 2.29 }
]

async function regenerateInsights() {
  console.log('='.repeat(80))
  console.log('VARIANCE-FIXED INSIGHTS EVIDENCE REGENERATION')
  console.log('='.repeat(80))
  console.log()

  // TODO: Consolidation - service removed
  // const generator = new StagedEvidenceGenerator()
  const summaries: InsightSummary[] = []

  for (const insight of INSIGHTS_TO_REGENERATE) {
    console.log(`\n${'='.repeat(80)}`)
    console.log(`Processing Insight #${insight.id}: ${insight.title}`)
    console.log('='.repeat(80))

    try {
      throw new Error('StagedEvidenceGenerator service removed during consolidation')
      // const result: StagedEvidenceResult = await generator.generateEvidenceForInsight(insight.id)
      
      // Collect file paths
      const filesCreated = [result.evidenceFile]
      filesCreated.push(...result.pivotFiles)
      filesCreated.push(path.join(result.outputDir, 'validation_report.json'))

      // Check variance
      const variancePercent = result.validationReport.variancePercent
      const isValid = Math.abs(variancePercent) < 5.0

      const summary: InsightSummary = {
        insightId: insight.id,
        insightTitle: insight.title,
        baselineTotal: result.validationReport.annualizedBaseline,
        evidenceTotal: result.validationReport.evidenceTotal,
        variance: result.validationReport.variance,
        variancePercent: variancePercent,
        recordCount: result.validationReport.recordCount,
        filesCreated: filesCreated,
        status: isValid ? 'PASS' : 'FAIL',
        expectedVariance: insight.expectedVariance
      }

      summaries.push(summary)

      console.log(`\n✓ Completed Insight #${insight.id}`)
      console.log(`  Baseline: $${summary.baselineTotal.toLocaleString()}`)
      console.log(`  Evidence: $${summary.evidenceTotal.toLocaleString()}`)
      console.log(`  Variance: ${variancePercent.toFixed(2)}% (Expected: ~${insight.expectedVariance}%)`)
      console.log(`  Status: ${isValid ? '✅ PASS' : '❌ FAIL'}`)
      console.log(`  Records: ${summary.recordCount.toLocaleString()}`)
      console.log(`  Files: ${filesCreated.length}`)

    } catch (error) {
      console.error(`\n❌ Failed to generate evidence for Insight #${insight.id}:`, error)
      
      summaries.push({
        insightId: insight.id,
        insightTitle: insight.title,
        baselineTotal: 0,
        evidenceTotal: 0,
        variance: 0,
        variancePercent: 0,
        recordCount: 0,
        filesCreated: [],
        status: 'FAIL',
        expectedVariance: insight.expectedVariance
      })
    }
  }

  // Generate summary report
  console.log(`\n${'='.repeat(80)}`)
  console.log('REGENERATION SUMMARY')
  console.log('='.repeat(80))
  console.log()

  const passCount = summaries.filter(s => s.status === 'PASS').length
  const failCount = summaries.filter(s => s.status === 'FAIL').length

  console.log(`Total Insights Processed: ${summaries.length}`)
  console.log(`✅ Passed (variance <5%): ${passCount}`)
  console.log(`❌ Failed (variance ≥5%): ${failCount}`)
  console.log()

  // Detailed table
  console.log('Insight Details:')
  console.log('-'.repeat(120))
  console.log(
    'ID'.padEnd(4) +
    'Title'.padEnd(45) +
    'Baseline'.padStart(15) +
    'Evidence'.padStart(15) +
    'Variance'.padStart(12) +
    'Records'.padStart(10) +
    'Status'.padStart(8)
  )
  console.log('-'.repeat(120))

  for (const summary of summaries) {
    console.log(
      `${summary.insightId}`.padEnd(4) +
      summary.insightTitle.substring(0, 44).padEnd(45) +
      `$${(summary.baselineTotal / 1000).toFixed(1)}K`.padStart(15) +
      `$${(summary.evidenceTotal / 1000).toFixed(1)}K`.padStart(15) +
      `${summary.variancePercent.toFixed(2)}%`.padStart(12) +
      summary.recordCount.toLocaleString().padStart(10) +
      summary.status.padStart(8)
    )
  }
  console.log('-'.repeat(120))
  console.log()

  // Write markdown report
  const reportPath = 'evidence-staging/VARIANCE_FIXED_REGENERATION_REPORT.md'
  const markdown = generateMarkdownReport(summaries)
  fs.writeFileSync(reportPath, markdown, 'utf8')
  console.log(`✓ Summary report written to: ${reportPath}`)
  console.log()

  // Final status
  if (failCount === 0) {
    console.log('✅ SUCCESS: All insights regenerated with variance <5%')
  } else {
    console.log('⚠️  WARNING: Some insights have variance ≥5% or failed to generate')
  }

  process.exit(failCount > 0 ? 1 : 0)
}

function generateMarkdownReport(summaries: InsightSummary[]): string {
  let md = '# Variance-Fixed Insights Evidence Regeneration Report\n\n'
  md += `**Generated:** ${new Date().toISOString()}\n\n`
  md += `**Total Insights:** ${summaries.length}\n`
  md += `**Passed:** ${summaries.filter(s => s.status === 'PASS').length}\n`
  md += `**Failed:** ${summaries.filter(s => s.status === 'FAIL').length}\n\n`

  md += '---\n\n'
  md += '## Summary Table\n\n'
  md += '| ID | Title | Baseline | Evidence | Variance | Expected | Records | Status |\n'
  md += '|---|---|---|---|---|---|---|---|\n'

  for (const s of summaries) {
    const baselineStr = `$${(s.baselineTotal / 1000).toFixed(1)}K`
    const evidenceStr = `$${(s.evidenceTotal / 1000).toFixed(1)}K`
    const varianceStr = `${s.variancePercent.toFixed(2)}%`
    const expectedStr = s.expectedVariance !== undefined ? `~${s.expectedVariance}%` : 'N/A'
    const statusIcon = s.status === 'PASS' ? '✅' : '❌'
    
    md += `| ${s.insightId} | ${s.insightTitle} | ${baselineStr} | ${evidenceStr} | ${varianceStr} | ${expectedStr} | ${s.recordCount.toLocaleString()} | ${statusIcon} ${s.status} |\n`
  }

  md += '\n---\n\n'
  md += '## Detailed Results\n\n'

  for (const s of summaries) {
    md += `### ${s.status === 'PASS' ? '✅' : '❌'} Insight #${s.insightId}: ${s.insightTitle}\n\n`
    md += `- **Baseline Total:** $${s.baselineTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`
    md += `- **Evidence Total:** $${s.evidenceTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`
    md += `- **Variance:** $${s.variance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${s.variancePercent.toFixed(2)}%)\n`
    
    if (s.expectedVariance !== undefined) {
      md += `- **Expected Variance:** ~${s.expectedVariance}%\n`
      const diff = Math.abs(s.variancePercent - s.expectedVariance)
      if (diff < 0.5) {
        md += `- **Accuracy:** ✅ Within 0.5% of expected\n`
      } else {
        md += `- **Accuracy:** ⚠️  Differs by ${diff.toFixed(2)}% from expected\n`
      }
    }
    
    md += `- **Transaction Records:** ${s.recordCount.toLocaleString()}\n`
    md += `- **Status:** ${s.status === 'PASS' ? '✅ PASS (variance <5%)' : '❌ FAIL (variance ≥5%)'}\n\n`
    
    if (s.filesCreated.length > 0) {
      md += '**Files Created:**\n\n'
      for (const file of s.filesCreated) {
        md += `- \`${file}\`\n`
      }
    }
    
    md += '\n'
  }

  md += '---\n\n'
  md += '## Validation Criteria\n\n'
  md += '- ✅ **PASS**: Variance between evidence and baseline is <5%\n'
  md += '- ❌ **FAIL**: Variance ≥5% or generation failed\n\n'
  md += '**Expected Variances (from previous analysis):**\n'
  md += '- Insight #6: ~-0.52%\n'
  md += '- Insight #15: ~-1.82%\n'
  md += '- Insight #16: ~-4.43%\n'
  md += '- Insight #17: ~+2.29%\n\n'

  return md
}

regenerateInsights().catch(error => {
  console.error('Fatal error:', error)
  process.exit(1)
})
