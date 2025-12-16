import { Pool } from 'pg'
import * as fs from 'fs'

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const logContent = fs.readFileSync('/tmp/eval-v1-full.log', 'utf-8')
const lines = logContent.split('\n')

interface TestResult {
  id: number
  category: string
  query: string
  persona: string
  response: string
  responseTime: number
  success: boolean
  error?: string
  quality: 'excellent' | 'good' | 'fair' | 'poor'
}

const categories: Record<number, string> = {
  1: 'HFM Entity', 2: 'HFM Entity', 3: 'HFM Entity', 4: 'HFM Entity', 5: 'HFM Entity',
  6: 'HFM Entity', 7: 'HFM Entity', 8: 'HFM Entity', 9: 'HFM Entity', 10: 'HFM Entity',
  11: 'HFM Cost Group', 12: 'HFM Cost Group', 13: 'HFM Cost Group', 14: 'HFM Cost Group',
  15: 'HFM Cost Group', 16: 'HFM Cost Group', 17: 'HFM Cost Group', 18: 'HFM Cost Group',
  19: 'FIM Account', 20: 'FIM Account', 21: 'FIM Account', 22: 'FIM Account', 23: 'FIM Account', 24: 'FIM Account',
  25: 'Cost Center', 26: 'Cost Center', 27: 'Cost Center', 28: 'Cost Center',
  29: 'GL Code', 30: 'GL Code', 31: 'GL Code',
  32: 'Commodity', 33: 'Commodity', 34: 'Commodity', 35: 'Commodity', 36: 'Commodity'
}

const personas: Record<number, string> = {
  1: 'quick', 2: 'pro', 3: 'quick', 4: 'quick', 5: 'pro',
  6: 'quick', 7: 'pro', 8: 'pro', 9: 'quick', 10: 'pro',
  11: 'quick', 12: 'pro', 13: 'quick', 14: 'pro', 15: 'quick',
  16: 'pro', 17: 'quick', 18: 'pro', 19: 'quick', 20: 'pro',
  21: 'quick', 22: 'pro', 23: 'quick', 24: 'pro', 25: 'quick',
  26: 'pro', 27: 'quick', 28: 'pro', 29: 'quick', 30: 'pro',
  31: 'quick', 32: 'quick', 33: 'pro', 34: 'quick', 35: 'pro', 36: 'quick'
}

const results: TestResult[] = []
let currentQuery: any = null

for (const line of lines) {
  const queryMatch = line.match(/🧪 Query #(\d+): (.+)/)
  if (queryMatch) {
    currentQuery = { id: parseInt(queryMatch[1]), query: queryMatch[2] }
  }
  
  const excellentMatch = line.match(/^\s+🌟\s+EXCELLENT\s+\((\d+)ms\)/)
  if (excellentMatch && currentQuery) {
    results.push({
      id: currentQuery.id,
      category: categories[currentQuery.id],
      query: currentQuery.query,
      persona: personas[currentQuery.id],
      response: '(Not captured - streaming)',
      responseTime: parseInt(excellentMatch[1]),
      success: true,
      quality: 'excellent'
    })
    currentQuery = null
    continue
  }
  
  const goodMatch = line.match(/^\s+✅\s+GOOD\s+\((\d+)ms\)/)
  if (goodMatch && currentQuery) {
    results.push({
      id: currentQuery.id,
      category: categories[currentQuery.id],
      query: currentQuery.query,
      persona: personas[currentQuery.id],
      response: '(Not captured - streaming)',
      responseTime: parseInt(goodMatch[1]),
      success: true,
      quality: 'good'
    })
    currentQuery = null
    continue
  }
  
  const fairMatch = line.match(/^\s+⚠️\s+FAIR\s+\((\d+)ms\)/)
  if (fairMatch && currentQuery) {
    results.push({
      id: currentQuery.id,
      category: categories[currentQuery.id],
      query: currentQuery.query,
      persona: personas[currentQuery.id],
      response: '(Not captured - streaming)',
      responseTime: parseInt(fairMatch[1]),
      success: true,
      quality: 'fair'
    })
    currentQuery = null
    continue
  }
  
  const failedMatch = line.match(/^\s+❌\s+FAILED:\s+(.+)/)
  if (failedMatch && currentQuery) {
    results.push({
      id: currentQuery.id,
      category: categories[currentQuery.id],
      query: currentQuery.query,
      persona: personas[currentQuery.id],
      response: '',
      responseTime: 20000,
      success: false,
      error: failedMatch[1],
      quality: 'poor'
    })
    currentQuery = null
    continue
  }
}

console.log(`✅ Extracted ${results.length} results`)

const qualityCounts = {
  excellent: results.filter(r => r.quality === 'excellent').length,
  good: results.filter(r => r.quality === 'good').length,
  fair: results.filter(r => r.quality === 'fair').length,
  poor: results.filter(r => r.quality === 'poor').length
}
const successCount = results.filter(r => r.success).length
const avgResponseTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length)

console.log('\n📊 SUMMARY:')
console.log(`   Total: ${results.length}`)
console.log(`   Success: ${successCount} (${((successCount/results.length)*100).toFixed(1)}%)`)
console.log(`   🌟 Excellent: ${qualityCounts.excellent}`)
console.log(`   ✅ Good: ${qualityCounts.good}`)
console.log(`   ⚠️  Fair: ${qualityCounts.fair}`)
console.log(`   ❌ Poor: ${qualityCounts.poor}`)
console.log(`   ⏱️  Avg Time: ${avgResponseTime}ms\n`)

;(async () => {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    
    const runResult = await client.query(`
      INSERT INTO eval_test_runs (
        version, total_queries, success_count, failed_count,
        excellent_count, good_count, fair_count, poor_count, avg_response_time_ms,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id
    `, ['v1', results.length, successCount, results.length - successCount, 
        qualityCounts.excellent, qualityCounts.good, qualityCounts.fair, qualityCounts.poor, 
        avgResponseTime, 'Partial run (35/50 queries) - temporal integration deadlock prevented completion'])
    
    const runId = runResult.rows[0].id
    
    for (const result of results) {
      await client.query(`
        INSERT INTO eval_query_results (
          test_run_id, query_id, category, query_text, persona,
          response_text, response_time_ms, success, quality, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [runId, result.id, result.category, result.query, result.persona,
          result.response, result.responseTime, result.success, result.quality, result.error || null])
    }
    
    await client.query('COMMIT')
    console.log(`💾 Saved to database as V1 (Run ID: ${runId})\n`)
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('❌ Database save error:', error)
  } finally {
    client.release()
    await pool.end()
  }
})()
