import { Database } from '../lib/database'
import { EvidenceGenerator, EvidenceFile } from '../lib/services/evidence-generator'

const INSIGHTS_TO_REGENERATE = [1, 2, 4, 5, 7]

async function regenerateMissingEvidence() {
  console.log('🔄 Starting evidence regeneration for missing insights...\n')
  console.log(`Target insights: ${INSIGHTS_TO_REGENERATE.join(', ')}\n`)

  const result = await Database.query(
    `SELECT id, title, baseline_time_period, filter_type 
     FROM ai_insights 
     WHERE id = ANY($1)
     ORDER BY id ASC`,
    [INSIGHTS_TO_REGENERATE]
  )

  const insights = result.rows
  console.log(`Found ${insights.length} insights to process\n`)

  if (insights.length !== INSIGHTS_TO_REGENERATE.length) {
    console.warn(`⚠️  Warning: Expected ${INSIGHTS_TO_REGENERATE.length} insights, found ${insights.length}`)
  }

  const evidenceGenerator = new EvidenceGenerator()
  const results: { id: number; title: string; status: string; recordCount: number; fileCount: number }[] = []

  for (const insight of insights) {
    console.log(`\n${'='.repeat(80)}`)
    console.log(`Processing Insight ${insight.id}: ${insight.title}`)
    console.log(`Baseline: ${insight.baseline_time_period || 'N/A'}`)
    console.log(`Filter Type: ${insight.filter_type || 'N/A'}`)
    console.log('='.repeat(80))

    try {
      const evidence = await evidenceGenerator.generateEvidenceForInsight(insight.id)
      
      const status = evidence.totalRecords === 0 
        ? '⚠️  EMPTY (no matching data after filters)' 
        : `✅ SUCCESS (${evidence.totalRecords} records, ${evidence.files.length} files)`

      results.push({
        id: insight.id,
        title: insight.title,
        status,
        recordCount: evidence.totalRecords,
        fileCount: evidence.files.length
      })

      console.log(`\n${status}`)
      
      if (evidence.totalRecords === 0) {
        console.log(`⚠️  This is expected if filters are too restrictive`)
        console.log(`   The insight will show "No evidence available" message`)
      } else {
        console.log(`📊 Files generated:`)
        evidence.files.forEach((file: EvidenceFile) => {
          console.log(`   - ${file.evidence_type}: ${file.record_count} records, $${file.total_spend?.toFixed(2) || '0.00'}`)
        })
      }

    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      results.push({
        id: insight.id,
        title: insight.title,
        status: `❌ FAILED: ${errorMsg}`,
        recordCount: 0,
        fileCount: 0
      })
      console.error(`\n❌ FAILED:`, error)
    }
  }

  console.log('\n\n' + '='.repeat(80))
  console.log('📋 SUMMARY')
  console.log('='.repeat(80))
  
  const successful = results.filter(r => r.status.startsWith('✅')).length
  const empty = results.filter(r => r.status.startsWith('⚠️')).length
  const failed = results.filter(r => r.status.startsWith('❌')).length

  console.log(`\nTotal Insights Processed: ${insights.length}`)
  console.log(`✅ Successful: ${successful}`)
  console.log(`⚠️  Empty Evidence: ${empty}`)
  console.log(`❌ Failed: ${failed}`)

  console.log('\n📊 Detailed Results:\n')
  results.forEach(r => {
    console.log(`  #${r.id}. ${r.title}`)
    console.log(`     ${r.status}`)
    if (r.fileCount > 0) {
      console.log(`     Files: ${r.fileCount} | Records: ${r.recordCount}`)
    }
    console.log('')
  })

  console.log('='.repeat(80))
  console.log('✅ Evidence regeneration complete!')
  
  process.exit(0)
}

regenerateMissingEvidence().catch((error) => {
  console.error('❌ Fatal error:', error)
  process.exit(1)
})
