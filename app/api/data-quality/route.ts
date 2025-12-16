import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/dal';
import { Database } from '@/lib/database';

interface DataQualityMetrics {
  summary: {
    totalTransactions: number;
    fullHierarchyCount: number;
    financialOnlyCount: number;
    operationalOnlyCount: number;
    orphanCount: number;
    fullHierarchyPercentage: number;
    dataCompletenessScore: number;
  };
  byDimension: {
    hfm_entity: { populated: number; missing: number; percentage: number };
    cost_center: { populated: number; missing: number; percentage: number };
    commodity: { populated: number; missing: number; percentage: number };
    supplier: { populated: number; missing: number; percentage: number };
  };
  topGaps: Array<{
    dimension: string;
    issue: string;
    transactionCount: number;
    potentialValue: number;
  }>;
}

export async function GET(request: NextRequest) {
  try {
    await requireAuth();

    const client = await Database.getClient();

    try {
      const factTables = [
        'fact_full_hierarchy',
        'fact_financial_only',
        'fact_operational_only',
        'fact_orphan'
      ];

      const tableMetrics = await Promise.all(
        factTables.map(async (table) => {
          const result = await client.query(
            `SELECT COUNT(*) as count, COALESCE(SUM(amount_yearly), 0) as total_value FROM ${table}`
          );
          return {
            table,
            count: parseInt(result.rows[0].count, 10),
            totalValue: parseFloat(result.rows[0].total_value)
          };
        })
      );

      const totalTransactions = tableMetrics.reduce((sum, m) => sum + m.count, 0);
      const fullHierarchyCount = tableMetrics[0].count;
      const financialOnlyCount = tableMetrics[1].count;
      const operationalOnlyCount = tableMetrics[2].count;
      const orphanCount = tableMetrics[3].count;

      const fullHierarchyPercentage = totalTransactions > 0 
        ? (fullHierarchyCount / totalTransactions) * 100 
        : 0;

      const dataCompletenessScore = totalTransactions > 0
        ? ((fullHierarchyCount * 100 + financialOnlyCount * 66 + operationalOnlyCount * 66 + orphanCount * 33) / totalTransactions) / 100
        : 0;

      const dimensionColumns = ['hfm_entity', 'cost_center', 'commodity', 'supplier'];
      
      const dimensionMetrics = await Promise.all(
        dimensionColumns.map(async (dimension) => {
          const allTablesQuery = factTables.map(table => 
            `SELECT '${table}' as source_table, 
                    COUNT(*) as total,
                    COUNT(CASE WHEN ${dimension} IS NOT NULL AND ${dimension} != '' THEN 1 END) as populated,
                    COUNT(CASE WHEN ${dimension} IS NULL OR ${dimension} = '' THEN 1 END) as missing
             FROM ${table}`
          ).join(' UNION ALL ');

          const result = await client.query(`
            SELECT 
              SUM(total) as total,
              SUM(populated) as populated,
              SUM(missing) as missing
            FROM (${allTablesQuery}) combined
          `);

          const row = result.rows[0];
          const total = parseInt(row.total, 10);
          const populated = parseInt(row.populated, 10);
          const missing = parseInt(row.missing, 10);
          const percentage = total > 0 ? (populated / total) * 100 : 0;

          return {
            dimension,
            populated,
            missing,
            percentage
          };
        })
      );

      const byDimension = {
        hfm_entity: dimensionMetrics[0],
        cost_center: dimensionMetrics[1],
        commodity: dimensionMetrics[2],
        supplier: dimensionMetrics[3]
      };

      const topGapsQuery = `
        WITH gap_analysis AS (
          SELECT 
            'hfm_entity' as dimension,
            'Missing HFM Entity' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_financial_only
          WHERE hfm_entity IS NULL OR hfm_entity = ''
          
          UNION ALL
          
          SELECT 
            'hfm_entity' as dimension,
            'Missing HFM Entity' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_orphan
          WHERE hfm_entity IS NULL OR hfm_entity = ''
          
          UNION ALL
          
          SELECT 
            'cost_center' as dimension,
            'Missing Cost Center' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_full_hierarchy
          WHERE cost_center IS NULL OR cost_center = ''
          
          UNION ALL
          
          SELECT 
            'cost_center' as dimension,
            'Missing Cost Center' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_financial_only
          WHERE cost_center IS NULL OR cost_center = ''
          
          UNION ALL
          
          SELECT 
            'commodity' as dimension,
            'Missing Commodity' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_financial_only
          WHERE commodity IS NULL OR commodity = ''
          
          UNION ALL
          
          SELECT 
            'commodity' as dimension,
            'Missing Commodity' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_orphan
          WHERE commodity IS NULL OR commodity = ''
          
          UNION ALL
          
          SELECT 
            'supplier' as dimension,
            'Missing Supplier' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_financial_only
          WHERE supplier IS NULL OR supplier = ''
          
          UNION ALL
          
          SELECT 
            'supplier' as dimension,
            'Missing Supplier' as issue,
            COUNT(*) as transaction_count,
            COALESCE(SUM(amount_yearly), 0) as potential_value
          FROM fact_orphan
          WHERE supplier IS NULL OR supplier = ''
        )
        SELECT 
          dimension,
          issue,
          SUM(transaction_count)::INTEGER as transaction_count,
          SUM(potential_value)::NUMERIC(15,2) as potential_value
        FROM gap_analysis
        WHERE transaction_count > 0
        GROUP BY dimension, issue
        ORDER BY potential_value DESC
        LIMIT 10
      `;

      const topGapsResult = await client.query(topGapsQuery);
      
      const topGaps = topGapsResult.rows.map(row => ({
        dimension: row.dimension,
        issue: row.issue,
        transactionCount: parseInt(row.transaction_count, 10),
        potentialValue: parseFloat(row.potential_value)
      }));

      const metrics: DataQualityMetrics = {
        summary: {
          totalTransactions,
          fullHierarchyCount,
          financialOnlyCount,
          operationalOnlyCount,
          orphanCount,
          fullHierarchyPercentage: Math.round(fullHierarchyPercentage * 100) / 100,
          dataCompletenessScore: Math.round(dataCompletenessScore * 100) / 100
        },
        byDimension: {
          hfm_entity: {
            populated: byDimension.hfm_entity.populated,
            missing: byDimension.hfm_entity.missing,
            percentage: Math.round(byDimension.hfm_entity.percentage * 100) / 100
          },
          cost_center: {
            populated: byDimension.cost_center.populated,
            missing: byDimension.cost_center.missing,
            percentage: Math.round(byDimension.cost_center.percentage * 100) / 100
          },
          commodity: {
            populated: byDimension.commodity.populated,
            missing: byDimension.commodity.missing,
            percentage: Math.round(byDimension.commodity.percentage * 100) / 100
          },
          supplier: {
            populated: byDimension.supplier.populated,
            missing: byDimension.supplier.missing,
            percentage: Math.round(byDimension.supplier.percentage * 100) / 100
          }
        },
        topGaps
      };

      return NextResponse.json(metrics);

    } finally {
      client.release();
    }

  } catch (error) {
    console.error('Data quality metrics error:', error);
    
    if (error instanceof Error && error.message.includes('Unauthorized')) {
      return NextResponse.json(
        { error: 'Unauthorized - Please sign in' },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to retrieve data quality metrics' },
      { status: 500 }
    );
  }
}
