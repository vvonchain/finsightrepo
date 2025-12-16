import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import Database from '@/lib/database';

export async function POST() {
  try {
    await requireAuth();
    
    const client = await Database.getClient();
    
    try {
      // Clear sample query cache
      await client.query('TRUNCATE TABLE sample_query_cache');
      
      return NextResponse.json({
        success: true,
        message: 'Cache cleared successfully'
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin] Clear cache error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to clear cache' },
      { status: 500 }
    );
  }
}
