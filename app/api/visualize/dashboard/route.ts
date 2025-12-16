import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'

export const dynamic = 'force-dynamic'

interface DashboardRequest {
  year?: number | null
  entity?: string | null
}

export async function POST(request: NextRequest) {
  try {
    const body: DashboardRequest = await request.json()
    const { year, entity } = body
    
    const yearParam = year ? Number(year) : null
    const entityParam = entity && typeof entity === 'string' ? entity.trim() : null
    
    const [
      quarterlyResult,
      costGroupResult,
      entityResult,
      yearlyResult,
      supplierResult,
      commodityResult,
      availableYearsResult,
      availableEntitiesResult
    ] = await Promise.all([
      yearParam && entityParam
        ? Database.query(
            `SELECT 
              'FY' || fiscal_year_number || ' Q' || fiscal_quarter_number as quarter,
              SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_quarter_number IS NOT NULL 
              AND fiscal_year_number = $1 
              AND hfm_entity = $2
            GROUP BY fiscal_year_number, fiscal_quarter_number
            ORDER BY fiscal_year_number, fiscal_quarter_number
            LIMIT 20`,
            [yearParam, entityParam]
          )
        : yearParam
        ? Database.query(
            `SELECT 
              'FY' || fiscal_year_number || ' Q' || fiscal_quarter_number as quarter,
              SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_quarter_number IS NOT NULL 
              AND fiscal_year_number = $1
            GROUP BY fiscal_year_number, fiscal_quarter_number
            ORDER BY fiscal_year_number, fiscal_quarter_number
            LIMIT 20`,
            [yearParam]
          )
        : entityParam
        ? Database.query(
            `SELECT 
              'FY' || fiscal_year_number || ' Q' || fiscal_quarter_number as quarter,
              SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_quarter_number IS NOT NULL 
              AND hfm_entity = $1
            GROUP BY fiscal_year_number, fiscal_quarter_number
            ORDER BY fiscal_year_number, fiscal_quarter_number
            LIMIT 20`,
            [entityParam]
          )
        : Database.query(
            `SELECT 
              'FY' || fiscal_year_number || ' Q' || fiscal_quarter_number as quarter,
              SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_quarter_number IS NOT NULL
            GROUP BY fiscal_year_number, fiscal_quarter_number
            ORDER BY fiscal_year_number, fiscal_quarter_number
            LIMIT 20`
          ),
      
      yearParam && entityParam
        ? Database.query(
            `SELECT hfm_cost_group as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_cost_group IS NOT NULL 
              AND fiscal_year_number = $1 
              AND hfm_entity = $2
            GROUP BY hfm_cost_group
            ORDER BY value DESC
            LIMIT 10`,
            [yearParam, entityParam]
          )
        : yearParam
        ? Database.query(
            `SELECT hfm_cost_group as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_cost_group IS NOT NULL 
              AND fiscal_year_number = $1
            GROUP BY hfm_cost_group
            ORDER BY value DESC
            LIMIT 10`,
            [yearParam]
          )
        : entityParam
        ? Database.query(
            `SELECT hfm_cost_group as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_cost_group IS NOT NULL 
              AND hfm_entity = $1
            GROUP BY hfm_cost_group
            ORDER BY value DESC
            LIMIT 10`,
            [entityParam]
          )
        : Database.query(
            `SELECT hfm_cost_group as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_cost_group IS NOT NULL
            GROUP BY hfm_cost_group
            ORDER BY value DESC
            LIMIT 10`
          ),
      
      yearParam
        ? Database.query(
            `SELECT hfm_entity as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_entity IS NOT NULL AND fiscal_year_number = $1
            GROUP BY hfm_entity
            ORDER BY value DESC
            LIMIT 10`,
            [yearParam]
          )
        : Database.query(
            `SELECT hfm_entity as name, SUM(amount) as value
            FROM coupaspending
            WHERE hfm_entity IS NOT NULL
            GROUP BY hfm_entity
            ORDER BY value DESC
            LIMIT 10`
          ),
      
      entityParam
        ? Database.query(
            `SELECT 'FY' || fiscal_year_number as year, SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_year_number IS NOT NULL AND hfm_entity = $1
            GROUP BY fiscal_year_number
            ORDER BY fiscal_year_number`,
            [entityParam]
          )
        : Database.query(
            `SELECT 'FY' || fiscal_year_number as year, SUM(amount) as value
            FROM coupaspending
            WHERE fiscal_year_number IS NOT NULL
            GROUP BY fiscal_year_number
            ORDER BY fiscal_year_number`
          ),
      
      yearParam
        ? Database.query(
            `SELECT SPLIT_PART(supplier, '_US_', 1) as name, SUM(reporting_total) as value
            FROM baanspending
            WHERE supplier IS NOT NULL AND year = $1
            GROUP BY supplier
            ORDER BY value DESC
            LIMIT 10`,
            [yearParam]
          )
        : Database.query(
            `SELECT SPLIT_PART(supplier, '_US_', 1) as name, SUM(reporting_total) as value
            FROM baanspending
            WHERE supplier IS NOT NULL
            GROUP BY supplier
            ORDER BY value DESC
            LIMIT 10`
          ),
      
      yearParam
        ? Database.query(
            `SELECT commodity as name, SUM(reporting_total) as value
            FROM baanspending
            WHERE commodity IS NOT NULL AND year = $1
            GROUP BY commodity
            ORDER BY value DESC
            LIMIT 10`,
            [yearParam]
          )
        : Database.query(
            `SELECT commodity as name, SUM(reporting_total) as value
            FROM baanspending
            WHERE commodity IS NOT NULL
            GROUP BY commodity
            ORDER BY value DESC
            LIMIT 10`
          ),
      
      Database.query(
        `SELECT DISTINCT fiscal_year_number
        FROM coupaspending
        WHERE fiscal_year_number IS NOT NULL
        ORDER BY fiscal_year_number`
      ),
      
      Database.query(
        `SELECT DISTINCT hfm_entity
        FROM coupaspending
        WHERE hfm_entity IS NOT NULL
        ORDER BY hfm_entity`
      )
    ])
    
    const formatRows = (rows: any[]) => rows.map(row => ({
      ...row,
      value: parseFloat(row.value) || 0
    }))
    
    return NextResponse.json({
      quarterlySpend: formatRows(quarterlyResult.rows),
      costGroupBreakdown: formatRows(costGroupResult.rows),
      entityBreakdown: formatRows(entityResult.rows),
      yearlyTrend: formatRows(yearlyResult.rows),
      topSuppliers: formatRows(supplierResult.rows),
      topCommodities: formatRows(commodityResult.rows),
      availableYears: availableYearsResult.rows.map(r => r.fiscal_year_number),
      availableEntities: availableEntitiesResult.rows.map(r => r.hfm_entity)
    })
    
  } catch (error: any) {
    console.error('[Visualize Dashboard API] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch dashboard data' },
      { status: 500 }
    )
  }
}
