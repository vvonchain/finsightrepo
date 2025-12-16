/**
 * Migration Script: Add HFM Context and Filtering Columns to ai_insights
 * 
 * This script adds comprehensive HFM hierarchy and filtering metadata columns
 * to support multi-entity insights, cross-functional analysis, and proper
 * baseline validation.
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

async function addHFMContextColumns() {
  console.log('🔄 Adding HFM context columns to ai_insights table...')
  
  const client = await pool.connect()
  
  try {
    // Add hfm_entities (replaces single hfm_entity with multi-entity support)
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS hfm_entities JSONB DEFAULT '[]'::jsonb
    `)
    console.log('✅ Added hfm_entities column')

    // Add cross-functional flag
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS is_cross_functional BOOLEAN DEFAULT false
    `)
    console.log('✅ Added is_cross_functional column')

    // Add time period metadata
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS time_period_years INTEGER[] DEFAULT ARRAY[2024]
    `)
    console.log('✅ Added time_period_years column')

    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS use_average_baseline BOOLEAN DEFAULT false
    `)
    console.log('✅ Added use_average_baseline column')

    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS baseline_time_period VARCHAR(50)
    `)
    console.log('✅ Added baseline_time_period column')

    // Add filter metadata
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS filter_metadata JSONB DEFAULT '{}'::jsonb
    `)
    console.log('✅ Added filter_metadata column')

    // Add baseline source classification
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS baseline_source VARCHAR(100)
    `)
    console.log('✅ Added baseline_source column')

    // Add filtered transaction count
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS filtered_transaction_count INTEGER
    `)
    console.log('✅ Added filtered_transaction_count column')

    // Add baseline calculation timestamp
    await client.query(`
      ALTER TABLE ai_insights 
      ADD COLUMN IF NOT EXISTS baseline_calculation_date TIMESTAMP
    `)
    console.log('✅ Added baseline_calculation_date column')

    // Create indexes for better query performance
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_insights_cross_functional 
      ON ai_insights(is_cross_functional)
    `)
    console.log('✅ Created index on is_cross_functional')

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_insights_baseline_source 
      ON ai_insights(baseline_source)
    `)
    console.log('✅ Created index on baseline_source')

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_insights_time_period 
      ON ai_insights USING GIN(time_period_years)
    `)
    console.log('✅ Created index on time_period_years')

    console.log('\n✨ Successfully added all HFM context columns to ai_insights table!')
    console.log('📊 New columns added:')
    console.log('  - hfm_entities (JSONB): Array of HFM L1 entities')
    console.log('  - is_cross_functional (BOOLEAN): Cross-entity/cost-group flag')
    console.log('  - time_period_years (INTEGER[]): Years included in baseline')
    console.log('  - use_average_baseline (BOOLEAN): Average vs sum for multi-year')
    console.log('  - baseline_time_period (VARCHAR): Display string (e.g., "2024" or "2023-2024 Avg")')
    console.log('  - filter_metadata (JSONB): Structured filter data (suppliers, commodities, etc.)')
    console.log('  - baseline_source (VARCHAR): Classification (HFM Scope Only, Supplier Filter, etc.)')
    console.log('  - filtered_transaction_count (INTEGER): Number of transactions in evidence')
    console.log('  - baseline_calculation_date (TIMESTAMP): When baseline was calculated')

    return true
  } catch (error) {
    console.error('❌ Error adding HFM context columns:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run migration
addHFMContextColumns()
  .then(() => {
    console.log('\n✅ Migration completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Migration failed:', error)
    process.exit(1)
  })
