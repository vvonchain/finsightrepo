import { Database } from '../lib/database.ts'
import { FactTableETL } from '../lib/services/fact-table-etl.ts'

async function main() {
  console.log('===== FACT TABLE INITIALIZATION =====\n')
  
  try {
    // Step 1: Create fact table schemas
    console.log('PHASE 1/4: Creating fact table schemas...')
    await Database.setupFactTablesSchema()
    console.log('✅ Fact tables created')
    
    // Step 2: Create dimension lookup tables
    console.log('\nPHASE 2/4: Creating dimension lookup tables...')
    await Database.setupDimensionTables()
    console.log('✅ Dimension tables created')
    
    // Step 3: Create union views
    console.log('\nPHASE 3/4: Creating union views...')
    await Database.setupFactTableViews()
    console.log('✅ Views created')
    
    // Step 4: Create materialized views
    console.log('\nPHASE 4/4: Creating materialized views...')
    await Database.setupMaterializedViews()
    console.log('✅ Materialized views created')
    
    // Step 5: Run ETL to populate fact tables
    console.log('\n===== RUNNING ETL =====')
    const stats = await FactTableETL.populateFactTables()
    
    console.log('\n===== ETL COMPLETE =====')
    console.log(`Full Hierarchy: ${stats.fullCount} transactions`)
    console.log(`Financial Only: ${stats.financialCount} transactions`)
    console.log(`Operational Only: ${stats.operationalCount} transactions`)
    console.log(`Orphan: ${stats.orphanCount} transactions`)
    console.log(`Total: ${stats.fullCount + stats.financialCount + stats.operationalCount + stats.orphanCount}`)
    
    // Step 6: Refresh materialized views
    console.log('\n===== REFRESHING MATERIALIZED VIEWS =====')
    await Database.refreshMaterializedViews()
    console.log('✅ Materialized views refreshed')
    
    console.log('\n🎉 FACT TABLE INFRASTRUCTURE READY!\n')
    
    await Database.cleanup()
    process.exit(0)
    
  } catch (error) {
    console.error('\n❌ Initialization failed:', error)
    await Database.cleanup()
    process.exit(1)
  }
}

main()
