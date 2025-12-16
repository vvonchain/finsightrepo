import { DimensionalEnricher } from '../lib/services/dimensional-enricher';
import Database from '../lib/database';

async function main() {
  console.log('=== Testing Dimensional Enhancement Extraction on Insight #1 ===\n');
  
  try {
    // Test dimensional extraction only (without full regeneration)
    console.log('Testing dimensional extraction from existing evidence_tables...\n');
    
    const result = await DimensionalEnricher.enrichInsightDimensions(1);
    
    console.log('\n📊 Dimensional Data Extracted:');
    console.log(`  - Completeness: ${result.completenessPercentage.toFixed(1)}%`);
    console.log(`  - Hierarchy: ${result.hierarchyPath}`);
    console.log(`  - Fact Tables:`, result.factTableSources);
    console.log(`  - Dimensional Breakdown:`, result.dimensionalBreakdown);
    
    console.log('\n✅ Test successful!\n');
    
  } catch (error) {
    console.error('\n❌ Error during dimensional enhancement:', error);
    console.error('\nStack trace:', (error as Error).stack);
    process.exit(1);
  } finally {
    await Database.close();
  }
}

main().then(() => process.exit(0));
