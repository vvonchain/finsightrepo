import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import Database from '@/lib/database';
import { readFileSync } from 'fs';
import { join } from 'path';

export async function POST() {
  try {
    await requireAuth();
    
    // Execute the SQL update script
    const sqlPath = join(process.cwd(), 'attached_assets', 'insight-numbers-update.sql');
    const sql = readFileSync(sqlPath, 'utf-8');
    
    const client = await Database.getClient();
    
    try {
      // Execute the full SQL script
      await client.query(sql);
      
      // Get count of updated insights
      const result = await client.query('SELECT COUNT(*) as count FROM ai_insights');
      const count = parseInt(result.rows[0].count);
      
      return NextResponse.json({
        success: true,
        message: `Updated ${count} insights successfully`,
        count
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin] Update numbers error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update insight numbers' },
      { status: 500 }
    );
  }
}
