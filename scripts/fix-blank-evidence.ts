/**
 * Fix Blank Evidence Script
 * Regenerates evidence for 7 insights with blank/sparse evidence data
 * Uses new FilterBuilder + DataSourceRouter pipeline
 */

const INSIGHTS_TO_FIX = [4, 5, 6, 7, 9, 10, 14]

async function fixBlankEvidence() {
  console.log('='.repeat(80))
  console.log('FIXING BLANK EVIDENCE FOR 7 INSIGHTS')
  console.log('='.repeat(80))
  console.log(`\nInsights to regenerate: ${INSIGHTS_TO_FIX.join(', ')}`)
  console.log('\nCalling /api/insights/regenerate-evidence endpoint...\n')
  
  try {
    const response = await fetch('http://localhost:5000/api/insights/regenerate-evidence', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        insightIds: INSIGHTS_TO_FIX,
        threshold: 50
      })
    })
    
    if (!response.ok) {
      const error = await response.text()
      throw new Error(`HTTP ${response.status}: ${error}`)
    }
    
    const result = await response.json()
    
    console.log('\n' + '='.repeat(80))
    console.log('REGENERATION RESULTS')
    console.log('='.repeat(80))
    console.log(`\nTotal: ${result.summary.total}`)
    console.log(`Successful: ${result.summary.successful}`)
    console.log(`Failed: ${result.summary.failed}`)
    
    console.log('\nDetails:')
    for (const item of result.results) {
      if (item.success) {
        console.log(`\n✅ Insight #${item.insightId}:`)
        console.log(`   - Original records: ${item.stats.originalRecordCount}`)
        console.log(`   - Filtered records: ${item.stats.filteredRecordCount}`)
        console.log(`   - Avg relevance score: ${item.stats.avgRelevanceScore.toFixed(1)}`)
        console.log(`   - Pivots generated: ${item.stats.pivotsGenerated}`)
        console.log(`   - Pivot types: ${item.stats.relevantPivots.join(', ')}`)
      } else {
        console.log(`\n❌ Insight #${item.insightId}: ${item.error}`)
      }
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('VALIDATION CHECK')
    console.log('='.repeat(80))
    
    // Verify evidence was actually populated
    console.log('\nChecking if evidence_data_json is now populated...')
    
    const checkResponse = await fetch('http://localhost:5000/api/insights', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      }
    })
    
    if (!checkResponse.ok) {
      throw new Error('Failed to fetch insights for validation')
    }
    
    const insights = await checkResponse.json()
    
    for (const insightId of INSIGHTS_TO_FIX) {
      const insight = insights.find((i: any) => i.id === insightId)
      if (insight) {
        const recordCount = Array.isArray(insight.evidence_data_json) 
          ? insight.evidence_data_json.length 
          : 0
        
        if (recordCount > 0) {
          console.log(`✅ Insight #${insightId}: ${recordCount} evidence records`)
        } else {
          console.log(`❌ Insight #${insightId}: Still has 0 evidence records`)
        }
      } else {
        console.log(`⚠️  Insight #${insightId}: Not found`)
      }
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('COMPLETE')
    console.log('='.repeat(80))
    
  } catch (error: any) {
    console.error('\n' + '='.repeat(80))
    console.error('ERROR')
    console.error('='.repeat(80))
    console.error(`\n${error.message}`)
    console.error('\nStack trace:')
    console.error(error.stack)
    process.exit(1)
  }
}

// Run the script
fixBlankEvidence()
  .then(() => {
    console.log('\n✅ Script completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error)
    process.exit(1)
  })
