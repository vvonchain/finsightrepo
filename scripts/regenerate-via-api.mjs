/**
 * Call the /api/insights/regenerate-evidence endpoint to properly regenerate
 * evidence with full FilterBuilder + DataSourceRouter + RelevanceScorer pipeline
 */

const INSIGHTS_TO_FIX = [4, 5, 6, 7, 9, 10, 14]
const THRESHOLD = 50

async function regenerateInsights() {
  console.log('Calling /api/insights/regenerate-evidence endpoint')
  console.log(`Insights: ${INSIGHTS_TO_FIX.join(', ')}`)
  console.log(`Threshold: ${THRESHOLD}`)
  console.log('')
  
  // Always use localhost since script runs on same machine as server
  const baseUrl = 'http://127.0.0.1:5000'
  
  const response = await fetch(`${baseUrl}/api/insights/regenerate-evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      insightIds: INSIGHTS_TO_FIX,
      threshold: THRESHOLD
    })
  })
  
  if (!response.ok) {
    const error = await response.text()
    throw new Error(`API call failed: ${response.status} ${error}`)
  }
  
  const result = await response.json()
  
  console.log('\n' + '='.repeat(60))
  console.log('RESULTS')
  console.log('='.repeat(60))
  
  for (const item of result.results) {
    if (item.success) {
      console.log(`\n✅ Insight #${item.insightId}:`)
      console.log(`   Original records: ${item.stats.originalRecordCount}`)
      console.log(`   Filtered records: ${item.stats.filteredRecordCount}`)
      console.log(`   Avg relevance score: ${item.stats.avgRelevanceScore.toFixed(1)}`)
      console.log(`   Pivots generated: ${item.stats.pivotsGenerated}`)
    } else {
      console.log(`\n❌ Insight #${item.insightId}: ${item.error}`)
    }
  }
  
  console.log('\n' + '='.repeat(60))
  console.log(`Summary: ${result.summary.successful}/${result.summary.total} successful`)
  console.log('='.repeat(60))
}

regenerateInsights().catch(err => {
  console.error('Error:', err.message)
  process.exit(1)
})
