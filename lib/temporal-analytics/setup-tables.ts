import { Database } from '@/lib/database'

export async function setupTemporalTables() {
  console.log('Setting up temporal analytics tables...')
  
  try {
    // Table 1: temporal_forecasts
    await Database.query(`
      CREATE TABLE IF NOT EXISTS temporal_forecasts (
        id SERIAL PRIMARY KEY,
        forecast_date DATE NOT NULL,
        dimension_type VARCHAR(50) NOT NULL,
        dimension_value VARCHAR(500) NOT NULL,
        period VARCHAR(20) NOT NULL,
        forecasted_spend DECIMAL(15,2) NOT NULL,
        confidence_lower DECIMAL(15,2),
        confidence_upper DECIMAL(15,2),
        model_used VARCHAR(50),
        accuracy_score DECIMAL(5,2),
        seasonality_factor DECIMAL(5,2),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `)
    console.log('✅ Created temporal_forecasts table')

    // Table 2: dimensional_trends
    await Database.query(`
      CREATE TABLE IF NOT EXISTS dimensional_trends (
        id SERIAL PRIMARY KEY,
        primary_dimension VARCHAR(50) NOT NULL,
        primary_value VARCHAR(500) NOT NULL,
        secondary_dimension VARCHAR(50),
        secondary_value VARCHAR(500),
        period VARCHAR(20) NOT NULL,
        metric_type VARCHAR(50) NOT NULL,
        metric_value DECIMAL(15,2) NOT NULL,
        mom_change DECIMAL(10,2),
        yoy_change DECIMAL(10,2),
        trend_direction VARCHAR(20),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `)
    console.log('✅ Created dimensional_trends table')

    // Table 3: variance_attribution
    await Database.query(`
      CREATE TABLE IF NOT EXISTS variance_attribution (
        id SERIAL PRIMARY KEY,
        dimension VARCHAR(50) NOT NULL,
        dimension_value VARCHAR(500) NOT NULL,
        period VARCHAR(20) NOT NULL,
        total_variance DECIMAL(15,2) NOT NULL,
        price_effect DECIMAL(15,2),
        volume_effect DECIMAL(15,2),
        mix_effect DECIMAL(15,2),
        primary_driver VARCHAR(100),
        driver_contribution_pct DECIMAL(5,2),
        created_at TIMESTAMP DEFAULT NOW()
      )
    `)
    console.log('✅ Created variance_attribution table')

    // Create indexes for performance
    await Database.query(`
      CREATE INDEX IF NOT EXISTS idx_dim_trends_lookup 
      ON dimensional_trends(primary_dimension, primary_value, period)
    `)
    
    await Database.query(`
      CREATE INDEX IF NOT EXISTS idx_forecasts_lookup 
      ON temporal_forecasts(dimension_type, dimension_value, period)
    `)
    
    await Database.query(`
      CREATE INDEX IF NOT EXISTS idx_variance_lookup 
      ON variance_attribution(dimension, dimension_value, period)
    `)
    
    console.log('✅ Created performance indexes')
    console.log('✨ Temporal analytics tables setup complete!')
    
    return { success: true }
  } catch (error) {
    console.error('Error setting up temporal tables:', error)
    throw error
  }
}

// Run if executed directly
if (require.main === module) {
  setupTemporalTables()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err)
      process.exit(1)
    })
}
