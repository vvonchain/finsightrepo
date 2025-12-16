import { NextRequest, NextResponse } from 'next/server'
import { initFactTableInfrastructure, runFactTableETL, verifyFactTableSetup } from '@/lib/setup/init-fact-tables'

export async function POST(req: NextRequest) {
  try {
    console.log('===== FACT TABLE INITIALIZATION =====\n')
    
    // Step 1: Create infrastructure
    console.log('PHASE 1: Creating fact table infrastructure...')
    await initFactTableInfrastructure()
    
    // Step 2: Verify setup
    console.log('\nPHASE 2: Verifying setup...')
    const report = await verifyFactTableSetup()
    
    const verification = {
      factTables: `${report.factTables.filter(t => t.exists).length}/${report.factTables.length}`,
      dimensionTables: `${report.dimensionTables.filter(t => t.exists).length}/${report.dimensionTables.length}`,
      views: `${report.views.filter(v => v.exists).length}/${report.views.length}`,
      materializedViews: `${report.materializedViews.filter(v => v.exists).length}/${report.materializedViews.length}`,
      details: report
    }
    
    console.log('\n===== VERIFICATION REPORT =====')
    console.log(JSON.stringify(verification, null, 2))
    
    // Step 3: Run ETL
    console.log('\nPHASE 3: Running ETL to populate fact tables...')
    const stats = await runFactTableETL()
    
    console.log('\n===== ETL COMPLETE =====')
    console.log(`Full Hierarchy: ${stats.fullCount} transactions`)
    console.log(`Financial Only: ${stats.financialCount} transactions`)
    console.log(`Operational Only: ${stats.operationalCount} transactions`)
    console.log(`Orphan: ${stats.orphanCount} transactions`)
    console.log(`\n✅ Fact table infrastructure ready!`)
    
    return NextResponse.json({
      success: true,
      message: 'Fact table infrastructure initialized successfully',
      verification,
      etl: stats
    })
    
  } catch (error) {
    console.error('\n❌ Initialization failed:', error)
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      },
      { status: 500 }
    )
  }
}
