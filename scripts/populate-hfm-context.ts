/**
 * Data Population Script: Populate HFM Context Fields for All Insights
 * 
 * This script analyzes all 20 insights and populates the new HFM context columns
 * by parsing evidence_filter_criteria and calculating derived fields.
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

interface Insight {
  id: number
  title: string
  hfm_entity: string | null
  hfm_cost_groups: string[] | null
  annualized_baseline: number | null
  evidence_filter_criteria: any
  evidence_sql: string | null
}

interface HFMContext {
  hfm_entities: string[]
  is_cross_functional: boolean
  time_period_years: number[]
  use_average_baseline: boolean
  baseline_time_period: string
  filter_metadata: {
    suppliers?: string[]
    commodities?: string[]
    accounts?: string[]
    cost_centers?: string[]
    description_patterns?: any
  }
  baseline_source: string
  filtered_transaction_count: number | null
}

function parseHFMEntities(criteria: any, fallbackEntity: string | null): string[] {
  const entities = new Set<string>()
  
  // Parse from evidence_filter_criteria
  if (criteria?.entities && Array.isArray(criteria.entities)) {
    criteria.entities.forEach((e: string) => entities.add(e))
  }
  
  // Fallback to hfm_entity if no entities in criteria
  if (entities.size === 0 && fallbackEntity) {
    // Extract entity name from codes like "LEAshevilleFacility" -> "LEAsheville"
    // or "LEAshevilleOther" -> "LEAsheville"
    const entityMatch = fallbackEntity.match(/^([A-Z]+[A-Za-z]+)/)
    if (entityMatch) {
      entities.add(entityMatch[1])
    } else {
      entities.add(fallbackEntity)
    }
  }
  
  return Array.from(entities)
}

function isCrossFunctional(
  entities: string[],
  costGroups: string[] | null,
  criteria: any
): boolean {
  // Cross-functional if multiple entities
  if (entities.length > 1) return true
  
  // Cross-functional if multiple cost groups
  if (costGroups && costGroups.length > 1) return true
  
  // Cross-functional if criteria has multiple cost groups
  if (criteria?.hfm_cost_groups && criteria.hfm_cost_groups.length > 1) return true
  if (criteria?.costGroups && criteria.costGroups.length > 1) return true
  
  return false
}

function determineTimePeriod(title: string, criteria: any): {
  years: number[]
  useAverage: boolean
  displayString: string
} {
  // Check if insight mentions trend/comparison/consolidation (typically multi-year)
  const isMultiYear = 
    title.toLowerCase().includes('trend') ||
    title.toLowerCase().includes('consolidation') ||
    title.toLowerCase().includes('growth') ||
    criteria?.time_comparison === true
  
  if (isMultiYear) {
    return {
      years: [2023, 2024],
      useAverage: true,
      displayString: '2023-2024 Avg'
    }
  }
  
  // Default to 2024 single year
  return {
    years: [2024],
    useAverage: false,
    displayString: '2024'
  }
}

function extractFilterMetadata(criteria: any): HFMContext['filter_metadata'] {
  const metadata: HFMContext['filter_metadata'] = {}
  
  if (criteria?.suppliers) metadata.suppliers = criteria.suppliers
  if (criteria?.commodities) metadata.commodities = criteria.commodities
  if (criteria?.accounts) metadata.accounts = criteria.accounts
  if (criteria?.cost_centers) metadata.cost_centers = criteria.cost_centers
  if (criteria?.description_patterns) metadata.description_patterns = criteria.description_patterns
  
  return metadata
}

function classifyBaselineSource(
  criteria: any,
  filterMetadata: HFMContext['filter_metadata']
): string {
  // Priority order for classification
  if (filterMetadata.suppliers && filterMetadata.suppliers.length > 0) {
    return 'Supplier Filter'
  }
  
  if (filterMetadata.commodities && filterMetadata.commodities.length > 0) {
    return 'Commodity Filter'
  }
  
  if (filterMetadata.accounts && filterMetadata.accounts.length > 0) {
    return 'Account Filter'
  }
  
  if (filterMetadata.cost_centers && filterMetadata.cost_centers.length > 0) {
    return 'Cost Center Filter'
  }
  
  if (filterMetadata.description_patterns) {
    return 'Description Pattern Filter'
  }
  
  // No specific filters, just HFM scope
  return 'HFM Scope Only'
}

async function calculateTransactionCount(
  insight: Insight,
  criteria: any
): Promise<number | null> {
  // This would ideally execute the evidence SQL and count rows
  // For now, we'll extract from the SQL if it has COUNT or estimate based on baseline
  // In production, you'd execute the actual query
  
  try {
    if (!insight.evidence_sql) return null
    
    const client = await pool.connect()
    try {
      // Try to execute a COUNT version of the evidence SQL
      const countSQL = insight.evidence_sql.replace(
        /SELECT .+ FROM/i,
        'SELECT COUNT(*) as count FROM'
      ).replace(/ORDER BY.+$/i, '')
      
      const result = await client.query(countSQL)
      return result.rows[0]?.count || null
    } catch (error) {
      console.warn(`Could not calculate transaction count for insight ${insight.id}:`, error)
      return null
    } finally {
      client.release()
    }
  } catch (error) {
    return null
  }
}

async function analyzeInsight(insight: Insight): Promise<HFMContext> {
  const criteria = insight.evidence_filter_criteria || {}
  
  // 1. Parse HFM entities
  const hfm_entities = parseHFMEntities(criteria, insight.hfm_entity)
  
  // 2. Determine cross-functional status
  const is_cross_functional = isCrossFunctional(
    hfm_entities,
    insight.hfm_cost_groups,
    criteria
  )
  
  // 3. Determine time period strategy
  const timePeriod = determineTimePeriod(insight.title, criteria)
  
  // 4. Extract filter metadata
  const filter_metadata = extractFilterMetadata(criteria)
  
  // 5. Classify baseline source
  const baseline_source = classifyBaselineSource(criteria, filter_metadata)
  
  // 6. Calculate transaction count
  const filtered_transaction_count = await calculateTransactionCount(insight, criteria)
  
  return {
    hfm_entities,
    is_cross_functional,
    time_period_years: timePeriod.years,
    use_average_baseline: timePeriod.useAverage,
    baseline_time_period: timePeriod.displayString,
    filter_metadata,
    baseline_source,
    filtered_transaction_count
  }
}

async function populateHFMContext() {
  console.log('🔄 Populating HFM context fields for all insights...\n')
  
  const client = await pool.connect()
  
  try {
    // 1. Fetch all insights
    const result = await client.query<Insight>(`
      SELECT 
        id, 
        title, 
        hfm_entity, 
        hfm_cost_groups, 
        annualized_baseline,
        evidence_filter_criteria,
        evidence_sql
      FROM ai_insights 
      ORDER BY id
    `)
    
    console.log(`📊 Found ${result.rows.length} insights to process\n`)
    
    // 2. Process each insight
    let successCount = 0
    let errorCount = 0
    
    for (const insight of result.rows) {
      try {
        console.log(`Processing Insight #${insight.id}: ${insight.title}`)
        
        // Analyze the insight
        const context = await analyzeInsight(insight)
        
        // Update the insight with new fields
        await client.query(`
          UPDATE ai_insights 
          SET 
            hfm_entities = $1,
            is_cross_functional = $2,
            time_period_years = $3,
            use_average_baseline = $4,
            baseline_time_period = $5,
            filter_metadata = $6,
            baseline_source = $7,
            filtered_transaction_count = $8,
            baseline_calculation_date = NOW()
          WHERE id = $9
        `, [
          JSON.stringify(context.hfm_entities),
          context.is_cross_functional,
          context.time_period_years,
          context.use_average_baseline,
          context.baseline_time_period,
          JSON.stringify(context.filter_metadata),
          context.baseline_source,
          context.filtered_transaction_count,
          insight.id
        ])
        
        console.log(`  ✅ Entities: ${context.hfm_entities.join(', ')}`)
        console.log(`  ✅ Cross-Functional: ${context.is_cross_functional}`)
        console.log(`  ✅ Time Period: ${context.baseline_time_period}`)
        console.log(`  ✅ Baseline Source: ${context.baseline_source}`)
        console.log(`  ✅ Filter Metadata: ${JSON.stringify(context.filter_metadata)}`)
        if (context.filtered_transaction_count) {
          console.log(`  ✅ Transaction Count: ${context.filtered_transaction_count.toLocaleString()}`)
        }
        console.log('')
        
        successCount++
      } catch (error) {
        console.error(`  ❌ Error processing insight ${insight.id}:`, error)
        errorCount++
      }
    }
    
    console.log('\n✨ HFM Context Population Completed!')
    console.log(`✅ Successfully processed: ${successCount} insights`)
    if (errorCount > 0) {
      console.log(`❌ Errors: ${errorCount} insights`)
    }
    
    // 3. Show summary statistics
    const stats = await client.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE is_cross_functional = true) as cross_functional,
        COUNT(*) FILTER (WHERE baseline_source = 'HFM Scope Only') as hfm_only,
        COUNT(*) FILTER (WHERE baseline_source = 'Supplier Filter') as supplier_filter,
        COUNT(*) FILTER (WHERE baseline_source = 'Commodity Filter') as commodity_filter,
        COUNT(*) FILTER (WHERE use_average_baseline = true) as multi_year
      FROM ai_insights
    `)
    
    console.log('\n📈 Summary Statistics:')
    console.log(`  Total Insights: ${stats.rows[0].total}`)
    console.log(`  Cross-Functional: ${stats.rows[0].cross_functional}`)
    console.log(`  Multi-Year Baselines: ${stats.rows[0].multi_year}`)
    console.log('\n  Baseline Sources:')
    console.log(`    - HFM Scope Only: ${stats.rows[0].hfm_only}`)
    console.log(`    - Supplier Filter: ${stats.rows[0].supplier_filter}`)
    console.log(`    - Commodity Filter: ${stats.rows[0].commodity_filter}`)
    
  } catch (error) {
    console.error('❌ Error during HFM context population:', error)
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

// Run population
populateHFMContext()
  .then(() => {
    console.log('\n✅ Population completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Population failed:', error)
    process.exit(1)
  })
