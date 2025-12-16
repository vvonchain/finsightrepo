import { NextResponse } from 'next/server';
import Database from '@/lib/database';

export async function POST() {
  try {
    console.log('Setting up metadata and context tables...');
    await Database.setupMetadataAndContextTables();
    
    // Verify tables were created
    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name IN ('data_dictionary', 'schema_metadata', 'financial_glossary', 'query_patterns', 'conversation_context')
        ORDER BY table_name
      `);
      
      const tables = result.rows.map((row: any) => row.table_name);
      
      // Check if ai_insights governance columns were added
      const columnCheck = await client.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = 'ai_insights' 
        AND column_name IN ('governance_status', 'review_notes', 'data_source_trace', 'source_tables', 'source_query')
        ORDER BY column_name
      `);
      
      const columns = columnCheck.rows.map((row: any) => row.column_name);
      
      client.release();
      
      return NextResponse.json({
        success: true,
        message: 'Metadata and context tables setup completed',
        created_tables: tables,
        added_columns: columns
      });
      
    } catch (error) {
      client.release();
      throw error;
    }
  } catch (error) {
    console.error('Setup failed:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
