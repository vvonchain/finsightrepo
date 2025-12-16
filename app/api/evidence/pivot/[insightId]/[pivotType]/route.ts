import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { DataSourceRouter } from '@/lib/services/data-source-router'
import { FilterBuilder, FilterCriteria, TableColumnMapping } from '@/lib/services/filter-builder'

/**
 * FIX: Use shared FilterBuilder instead of custom buildFilterConditions
 * This ensures pivot queries use the SAME filter logic as evidence generation
 */
const filterBuilder = new FilterBuilder()

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ insightId: string; pivotType: string }> }
) {
  try {
    const { insightId: insightIdStr, pivotType } = await params
    const insightId = parseInt(insightIdStr)

    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    const validPivotTypes = ['supplier', 'entity', 'cost_group']
    if (!validPivotTypes.includes(pivotType)) {
      return NextResponse.json(
        { error: 'Invalid pivot type. Must be one of: supplier, entity, cost_group' },
        { status: 400 }
      )
    }

    // Get insight with filter criteria and baseline
    const insightResult = await Database.query(
      `SELECT 
        evidence_filter_criteria, 
        annualized_baseline,
        supplier,
        commodity,
        hfm_entity,
        hfm_cost_group,
        cost_center,
        evidence_source_table
       FROM ai_insights 
       WHERE id = $1`,
      [insightId]
    )

    if (insightResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insight = insightResult.rows[0]
    let filters: any = {}

    // Use evidence_filter_criteria if available
    try {
      const filterCriteria = insight.evidence_filter_criteria
      if (filterCriteria) {
        if (typeof filterCriteria === 'string') {
          filters = JSON.parse(filterCriteria)
        } else if (typeof filterCriteria === 'object') {
          filters = filterCriteria
        }
      }
    } catch (e) {
      console.warn('[PivotAPI] Could not parse evidence_filter_criteria')
    }

    // Fallback to individual columns if no filter criteria
    if (!filters || Object.keys(filters).length === 0) {
      filters = {
        supplier: insight.supplier,
        commodity: insight.commodity,
        hfm_entity: insight.hfm_entity,
        hfm_cost_group: insight.hfm_cost_group,
        cost_center: insight.cost_center
      }
      // Remove null/undefined values
      Object.keys(filters).forEach(key => {
        if (!filters[key]) delete filters[key]
      })
    }

    // FIX #3: Use DataSourceRouter to determine correct table
    console.log('[PivotAPI] Routing data source for filters:', filters)
    const router = new DataSourceRouter()
    let dataSource
    
    try {
      dataSource = await router.selectDataSource(filters as FilterCriteria)
      console.log('[PivotAPI] Selected data source:', {
        table: dataSource.table,
        recordCount: dataSource.recordCount,
        reason: dataSource.selectionReason
      })
    } catch (error: any) {
      console.error('[PivotAPI] DataSourceRouter failed:', error)
      // Fallback to evidence_source_table or baanspending
      const fallbackTable = insight.evidence_source_table || 'baanspending'
      console.warn(`[PivotAPI] Using fallback table: ${fallbackTable}`)
      
      dataSource = {
        table: fallbackTable as 'baanspending' | 'procurement_to_pay' | 'coupaspending',
        columnMapping: { table: fallbackTable, columns: {} },
        evidenceType: fallbackTable,
        recordCount: 0,
        totalSpend: 0,
        selectionReason: 'Fallback due to routing error'
      }
    }

    // FIX #1: Calculate FULL total from ALL transactions (not limited to top 10)
    // This is the baseline verification total
    const fullTotal = await calculateFullTotal(filters, dataSource.table, dataSource.columnMapping)
    console.log('[PivotAPI] Full transaction total (all records):', fullTotal)

    // Generate pivot based on type (may be limited for display)
    let pivotData: any[]
    switch (pivotType) {
      case 'supplier':
        pivotData = await generateSupplierPivot(filters, dataSource.table, dataSource.columnMapping)
        break
      case 'entity':
        pivotData = await generateEntityPivot(filters, dataSource.table, dataSource.columnMapping)
        break
      case 'cost_group':
        pivotData = await generateCostGroupPivot(filters, dataSource.table, dataSource.columnMapping)
        break
      default:
        return NextResponse.json(
          { error: 'Invalid pivot type' },
          { status: 400 }
        )
    }

    // FIX #1: Use FULL total for variance calculation (not limited pivot data)
    const totalFromTransactions = fullTotal.total_spend
    const annualizedBaseline = parseFloat(insight.annualized_baseline) || 0

    console.log('[PivotAPI] Variance calculation:', {
      totalFromTransactions,
      annualizedBaseline,
      pivotDisplayTotal: pivotData.reduce((sum, row) => sum + (row.total_spend || 0), 0),
      note: 'Using full transaction total for variance, not limited pivot display total'
    })

    // Calculate variance percentage
    let variancePercentage = 0
    if (annualizedBaseline > 0) {
      variancePercentage = Math.abs((totalFromTransactions - annualizedBaseline) / annualizedBaseline * 100)
    }

    // Determine variance status
    let varianceStatus: 'green' | 'yellow' | 'red' = 'green'
    if (variancePercentage > 10) {
      varianceStatus = 'red'
    } else if (variancePercentage >= 5) {
      varianceStatus = 'yellow'
    }

    // Add percentage of baseline to each row
    const pivotDataWithPercentage = pivotData.map(row => ({
      ...row,
      percentage_of_baseline: annualizedBaseline > 0 
        ? (row.total_spend / annualizedBaseline * 100) 
        : 0
    }))

    return NextResponse.json({
      success: true,
      pivotType,
      data: pivotDataWithPercentage,
      summary: {
        totalFromTransactions, // This is now the FULL total
        annualizedBaseline,
        variancePercentage,
        varianceStatus,
        recordCount: fullTotal.transaction_count, // Full record count
        dataSource: {
          table: dataSource.table,
          reason: dataSource.selectionReason
        }
      }
    })
  } catch (error: any) {
    console.error('[PivotAPI] Error generating pivot:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate pivot data' },
      { status: 500 }
    )
  }
}

/**
 * FIX #1: Calculate total spend from ALL filtered transactions (no LIMIT)
 * Uses shared FilterBuilder to ensure consistency with evidence generation
 */
async function calculateFullTotal(
  filters: FilterCriteria,
  tableName: string,
  columnMapping: TableColumnMapping
): Promise<{ total_spend: number; transaction_count: number }> {
  // Use shared FilterBuilder (same logic as evidence generation)
  const sqlFilter = filterBuilder.buildWhereClause(filters, columnMapping, 1)
  const whereClause = sqlFilter.whereClause.trim() ? `WHERE ${sqlFilter.whereClause}` : ''

  // Get the amount column name from mapping with table-specific fallbacks
  let amountColumn = columnMapping?.columns?.amount?.name
  if (!amountColumn) {
    if (tableName === 'procurement_to_pay') {
      amountColumn = 'baan_reporting_total'
    } else if (tableName === 'coupaspending') {
      amountColumn = 'amount'
    } else {
      amountColumn = 'reporting_total' // baanspending
    }
  }

  const query = `
    SELECT 
      COALESCE(SUM(${amountColumn}::numeric), 0) as total_spend,
      COUNT(*) as transaction_count
    FROM ${tableName}
    ${whereClause}
  `

  console.log('[PivotAPI] Full total query:', query, sqlFilter.params)
  const result = await Database.query(query, sqlFilter.params)
  
  return {
    total_spend: parseFloat(result.rows[0]?.total_spend) || 0,
    transaction_count: parseInt(result.rows[0]?.transaction_count) || 0
  }
}

/**
 * FIX #2 & #3: Generate supplier pivot using shared FilterBuilder
 */
async function generateSupplierPivot(
  filters: FilterCriteria,
  tableName: string,
  columnMapping: TableColumnMapping
): Promise<any[]> {
  // Use shared FilterBuilder (same logic as evidence generation)
  const sqlFilter = filterBuilder.buildWhereClause(filters, columnMapping, 1)
  const whereClause = sqlFilter.whereClause.trim() ? `WHERE ${sqlFilter.whereClause}` : ''

  // Get column names from mapping with table-specific fallbacks
  let supplierColumn = columnMapping?.columns?.supplier?.name
  if (!supplierColumn) {
    // Table-specific fallbacks
    if (tableName === 'procurement_to_pay') {
      supplierColumn = 'baan_supplier' // P2P uses baan_supplier
    } else if (tableName === 'coupaspending') {
      supplierColumn = 'supplier_name'
    } else {
      supplierColumn = 'supplier' // baanspending
    }
  }
  
  let amountColumn = columnMapping?.columns?.amount?.name
  if (!amountColumn) {
    if (tableName === 'procurement_to_pay') {
      amountColumn = 'baan_reporting_total'
    } else if (tableName === 'coupaspending') {
      amountColumn = 'amount'
    } else {
      amountColumn = 'reporting_total' // baanspending
    }
  }

  const query = `
    SELECT 
      ${supplierColumn} as label,
      SUM(${amountColumn}::numeric) as total_spend,
      COUNT(*) as transaction_count
    FROM ${tableName}
    ${whereClause}
    GROUP BY ${supplierColumn}
    ORDER BY total_spend DESC
    LIMIT 10
  `

  console.log('[PivotAPI] Supplier pivot query:', query, sqlFilter.params)
  const result = await Database.query(query, sqlFilter.params)
  
  return result.rows.map(row => ({
    label: row.label || 'Unknown',
    total_spend: parseFloat(row.total_spend) || 0,
    transaction_count: parseInt(row.transaction_count) || 0
  }))
}

/**
 * FIX #2 & #3: Generate entity pivot using shared FilterBuilder
 */
async function generateEntityPivot(
  filters: FilterCriteria,
  tableName: string,
  columnMapping: TableColumnMapping
): Promise<any[]> {
  // Use shared FilterBuilder (same logic as evidence generation)
  const sqlFilter = filterBuilder.buildWhereClause(filters, columnMapping, 1)
  const whereClause = sqlFilter.whereClause.trim() ? `WHERE ${sqlFilter.whereClause}` : ''

  // Get column names from mapping with table-specific fallbacks
  let entityColumn = columnMapping?.columns?.hfm_entity?.name
  if (!entityColumn) {
    // Table-specific fallbacks
    if (tableName === 'procurement_to_pay') {
      entityColumn = 'coupa_hfm_entity' // P2P uses coupa_hfm_entity
    } else if (tableName === 'coupaspending') {
      entityColumn = 'hfm_entity'
    } else {
      entityColumn = 'hfm_entity' // baanspending doesn't have this column
    }
  }
  
  let amountColumn = columnMapping?.columns?.amount?.name
  if (!amountColumn) {
    if (tableName === 'procurement_to_pay') {
      amountColumn = 'baan_reporting_total'
    } else if (tableName === 'coupaspending') {
      amountColumn = 'amount'
    } else {
      amountColumn = 'reporting_total' // baanspending
    }
  }

  const query = `
    SELECT 
      ${entityColumn} as label,
      SUM(${amountColumn}::numeric) as total_spend,
      COUNT(*) as transaction_count
    FROM ${tableName}
    ${whereClause}
    GROUP BY ${entityColumn}
    ORDER BY total_spend DESC
  `

  console.log('[PivotAPI] Entity pivot query:', query, sqlFilter.params)
  const result = await Database.query(query, sqlFilter.params)
  
  return result.rows.map(row => ({
    label: row.label || 'Unknown',
    total_spend: parseFloat(row.total_spend) || 0,
    transaction_count: parseInt(row.transaction_count) || 0
  }))
}

/**
 * FIX #2 & #3: Generate cost group pivot using shared FilterBuilder
 */
async function generateCostGroupPivot(
  filters: FilterCriteria,
  tableName: string,
  columnMapping: TableColumnMapping
): Promise<any[]> {
  // Use shared FilterBuilder (same logic as evidence generation)
  const sqlFilter = filterBuilder.buildWhereClause(filters, columnMapping, 1)
  const whereClause = sqlFilter.whereClause.trim() ? `WHERE ${sqlFilter.whereClause}` : ''

  // Get column names from mapping with table-specific fallbacks
  let costGroupColumn = columnMapping?.columns?.hfm_cost_group?.name
  if (!costGroupColumn) {
    // Table-specific fallbacks
    if (tableName === 'procurement_to_pay') {
      costGroupColumn = 'coupa_hfm_cost_group' // P2P uses coupa_hfm_cost_group
    } else if (tableName === 'coupaspending') {
      costGroupColumn = 'hfm_cost_group'
    } else {
      costGroupColumn = 'hfm_cost_group' // baanspending doesn't have this column
    }
  }
  
  let amountColumn = columnMapping?.columns?.amount?.name
  if (!amountColumn) {
    if (tableName === 'procurement_to_pay') {
      amountColumn = 'baan_reporting_total'
    } else if (tableName === 'coupaspending') {
      amountColumn = 'amount'
    } else {
      amountColumn = 'reporting_total' // baanspending
    }
  }

  const query = `
    SELECT 
      ${costGroupColumn} as label,
      SUM(${amountColumn}::numeric) as total_spend,
      COUNT(*) as transaction_count
    FROM ${tableName}
    ${whereClause}
    GROUP BY ${costGroupColumn}
    ORDER BY total_spend DESC
  `

  console.log('[PivotAPI] Cost group pivot query:', query, sqlFilter.params)
  const result = await Database.query(query, sqlFilter.params)
  
  return result.rows.map(row => ({
    label: row.label || 'Unknown',
    total_spend: parseFloat(row.total_spend) || 0,
    transaction_count: parseInt(row.transaction_count) || 0
  }))
}

