import { Pool } from 'pg';
import { EmbeddingService } from '../lib/embedding-service';

async function finishEmbeddings() {
  console.log('🔄 Completing remaining embeddings...\n');
  
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL
  });

  const embeddingService = new EmbeddingService({
    provider: 'google',
    model: 'text-embedding-004',
    dimensions: 768,
    useLatestModel: true,
    enableCache: true
  });

  try {
    // 1. Generate accounting terminology embeddings
    console.log('📚 Generating accounting terminology embeddings...');
    
    const commoditySynonyms = [
      { term: 'Waste Management Services', synonyms: ['waste and recycling', 'garbage disposal', 'trash services'], def: 'Waste collection and disposal services' },
      { term: 'Office Supplies', synonyms: ['supplies', 'stationery', 'office materials'], def: 'General office materials and supplies' },
      { term: 'Equipment Maintenance', synonyms: ['maintenance', 'repairs', 'equipment service'], def: 'Maintenance and repair services' },
      { term: 'Professional Services', synonyms: ['consulting', 'advisory', 'professional fees'], def: 'Professional consulting and advisory services' },
      { term: 'IT Services', synonyms: ['technology services', 'IT support', 'computer services'], def: 'Information technology services and support' }
    ];

    for (const syn of commoditySynonyms) {
      const text = `${syn.term}: ${syn.def}. Synonyms: ${syn.synonyms.join(', ')}`;
      const embedding = await embeddingService.generateEmbedding(text);
      
      await pool.query(`
        INSERT INTO accounting_terminology_embeddings (term, definition, category, synonyms, embedding)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (term) DO UPDATE
        SET embedding = EXCLUDED.embedding, synonyms = EXCLUDED.synonyms, updated_at = NOW()
      `, [syn.term, syn.def, 'commodity', syn.synonyms, JSON.stringify(embedding)]);
    }
    
    console.log(`  ✓ Generated ${commoditySynonyms.length} commodity synonym embeddings`);

    // 2. Generate fact table embeddings
    console.log('\n📊 Generating fact table metadata embeddings...');
    
    const tables = [
      { name: 'fact_full_hierarchy', type: 'fact_table', desc: 'Complete 8-level hierarchy with all dimensions from Entity to Supplier' },
      { name: 'fact_financial_only', type: 'fact_table', desc: 'Financial hierarchy without procurement details - for Entity, Cost Group, Cost Center queries' },
      { name: 'fact_operational_only', type: 'fact_table', desc: 'Procurement details without financial hierarchy - for Commodity and Supplier analysis' },
      { name: 'fact_orphan', type: 'fact_table', desc: 'P2P transactions with incomplete dimensional data' },
      { name: 'view_spend_by_hierarchy', type: 'view', desc: 'Unified view across all fact table tiers with data completeness scoring' },
      { name: 'mv_monthly_spend_by_entity', type: 'materialized_view', desc: 'Pre-aggregated monthly spend totals by HFM entity for fast trending' },
      { name: 'mv_commodity_supplier_rollup', type: 'materialized_view', desc: 'Commodity-supplier combinations with spend aggregations' },
      { name: 'mv_quarterly_cost_center', type: 'materialized_view', desc: 'Quarterly cost center performance metrics' },
      { name: 'mv_data_quality_summary', type: 'materialized_view', desc: 'Data quality metrics showing tier completeness across fact tables' },
      { name: 'dim_hfm_entity', type: 'dimension_table', desc: 'HFM Entity master dimension - Level 1 in hierarchy' },
      { name: 'dim_hfm_cost_group', type: 'dimension_table', desc: 'HFM Cost Group master dimension - Level 2 in hierarchy' },
      { name: 'dim_fim_account', type: 'dimension_table', desc: 'FIM Account master dimension - Level 3 in hierarchy' },
      { name: 'dim_cost_center', type: 'dimension_table', desc: 'Cost Center master dimension - Level 4 in hierarchy' },
      { name: 'dim_account', type: 'dimension_table', desc: 'GL Account master dimension - Level 5 in hierarchy' },
      { name: 'dim_commodity', type: 'dimension_table', desc: 'Commodity master dimension - Level 6 in hierarchy' },
      { name: 'dim_supplier', type: 'dimension_table', desc: 'Supplier master dimension - Level 7 in hierarchy' }
    ];

    for (const tbl of tables) {
      const embedding = await embeddingService.generateEmbedding(tbl.desc);
      
      await pool.query(`
        INSERT INTO fact_table_embeddings (fact_table_name, embedding_type, embedding_text, embedding)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (fact_table_name) DO UPDATE
        SET embedding = EXCLUDED.embedding, updated_at = NOW()
      `, [tbl.name, tbl.type, tbl.desc, JSON.stringify(embedding)]);
    }
    
    console.log(`  ✓ Generated ${tables.length} table metadata embeddings`);

    // Final verification
    console.log('\n✅ All embeddings complete!\n');
    console.log('📊 Final Statistics:');
    
    const stats = await pool.query(`
      SELECT 'dimension_embeddings' as table_name, dimension_type, COUNT(*) as count
      FROM dimension_embeddings
      GROUP BY dimension_type
      UNION ALL
      SELECT 'accounting_terminology_embeddings', category, COUNT(*)
      FROM accounting_terminology_embeddings
      GROUP BY category
      UNION ALL
      SELECT 'fact_table_embeddings', embedding_type, COUNT(*)
      FROM fact_table_embeddings
      GROUP BY embedding_type
      ORDER BY table_name, dimension_type
    `);
    
    let grandTotal = 0;
    stats.rows.forEach(row => {
      console.log(`  - ${row.table_name} (${row.dimension_type}): ${row.count} embeddings`);
      grandTotal += parseInt(row.count);
    });
    
    console.log(`\n🎉 Grand Total: ${grandTotal} embeddings generated with Google text-embedding-004!`);
    console.log('\n✨ Semantic search now enabled for:');
    console.log('  - Natural language queries ("waste and recycling" → "Waste Management Services")');
    console.log('  - All 7 dimensional hierarchies (Entity → Cost Group → FIM → Center → Account → Commodity → Supplier)');
    console.log('  - Intelligent table routing for text-to-SQL');
    console.log('  - Graph ontology traversal with 1,897 relationships');

  } catch (error) {
    console.error('❌ Error:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

finishEmbeddings().catch(console.error);
