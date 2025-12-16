import { FactTableETL } from '../lib/services/fact-table-etl'

async function main() {
  console.log('Starting Unified ETL Process...\n')
  
  try {
    const stats = await FactTableETL.populateUnifiedFactTable()
    
    console.log('\n=== ETL COMPLETE ===')
    console.log(`Total Transactions Loaded: ${stats.totalCount}`)
    console.log(`Full Hierarchy (BAAN+COUPA): ${stats.fullHierarchyCount}`)
    console.log(`Financial Only (COUPA): ${stats.financialOnlyCount}`)
    console.log(`Operational Only (BAAN): ${stats.operationalOnlyCount}`)
    console.log(`Orphan: ${stats.orphanCount}`)
    console.log(`Total Amount: $${stats.totalAmount.toLocaleString()}`)
    
    process.exit(0)
  } catch (error) {
    console.error('ETL failed:', error)
    process.exit(1)
  }
}

main()
