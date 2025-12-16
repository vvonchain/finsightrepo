import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import Database from '@/lib/database';

export async function GET() {
  try {
    await requireAuth();
    
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id,
          title,
          category,
          annualized_baseline,
          savings_amount,
          approval_status,
          created_at
        FROM ai_insights
        ORDER BY id ASC
      `);
      
      return NextResponse.json({
        success: true,
        insights: result.rows
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin Insights] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch insights' },
      { status: 500 }
    );
  }
}
