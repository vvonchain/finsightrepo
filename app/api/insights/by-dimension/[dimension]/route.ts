import { NextRequest, NextResponse } from 'next/server';
import Database from '@/lib/database';

const VALID_DIMENSIONS = [
  'supplier',
  'commodity',
  'cost_center',
  'hfm_entity',
  'hfm_cost_group',
  'fim_account',
  'account'
] as const;

type DimensionType = typeof VALID_DIMENSIONS[number];

const TABLE_MAP: Record<DimensionType, string> = {
  supplier: 'mv_insights_by_supplier',
  commodity: 'mv_insights_by_commodity',
  cost_center: 'mv_insights_by_cost_center',
  hfm_entity: 'mv_insights_by_hfm_entity',
  hfm_cost_group: 'mv_insights_by_hfm_cost_group',
  fim_account: 'mv_insights_by_fim_account',
  account: 'mv_insights_by_account'
};

export async function GET(
  request: NextRequest,
  { params }: { params: { dimension: string } }
) {
  try {
    const { dimension } = params;
    
    if (!VALID_DIMENSIONS.includes(dimension as DimensionType)) {
      return NextResponse.json(
        { error: `Invalid dimension. Must be one of: ${VALID_DIMENSIONS.join(', ')}` },
        { status: 400 }
      );
    }

    const tableName = TABLE_MAP[dimension as DimensionType];
    const { searchParams } = new URL(request.url);
    
    const minInsights = parseInt(searchParams.get('min_insights') || '0');
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 1000);
    const offset = parseInt(searchParams.get('offset') || '0');
    const sortBy = searchParams.get('sort_by') || 'total_savings';
    const sortOrderParam = searchParams.get('sort_order') || 'DESC';

    const validSortColumns = ['insight_count', 'total_savings', 'avg_savings_per_insight', 'avg_confidence'];
    const sortColumn = validSortColumns.includes(sortBy) ? sortBy : 'total_savings';
    
    const validSortOrders = ['ASC', 'DESC'];
    const sortOrder = validSortOrders.includes(sortOrderParam.toUpperCase()) ? sortOrderParam.toUpperCase() : 'DESC';

    const client = await Database.getClient();
    try {
      const query = `
        SELECT *
        FROM ${tableName}
        WHERE insight_count >= $1
        ORDER BY ${sortColumn} ${sortOrder} NULLS LAST
        LIMIT $2 OFFSET $3
      `;

      const countQuery = `
        SELECT COUNT(*) as total
        FROM ${tableName}
        WHERE insight_count >= $1
      `;

      const [dataResult, countResult] = await Promise.all([
        client.query(query, [minInsights, limit, offset]),
        client.query(countQuery, [minInsights])
      ]);

      return NextResponse.json({
        dimension,
        data: dataResult.rows,
        pagination: {
          total: parseInt(countResult.rows[0].total),
          limit,
          offset,
          hasMore: offset + dataResult.rows.length < parseInt(countResult.rows[0].total)
        },
        metadata: {
          table: tableName,
          sortBy: sortColumn,
          sortOrder
        }
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('Error fetching dimension insights:', error);
    return NextResponse.json(
      { error: 'Failed to fetch dimension insights', details: error.message },
      { status: 500 }
    );
  }
}
