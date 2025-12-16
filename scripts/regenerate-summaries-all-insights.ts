// TODO: Consolidation - ExecutiveSummaryRegenerator service removed

const TARGET_INSIGHT_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

async function main() {
  const dryRun = !process.argv.includes('--execute')
  
  console.log('==========================================')
  console.log('Executive Summary Regeneration Script')
  console.log('==========================================')
  console.log(`Mode: ${dryRun ? 'DRY RUN (preview only)' : 'EXECUTE (will update database)'}`)
  console.log(`Target insights: ${TARGET_INSIGHT_IDS.join(', ')}`)
  console.log('')

  const results = []
  
  for (const insightId of TARGET_INSIGHT_IDS) {
    console.log(`\n[${ new Date().toISOString()}] Processing Insight #${insightId}...`)
    
    try {
      // TODO: Consolidation - service removed
      throw new Error('ExecutiveSummaryRegenerator service removed during consolidation')
      // const result = await ExecutiveSummaryRegenerator.regenerateExecutiveSummary(
      //   insightId,
      //   dryRun
      // )
      
      results.push(result)
      
      if (result.success) {
        console.log(`✅ Successfully regenerated: ${result.title}`)
        if (dryRun) {
          console.log('   OLD SUMMARY (first 200 chars):')
          console.log(`   ${result.oldExecutiveSummary.substring(0, 200)}...`)
          console.log('   NEW SUMMARY (first 200 chars):')
          console.log(`   ${result.newExecutiveSummary.substring(0, 200)}...`)
        }
      } else {
        console.log(`❌ Failed: ${result.error}`)
      }
    } catch (error) {
      console.error(`❌ Error processing insight ${insightId}:`, error)
      results.push({
        insightId,
        title: 'Error',
        oldExecutiveSummary: '',
        newExecutiveSummary: '',
        oldMethodology: null,
        newMethodology: null,
        changes: [],
        success: false,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }

  console.log('\n==========================================')
  console.log('SUMMARY')
  console.log('==========================================')
  console.log(`Total processed: ${results.length}`)
  console.log(`Successful: ${results.filter(r => r.success).length}`)
  console.log(`Failed: ${results.filter(r => !r.success).length}`)
  
  if (!dryRun) {
    console.log('\n✅ Executive summaries have been updated in the database')
  } else {
    console.log('\n⚠️  This was a DRY RUN - no changes were made')
    console.log('   Run with --execute flag to apply changes: ts-node scripts/regenerate-summaries-all-insights.ts --execute')
  }
  
  process.exit(0)
}

main().catch(error => {
  console.error('Fatal error:', error)
  process.exit(1)
})
