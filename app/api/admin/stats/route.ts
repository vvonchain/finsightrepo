import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import Database from '@/lib/database';

export async function GET() {
  try {
    await requireAuth();
    
    const client = await Database.getClient();
    
    try {
      // Get total insights
      const insightsResult = await client.query('SELECT COUNT(*) as count FROM ai_insights');
      const totalInsights = parseInt(insightsResult.rows[0].count);
      
      // Get total users
      const usersResult = await client.query('SELECT COUNT(*) as count FROM "user"');
      const totalUsers = parseInt(usersResult.rows[0].count);
      
      // Get pending responses
      const pendingResult = await client.query(
        'SELECT COUNT(*) as count FROM sample_query_responses WHERE approval_status = $1',
        ['pending']
      );
      const pendingResponses = parseInt(pendingResult.rows[0].count);
      
      // Get cache entries
      const cacheResult = await client.query(
        'SELECT COUNT(*) as count FROM sample_query_cache'
      );
      const cacheEntries = parseInt(cacheResult.rows[0]?.count || 0);
      
      return NextResponse.json({
        success: true,
        stats: {
          total_insights: totalInsights,
          total_users: totalUsers,
          pending_responses: pendingResponses,
          cache_entries: cacheEntries
        }
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin Stats] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch stats' },
      { status: 500 }
    );
  }
}
