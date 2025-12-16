import { InsightEvidenceRegenerator } from '../lib/services/insight-evidence-regenerator';
import Database from '../lib/database';

async function main() {
  try {
    console.log('=== Regenerating All Insights with Dimensional Context ===\n');
    console.log('This will update all 10 insights with:');
    console.log('  ✓ Cost centers, FIM accounts, accounts');
    console.log('  ✓ Primary commodities and suppliers');
    console.log('  ✓ Fact table sources and routing decisions');
    console.log('  ✓ Data completeness percentages');
    console.log('  ✓ Dimensional breakdown by hierarchy level');
    console.log('  ✓ Hierarchy paths (Entity → Cost Group → Account → Cost Center)');
    console.log('  ✓ Enhanced evidence pivots with breadcrumbs\n');
    
    await InsightEvidenceRegenerator.regenerateAllInsights();
    
    console.log('\n=== Regeneration Complete ===\n');
    
    // Show summary
    const client = await Database.getClient();
    const result = await client.query(`
      SELECT 
        id,
        title,
        data_completeness_percentage,
        hierarchy_path,
        fact_table_sources,
        COALESCE(array_length(cost_centers::text::text[], 1), 0) as cost_center_count,
        COALESCE(array_length(commodities::text::text[], 1), 0) as commodity_count,
        COALESCE(array_length(suppliers::text::text[], 1), 0) as supplier_count
      FROM ai_insights
      ORDER BY id
    `);
    
    console.log('Summary of Enhanced Insights:\n');
    console.log('ID | Title | Completeness | Cost Centers | Commodities | Suppliers');
    console.log('---|-------|--------------|--------------|-------------|----------');
    
    for (const insight of result.rows) {
      console.log(
        `${insight.id.toString().padEnd(3)}| ` +
        `${insight.title.substring(0, 30).padEnd(31)}| ` +
        `${(insight.data_completeness_percentage || 0).toFixed(1).padStart(4)}%       | ` +
        `${insight.cost_center_count.toString().padStart(12)} | ` +
        `${insight.commodity_count.toString().padStart(11)} | ` +
        `${insight.supplier_count.toString().padStart(9)}`
      );
    }
    
    client.release();
    
    console.log('\n✅ All insights successfully enhanced with dimensional context!');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Error regenerating insights:', error);
    process.exit(1);
  }
}

main();
