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
          ROUND((savings_amount / NULLIF(annualized_baseline, 0)) * 100, 1) as savings_percent,
          approval_status,
          created_at
        FROM ai_insights
        ORDER BY id ASC
      `);
      
      // Convert to CSV
      const headers = ['ID', 'Title', 'Category', 'Baseline', 'Savings', 'Savings %', 'Status', 'Created'];
      const rows = result.rows.map(row => [
        row.id,
        `"${row.title}"`,
        row.category,
        row.annualized_baseline,
        row.savings_amount,
        row.savings_percent,
        row.approval_status,
        new Date(row.created_at).toISOString()
      ]);
      
      const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="insights-${new Date().toISOString().split('T')[0]}.csv"`
        }
      });
      
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('[Admin] Export error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to export insights' },
      { status: 500 }
    );
  }
}
