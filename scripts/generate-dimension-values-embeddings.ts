/**
 * Generate embeddings for dimension_values table
 * Enables semantic search (3rd tier) for EntityResolutionService
 */

import { Database } from '../lib/database';
import { EmbeddingService } from '../lib/embedding-service';

const embeddingService = new EmbeddingService({
  provider: 'google',
  useLatestModel: true,
  enableCache: true
});

async function generateDimensionValuesEmbeddings() {
  console.log('\n=== Generating Embeddings for dimension_values ===\n');
  
  const client = await Database.getClient();
  
  try {
    // Get all dimension values that don't have embeddings yet
    const result = await client.query(`
      SELECT id, dimension_type, value, metadata
      FROM dimension_values
      WHERE embedding IS NULL
      ORDER BY dimension_type, value
    `);
    
    console.log(`Found ${result.rows.length} dimension values without embeddings\n`);
    
    if (result.rows.length === 0) {
      console.log('All dimension values already have embeddings!');
      return;
    }
    
    // Generate embeddings in batches
    const batchSize = 50;
    let totalGenerated = 0;
    let totalSkipped = 0;
    
    for (let i = 0; i < result.rows.length; i += batchSize) {
      const batch = result.rows.slice(i, i + batchSize);
      const batchNum = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(result.rows.length / batchSize);
      
      console.log(`\nProcessing batch ${batchNum}/${totalBatches} (${batch.length} items)...`);
      
      for (const row of batch) {
        try {
          // Create context string for embedding
          const context = createContextString(row.dimension_type, row.value, row.metadata);
          
          // Generate embedding
          const embedding = await embeddingService.generateEmbedding(context);
          
          // Update the dimension_values table
          await client.query(`
            UPDATE dimension_values
            SET 
              embedding = $1::vector,
              updated_at = NOW()
            WHERE id = $2
          `, [
            JSON.stringify(embedding),
            row.id
          ]);
          
          totalGenerated++;
          console.log(`  ✓ Generated embedding for ${row.dimension_type}: ${row.value}`);
          
        } catch (error) {
          totalSkipped++;
          console.error(`  ✗ Error generating embedding for ${row.dimension_type}: ${row.value}:`, error);
        }
      }
      
      console.log(`  Batch ${batchNum} complete. Generated: ${totalGenerated}, Skipped: ${totalSkipped}`);
    }
    
    console.log(`\n=== Generation Complete ===`);
    console.log(`Total generated: ${totalGenerated}`);
    console.log(`Total skipped: ${totalSkipped}`);
    console.log(`Total processed: ${totalGenerated + totalSkipped}`);
    
    // Display summary statistics
    const statsResult = await client.query(`
      SELECT 
        dimension_type,
        COUNT(*) as total,
        COUNT(embedding) as with_embeddings,
        COUNT(*) - COUNT(embedding) as without_embeddings
      FROM dimension_values
      GROUP BY dimension_type
      ORDER BY dimension_type
    `);
    
    console.log('\n=== Dimension Values Embedding Coverage ===');
    statsResult.rows.forEach(row => {
      const percentage = ((row.with_embeddings / row.total) * 100).toFixed(1);
      console.log(`  ${row.dimension_type}: ${row.with_embeddings}/${row.total} (${percentage}%)`);
    });
    
  } catch (error) {
    console.error('Error generating embeddings:', error);
    throw error;
  } finally {
    client.release();
  }
}

function createContextString(dimensionType: string, value: string, metadata: any): string {
  // Create rich context for better semantic search
  const typeDescriptions: Record<string, string> = {
    supplier: 'Vendor providing goods or services',
    commodity: 'Product or service category for procurement',
    cost_center: 'Department or functional area for cost allocation',
    hfm_entity: 'Organizational entity in HFM financial hierarchy',
    hfm_cost_group: 'Cost classification group (G&A, COGS, Manufacturing, etc.)',
    fim_account: 'FIM account for financial reporting',
    account: 'General ledger account for expense tracking'
  };
  
  const description = typeDescriptions[dimensionType] || 'Financial dimension value';
  
  // Include metadata context if available
  let metadataContext = '';
  if (metadata) {
    if (metadata.spend_total) {
      metadataContext += ` Total spend: $${metadata.spend_total.toLocaleString()}`;
    }
    if (metadata.transaction_count) {
      metadataContext += ` Transactions: ${metadata.transaction_count}`;
    }
    if (metadata.aliases && metadata.aliases.length > 0) {
      metadataContext += ` Aliases: ${metadata.aliases.join(', ')}`;
    }
  }
  
  return `${dimensionType}: ${value} - ${description}${metadataContext}`;
}

// Run the script
generateDimensionValuesEmbeddings()
  .then(() => {
    console.log('\n✓ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n✗ Script failed:', error);
    process.exit(1);
  });
