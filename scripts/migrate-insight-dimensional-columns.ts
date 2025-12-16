import Database from '../lib/database';

async function migrateInsightDimensionalColumns() {
  try {
    console.log('=== Starting Insight Dimensional Columns Migration ===\n');
    
    // Add dimensional hierarchy and data lineage columns to ai_insights
    await Database.addInsightDimensionalColumns();
    
    console.log('\n✅ Migration completed successfully!');
    console.log('\nNew columns added to ai_insights:');
    console.log('  Dimensional Hierarchy:');
    console.log('    - cost_center, cost_centers');
    console.log('    - fim_account, fim_accounts');
    console.log('    - account, accounts');
    console.log('    - primary_commodity, commodities');
    console.log('    - primary_supplier, suppliers');
    console.log('\n  Data Lineage & Quality:');
    console.log('    - fact_table_sources');
    console.log('    - data_completeness_percentage');
    console.log('    - dimensional_breakdown');
    console.log('    - hierarchy_path');
    console.log('    - evidence_fact_table');
    console.log('    - evidence_query_router_decision');
    console.log('    - evidence_union_view_used');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

migrateInsightDimensionalColumns();
