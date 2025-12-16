/**
 * Update Database with Consolidated Insights & Generate Evidence (Direct SQL)
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'

const { Pool } = pg
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

const CONSOLIDATED_DIR = path.join(__dirname, '..', 'consolidated-insights-output')

async function loadConsolidatedInsights() {
  const insights = []
  const files = [
    'facilities_management.json',
    'equipment_maintenance.json',
    'mro_services.json',
    'insight_6.json'
  ]
  
  for (const file of files) {
    const filePath = path.join(CONSOLIDATED_DIR, file)
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
      insights.push(data)
    }
  }
  
  return insights
}

async function updateDatabase(insights) {
  console.log(`\n${'='.repeat(80)}`)
  console.log(`💾 UPDATING DATABASE`)
  console.log('='.repeat(80))
  
  const client = await pool.connect()
  const newInsightIds = []
  
  try {
    await client.query('BEGIN')
    
    // 1. Update Insight #6
    const insight6 = insights.find(i => i.id === 'insight_6')
    if (insight6) {
      console.log(`\n🔄 Updating Insight #6...`)
      await client.query(
        `UPDATE ai_insights 
         SET title = $1,
             description = $2,
             category = $3,
             savings_amount = $4,
             annualized_baseline = $5,
             evidence_filter_criteria = $6,
             baseline_time_period = $7,
             source_data = $8,
             updated_at = NOW()
         WHERE id = 6`,
        [
          insight6.title,
          insight6.description,
          insight6.category,
          insight6.savingsAmount,
          insight6.baselineTotal,
          JSON.stringify(insight6.evidenceFilters),
          '2024',
          JSON.stringify({
            methodology: insight6.methodology,
            confidence: insight6.confidence,
            baselineFilters: insight6.baselineFilters,
            evidenceFilters: insight6.evidenceFilters
          })
        ]
      )
      console.log(`✅ Insight #6 updated: ${insight6.title}`)
      newInsightIds.push(6)
    }
    
    // 2. Mark old insights as deprecated
    const deprecatedIds = [1, 4, 5, 7, 10, 11, 12]
    console.log(`\n📦 Marking insights as deprecated: #${deprecatedIds.join(', #')}`)
    
    await client.query(
      `UPDATE ai_insights 
       SET description = $1,
           category = $2,
           updated_at = NOW()
       WHERE id = ANY($3)`,
      [
        '⚠️ DEPRECATED: This insight has been consolidated into a new strategic initiative. See consolidated insights for updated analysis.',
        'Deprecated',
        deprecatedIds
      ]
    )
    console.log(`✅ Marked ${deprecatedIds.length} insights as deprecated`)
    
    // 3. Insert new consolidated insights
    console.log(`\n➕ Inserting new consolidated insights...`)
    
    // Get next available ID
    const maxIdResult = await client.query('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM ai_insights')
    let nextId = maxIdResult.rows[0].next_id
    
    for (const insight of insights) {
      if (insight.id === 'insight_6') continue
      
      const result = await client.query(
        `INSERT INTO ai_insights (
          id,
          title,
          description,
          category,
          savings_amount,
          annualized_baseline,
          evidence_filter_criteria,
          baseline_time_period,
          evidence_sql,
          source_data,
          status,
          created_at,
          updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
        RETURNING id`,
        [
          nextId,
          insight.title,
          insight.description,
          insight.category,
          insight.savingsAmount,
          insight.baselineTotal,
          JSON.stringify(insight.evidenceFilters),
          '2024',
          '',
          JSON.stringify({
            methodology: insight.methodology,
            confidence: insight.confidence,
            baselineFilters: insight.baselineFilters,
            evidenceFilters: insight.evidenceFilters
          }),
          'draft'
        ]
      )
      
      const insertedId = result.rows[0].id
      console.log(`✅ Inserted: ${insight.title} (ID: ${insertedId})`)
      newInsightIds.push(insertedId)
      nextId++
    }
    
    await client.query('COMMIT')
    console.log(`\n✅ Database transaction committed successfully`)
    
    return newInsightIds
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('❌ Database error, rolling back:', error)
    throw error
  } finally {
    client.release()
  }
}

async function main() {
  console.log('🚀 FinSight Consolidated Insights Database Update')
  console.log('='.repeat(80))
  
  try {
    // 1. Load consolidated insights
    console.log('\n📖 Loading consolidated insights...')
    const insights = await loadConsolidatedInsights()
    console.log(`✅ Loaded ${insights.length} consolidated insights`)
    
    // 2. Update database
    const newInsightIds = await updateDatabase(insights)
    
    console.log('\n' + '='.repeat(80))
    console.log('✅ DATABASE UPDATE COMPLETE!')
    console.log('='.repeat(80))
    console.log(`\nUpdated/created ${newInsightIds.length} insights:`)
    console.log(`  IDs: ${newInsightIds.join(', ')}`)
    console.log('\nNext step: Run evidence generation script')
    
    await pool.end()
  } catch (error) {
    console.error('\n❌ ERROR:', error.message)
    console.error(error.stack)
    await pool.end()
    process.exit(1)
  }
}

main()
