import 'server-only'
import { Database } from '../database'
import { FactTableETL } from '../services/fact-table-etl'

interface ValidationReport {
  success: boolean
  factTables: {
    name: string
    exists: boolean
    rowCount?: number
  }[]
  dimensionTables: {
    name: string
    exists: boolean
    rowCount?: number
  }[]
  views: {
    name: string
    exists: boolean
  }[]
  materializedViews: {
    name: string
    exists: boolean
    rowCount?: number
  }[]
  summary: {
    allFactTablesExist: boolean
    allDimensionTablesExist: boolean
    allViewsExist: boolean
    allMaterializedViewsExist: boolean
    totalFactRecords: number
    totalDimensionRecords: number
  }
}

export async function initFactTableInfrastructure() {
  console.log('Starting fact table infrastructure initialization...')
  
  try {
    // Step 1: Create fact table schemas
    console.log('Step 1/4: Creating fact table schemas...')
    await Database.setupFactTablesSchema()
    
    // Step 2: Create dimension lookup tables
    console.log('Step 2/4: Creating dimension lookup tables...')
    await Database.setupDimensionTables()
    
    // Step 3: Create union views
    console.log('Step 3/4: Creating union views...')
    await Database.setupFactTableViews()
    
    // Step 4: Create materialized views
    console.log('Step 4/4: Creating materialized views...')
    await Database.setupMaterializedViews()
    
    console.log('✅ Fact table infrastructure initialized successfully')
    return { success: true }
  } catch (error) {
    console.error('❌ Fact table infrastructure initialization failed:', error)
    throw error
  }
}

export async function runFactTableETL() {
  console.log('Starting fact table ETL process...')
  
  try {
    const stats = await FactTableETL.populateFactTables()
    
    console.log('ETL Statistics:')
    console.log(`  - Full Hierarchy: ${stats.fullCount} transactions`)
    console.log(`  - Financial Only: ${stats.financialCount} transactions`)
    console.log(`  - Operational Only: ${stats.operationalCount} transactions`)
    console.log(`  - Orphan: ${stats.orphanCount} transactions`)
    
    // Refresh materialized views after ETL
    console.log('Refreshing materialized views...')
    await Database.refreshMaterializedViews()
    
    console.log('✅ ETL process completed successfully')
    return stats
  } catch (error) {
    console.error('❌ ETL process failed:', error)
    throw error
  }
}

export async function verifyFactTableSetup(): Promise<ValidationReport> {
  console.log('Verifying fact table setup...')
  
  const client = await Database.getClient()
  
  try {
    // Define expected tables
    const expectedFactTables = [
      'fact_full_hierarchy',
      'fact_financial_only',
      'fact_operational_only',
      'fact_orphan'
    ]
    
    const expectedDimensionTables = [
      'dim_hfm_entity',
      'dim_cost_center',
      'dim_commodity',
      'dim_supplier'
    ]
    
    const expectedViews = [
      'view_spend_by_hierarchy',
      'view_monthly_rollup',
      'view_quarterly_rollup'
    ]
    
    const expectedMaterializedViews = [
      'mv_monthly_spend_by_entity',
      'mv_commodity_supplier_rollup',
      'mv_quarterly_cost_center',
      'mv_data_quality_summary'
    ]
    
    // Check fact tables
    const factTables = await Promise.all(
      expectedFactTables.map(async (tableName) => {
        try {
          const existsResult = await client.query(`
            SELECT EXISTS (
              SELECT FROM information_schema.tables 
              WHERE table_schema = 'public' 
              AND table_name = $1
            )
          `, [tableName])
          
          const exists = existsResult.rows[0].exists
          
          let rowCount: number | undefined
          if (exists) {
            const countResult = await client.query(`SELECT COUNT(*) as count FROM ${tableName}`)
            rowCount = parseInt(countResult.rows[0].count)
          }
          
          return {
            name: tableName,
            exists,
            rowCount
          }
        } catch (error) {
          console.error(`Error checking fact table ${tableName}:`, error)
          return {
            name: tableName,
            exists: false
          }
        }
      })
    )
    
    // Check dimension tables
    const dimensionTables = await Promise.all(
      expectedDimensionTables.map(async (tableName) => {
        try {
          const existsResult = await client.query(`
            SELECT EXISTS (
              SELECT FROM information_schema.tables 
              WHERE table_schema = 'public' 
              AND table_name = $1
            )
          `, [tableName])
          
          const exists = existsResult.rows[0].exists
          
          let rowCount: number | undefined
          if (exists) {
            const countResult = await client.query(`SELECT COUNT(*) as count FROM ${tableName}`)
            rowCount = parseInt(countResult.rows[0].count)
          }
          
          return {
            name: tableName,
            exists,
            rowCount
          }
        } catch (error) {
          console.error(`Error checking dimension table ${tableName}:`, error)
          return {
            name: tableName,
            exists: false
          }
        }
      })
    )
    
    // Check views
    const views = await Promise.all(
      expectedViews.map(async (viewName) => {
        try {
          const existsResult = await client.query(`
            SELECT EXISTS (
              SELECT FROM information_schema.views 
              WHERE table_schema = 'public' 
              AND table_name = $1
            )
          `, [viewName])
          
          return {
            name: viewName,
            exists: existsResult.rows[0].exists
          }
        } catch (error) {
          console.error(`Error checking view ${viewName}:`, error)
          return {
            name: viewName,
            exists: false
          }
        }
      })
    )
    
    // Check materialized views
    const materializedViews = await Promise.all(
      expectedMaterializedViews.map(async (viewName) => {
        try {
          const existsResult = await client.query(`
            SELECT EXISTS (
              SELECT FROM pg_matviews 
              WHERE schemaname = 'public' 
              AND matviewname = $1
            )
          `, [viewName])
          
          const exists = existsResult.rows[0].exists
          
          let rowCount: number | undefined
          if (exists) {
            const countResult = await client.query(`SELECT COUNT(*) as count FROM ${viewName}`)
            rowCount = parseInt(countResult.rows[0].count)
          }
          
          return {
            name: viewName,
            exists,
            rowCount
          }
        } catch (error) {
          console.error(`Error checking materialized view ${viewName}:`, error)
          return {
            name: viewName,
            exists: false
          }
        }
      })
    )
    
    // Calculate summary
    const allFactTablesExist = factTables.every(t => t.exists)
    const allDimensionTablesExist = dimensionTables.every(t => t.exists)
    const allViewsExist = views.every(v => v.exists)
    const allMaterializedViewsExist = materializedViews.every(mv => mv.exists)
    
    const totalFactRecords = factTables.reduce((sum, t) => sum + (t.rowCount || 0), 0)
    const totalDimensionRecords = dimensionTables.reduce((sum, t) => sum + (t.rowCount || 0), 0)
    
    const report: ValidationReport = {
      success: allFactTablesExist && allDimensionTablesExist && allViewsExist && allMaterializedViewsExist,
      factTables,
      dimensionTables,
      views,
      materializedViews,
      summary: {
        allFactTablesExist,
        allDimensionTablesExist,
        allViewsExist,
        allMaterializedViewsExist,
        totalFactRecords,
        totalDimensionRecords
      }
    }
    
    // Log verification results
    console.log('\n📊 Verification Report:')
    console.log('\nFact Tables:')
    factTables.forEach(t => {
      const status = t.exists ? '✅' : '❌'
      const count = t.rowCount !== undefined ? ` (${t.rowCount.toLocaleString()} rows)` : ''
      console.log(`  ${status} ${t.name}${count}`)
    })
    
    console.log('\nDimension Tables:')
    dimensionTables.forEach(t => {
      const status = t.exists ? '✅' : '❌'
      const count = t.rowCount !== undefined ? ` (${t.rowCount.toLocaleString()} rows)` : ''
      console.log(`  ${status} ${t.name}${count}`)
    })
    
    console.log('\nViews:')
    views.forEach(v => {
      const status = v.exists ? '✅' : '❌'
      console.log(`  ${status} ${v.name}`)
    })
    
    console.log('\nMaterialized Views:')
    materializedViews.forEach(mv => {
      const status = mv.exists ? '✅' : '❌'
      const count = mv.rowCount !== undefined ? ` (${mv.rowCount.toLocaleString()} rows)` : ''
      console.log(`  ${status} ${mv.name}${count}`)
    })
    
    console.log('\nSummary:')
    console.log(`  - Fact Tables: ${allFactTablesExist ? '✅' : '❌'} (${totalFactRecords.toLocaleString()} total records)`)
    console.log(`  - Dimension Tables: ${allDimensionTablesExist ? '✅' : '❌'} (${totalDimensionRecords.toLocaleString()} total records)`)
    console.log(`  - Views: ${allViewsExist ? '✅' : '❌'}`)
    console.log(`  - Materialized Views: ${allMaterializedViewsExist ? '✅' : '❌'}`)
    console.log(`  - Overall Status: ${report.success ? '✅ PASSED' : '❌ FAILED'}`)
    
    return report
  } catch (error) {
    console.error('❌ Verification failed:', error)
    throw error
  } finally {
    client.release()
  }
}
