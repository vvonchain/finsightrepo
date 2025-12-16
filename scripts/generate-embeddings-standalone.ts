/**
 * Standalone script to generate embeddings for dimension_values table
 * Enables semantic search (3rd tier) for EntityResolutionService
 * Uses direct pg and @google/generative-ai imports to avoid server-only issues
 */

import { Pool } from 'pg';
import { GoogleGenerativeAI } from '@google/generative-ai';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const googleAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || '');

async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const model = googleAI.getGenerativeModel({ model: 'text-embedding-004' });
    const result = await model.embedContent(text);
    
    if (!result.embedding || !result.embedding.values) {
      throw new Error('Invalid embedding response');
    }
    
    return result.embedding.values;
  } catch (error) {
    throw new Error(`Embedding generation failed: ${error}`);
  }
}

function createContextString(dimension: string, value: string, metadata: any): string {
  const typeDescriptions: Record<string, string> = {
    supplier: 'Vendor providing goods or services',
    commodity: 'Product or service category for procurement',
    cost_center: 'Department or functional area for cost allocation',
    hfm_entity: 'Organizational entity in HFM financial hierarchy',
    hfm_cost_group: 'Cost classification group (G&A, COGS, Manufacturing, etc.)',
    fim_account: 'FIM account for financial reporting',
    account: 'General ledger account for expense tracking'
  };
  
  const description = typeDescriptions[dimension] || 'Financial dimension value';
  
  let metadataContext = '';
  if (metadata) {
    if (metadata.spend_total) {
      metadataContext += ` Total spend: $${Number(metadata.spend_total).toLocaleString()}`;
    }
    if (metadata.transaction_count) {
      metadataContext += ` Transactions: ${metadata.transaction_count}`;
    }
  }
  
  return `${dimension}: ${value} - ${description}${metadataContext}`;
}

async function main() {
  console.log('\n=== Generating Embeddings for dimension_values ===\n');
  console.log(`Using Google API Key: ${process.env.GOOGLE_API_KEY ? 'Yes (configured)' : 'No (missing)'}`);
  
  if (!process.env.GOOGLE_API_KEY) {
    console.error('ERROR: GOOGLE_API_KEY not set in environment');
    process.exit(1);
  }
  
  const client = await pool.connect();
  
  try {
    // Get dimension values without embeddings
    const result = await client.query(`
      SELECT id, dimension, value, total_spend, transaction_count
      FROM dimension_values
      WHERE embedding IS NULL
      ORDER BY dimension, value
    `);
    
    console.log(`Found ${result.rows.length} dimension values without embeddings\n`);
    
    if (result.rows.length === 0) {
      console.log('✓ All dimension values already have embeddings!');
      return;
    }
    
    let totalGenerated = 0;
    let totalSkipped = 0;
    const batchSize = 20;
    
    for (let i = 0; i < result.rows.length; i += batchSize) {
      const batch = result.rows.slice(i, i + batchSize);
      const batchNum = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(result.rows.length / batchSize);
      
      console.log(`\nBatch ${batchNum}/${totalBatches} (${batch.length} items)...`);
      
      for (const row of batch) {
        try {
          const metadata = {
            spend_total: row.total_spend,
            transaction_count: row.transaction_count
          };
          const context = createContextString(row.dimension, row.value, metadata);
          const embedding = await generateEmbedding(context);
          
          // Convert embedding array to PostgreSQL vector format
          const vectorString = `[${embedding.join(',')}]`;
          
          await client.query(`
            UPDATE dimension_values
            SET 
              embedding = $1::vector,
              updated_at = NOW()
            WHERE id = $2
          `, [vectorString, row.id]);
          
          totalGenerated++;
          console.log(`  ✓ ${row.dimension}: ${row.value.substring(0, 40)}${row.value.length > 40 ? '...' : ''}`);
          
          // Small delay to avoid rate limiting (100ms between requests)
          await new Promise(resolve => setTimeout(resolve, 100));
          
        } catch (error: any) {
          totalSkipped++;
          console.error(`  ✗ ${row.dimension}: ${row.value} - ${error.message}`);
          
          // If rate limited, wait longer
          if (error.message?.includes('429') || error.message?.includes('rate')) {
            console.log('    Rate limited, waiting 5 seconds...');
            await new Promise(resolve => setTimeout(resolve, 5000));
          }
        }
      }
      
      console.log(`  Progress: ${totalGenerated}/${result.rows.length} generated, ${totalSkipped} skipped`);
    }
    
    console.log(`\n=== Generation Complete ===`);
    console.log(`Total generated: ${totalGenerated}`);
    console.log(`Total skipped: ${totalSkipped}`);
    
    // Display summary statistics
    const statsResult = await client.query(`
      SELECT 
        dimension,
        COUNT(*) as total,
        COUNT(embedding) as with_embeddings,
        COUNT(*) - COUNT(embedding) as without_embeddings
      FROM dimension_values
      GROUP BY dimension
      ORDER BY dimension
    `);
    
    console.log('\n=== Embedding Coverage by Dimension ===');
    let totalWithEmbeddings = 0;
    let totalEntities = 0;
    statsResult.rows.forEach(row => {
      const percentage = ((row.with_embeddings / row.total) * 100).toFixed(1);
      console.log(`  ${row.dimension.padEnd(20)} ${row.with_embeddings}/${row.total} (${percentage}%)`);
      totalWithEmbeddings += parseInt(row.with_embeddings);
      totalEntities += parseInt(row.total);
    });
    console.log(`  ${'TOTAL'.padEnd(20)} ${totalWithEmbeddings}/${totalEntities} (${((totalWithEmbeddings/totalEntities)*100).toFixed(1)}%)`);
    
  } catch (error) {
    console.error('Error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main()
  .then(() => {
    console.log('\n✓ Script completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n✗ Script failed:', error);
    process.exit(1);
  });
