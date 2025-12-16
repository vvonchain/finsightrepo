import { NextResponse } from 'next/server';
import { EmbeddingService } from '@/lib/embedding-service';
import Database from '@/lib/database';

export async function POST() {
  try {
    console.log('Starting embedding generation for all metadata...');
    
    // Initialize embedding service with Google
    const embeddingService = new EmbeddingService({
      provider: 'google',
      model: 'text-embedding-004',
      maxRetries: 3,
      dimensions: 768
    });
    
    const client = await Database.getClient();
    let stats = {
      data_dictionary: 0,
      financial_glossary: 0,
      query_patterns: 0,
      schema_metadata: 0,
      errors: 0
    };

    try {
      // Embed data_dictionary
      const dictResult = await client.query(`SELECT id, table_name, field_name, display_name, description, business_rules FROM data_dictionary WHERE embedding IS NULL`);
      for (const row of dictResult.rows) {
        try {
          const text = `Table: ${row.table_name} | Field: ${row.field_name} | ${row.display_name || ''} | ${row.description || ''} | ${row.business_rules || ''}`;
          const embedding = await embeddingService.generateEmbedding(text);
          await client.query(`UPDATE data_dictionary SET embedding = $1::vector WHERE id = $2`, [`[${embedding.join(',')}]`, row.id]);
          stats.data_dictionary++;
        } catch (err) {
          console.error(`Failed to embed ${row.table_name}.${row.field_name}:`, err);
          stats.errors++;
        }
      }

      // Embed financial_glossary
      const glossaryResult = await client.query(`SELECT id, term, abbreviation, definition, manufacturing_context FROM financial_glossary WHERE embedding IS NULL`);
      for (const row of glossaryResult.rows) {
        try {
          const text = `Term: ${row.term} | ${row.abbreviation || ''} | ${row.definition} | ${row.manufacturing_context || ''}`;
          const embedding = await embeddingService.generateEmbedding(text);
          await client.query(`UPDATE financial_glossary SET embedding = $1::vector WHERE id = $2`, [`[${embedding.join(',')}]`, row.id]);
          stats.financial_glossary++;
        } catch (err) {
          console.error(`Failed to embed term ${row.term}:`, err);
          stats.errors++;
        }
      }

      // Embed query_patterns
      const patternsResult = await client.query(`SELECT id, pattern_name, natural_language_query, manufacturing_context FROM query_patterns WHERE embedding IS NULL`);
      for (const row of patternsResult.rows) {
        try {
          const text = `Pattern: ${row.pattern_name} | ${row.natural_language_query} | ${row.manufacturing_context || ''}`;
          const embedding = await embeddingService.generateEmbedding(text);
          await client.query(`UPDATE query_patterns SET embedding = $1::vector WHERE id = $2`, [`[${embedding.join(',')}]`, row.id]);
          stats.query_patterns++;
        } catch (err) {
          console.error(`Failed to embed pattern ${row.pattern_name}:`, err);
          stats.errors++;
        }
      }

      // Embed schema_metadata
      const schemaResult = await client.query(`SELECT id, table_name, display_name, description, location FROM schema_metadata WHERE embedding IS NULL`);
      for (const row of schemaResult.rows) {
        try {
          const text = `Table: ${row.table_name} | ${row.display_name || ''} | ${row.description || ''} | Location: ${row.location || ''}`;
          const embedding = await embeddingService.generateEmbedding(text);
          await client.query(`UPDATE schema_metadata SET embedding = $1::vector WHERE id = $2`, [`[${embedding.join(',')}]`, row.id]);
          stats.schema_metadata++;
        } catch (err) {
          console.error(`Failed to embed schema ${row.table_name}:`, err);
          stats.errors++;
        }
      }

      client.release();

      const total = stats.data_dictionary + stats.financial_glossary + stats.query_patterns + stats.schema_metadata;
      
      return NextResponse.json({
        success: true,
        message: `Generated ${total} embeddings (${stats.errors} errors)`,
        stats
      });
      
    } catch (error) {
      client.release();
      throw error;
    }
  } catch (error) {
    console.error('Embedding generation failed:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
