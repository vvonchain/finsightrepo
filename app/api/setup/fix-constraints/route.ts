import { NextResponse } from 'next/server';
import Database from '@/lib/database';

export async function POST() {
  try {
    const client = await Database.getClient();
    try {
      // Add UNIQUE constraint to query_patterns.pattern_name if it doesn't exist
      await client.query(`
        ALTER TABLE query_patterns 
        ADD CONSTRAINT query_patterns_pattern_name_key UNIQUE (pattern_name)
      `);
      
      client.release();
      
      return NextResponse.json({
        success: true,
        message: 'Constraints added successfully'
      });
    } catch (error: any) {
      // If constraint already exists, that's fine
      if (error.message?.includes('already exists')) {
        client.release();
        return NextResponse.json({
          success: true,
          message: 'Constraints already exist'
        });
      }
      client.release();
      throw error;
    }
  } catch (error) {
    console.error('Constraint update failed:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 });
  }
}
