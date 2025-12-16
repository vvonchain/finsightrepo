console.log('🔄 Regenerating evidence with pivot tables for all insights...\n')

const baseUrl = 'http://127.0.0.1:5000'

try {
  const response = await fetch(`${baseUrl}/api/evidence/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      generateAll: true
    })
  })

  if (!response.ok) {
    const error = await response.text()
    throw new Error(`API call failed: ${response.status} ${error}`)
  }

  const result = await response.json()

  console.log(`✅ ${result.message}`)
  console.log('\n📊 Results:\n')

  result.results.forEach(r => {
    console.log(`  Insight #${r.insightId}:`)
    console.log(`    Files: ${r.filesCount}`)
    console.log(`    Records: ${r.totalRecords}\n`)
  })

  console.log('='.repeat(80))
  console.log('✅ Complete!')

  process.exit(0)
} catch (error) {
  console.error('❌ Fatal error:', error.message)
  process.exit(1)
}
