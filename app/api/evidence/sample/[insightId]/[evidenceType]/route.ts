import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { objectStorageClient } from '@/server/objectStorage'
import Papa from 'papaparse'

/**
 * Embedding and technical columns to filter from evidence data
 */
const EMBEDDING_COLUMNS = [
  'supplier_embedding',
  'supplier_embedding_768',
  'commodity_embedding',
  'commodity_embedding_768',
  'combined_text_embedding',
  'combined_text_embedding_768',
  'search_text',
  'supplier_e',
  'commodit',
  'combined_search_text',
  'combined_text_embe',
  'embedding',
  'vector',
  'search_vector',
  'tsv',
  'tsvector'
]

/**
 * Filter out embedding and technical columns from data (client-side backup)
 */
function filterEmbeddingColumns(data: any[]): any[] {
  if (!data || data.length === 0) return data
  
  return data.map(row => {
    const cleaned: any = {}
    Object.keys(row).forEach(key => {
      const isEmbeddingColumn = EMBEDDING_COLUMNS.some(
        embCol => key.toLowerCase().includes(embCol.toLowerCase())
      )
      
      if (!isEmbeddingColumn) {
        cleaned[key] = row[key]
      }
    })
    return cleaned
  })
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ insightId: string; evidenceType: string }> }
) {
  try {
    const { insightId: insightIdStr, evidenceType } = await params
    const insightId = parseInt(insightIdStr)

    // Check if this is a pivot table type (includes both pivot_* and validation_pivot_* types)
    const isPivotType = evidenceType.startsWith('pivot_') || evidenceType.startsWith('validation_pivot_')

    if (isPivotType) {
      // Handle pivot table evidence types
      return await handlePivotTableEvidence(insightId, evidenceType)
    }

    // Get insight evidence data and filter criteria
    const insightResult = await Database.query(
      `SELECT evidence_data_json, title, evidence_filter_criteria FROM ai_insights WHERE id = $1`,
      [insightId]
    )

    if (insightResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insightTitle = insightResult.rows[0].title

    // Parse evidence_data_json to extract filters (fallback)
    let evidenceData: any[] = []
    try {
      const rawData = insightResult.rows[0].evidence_data_json
      if (typeof rawData === 'string') {
        evidenceData = JSON.parse(rawData)
      } else if (Array.isArray(rawData)) {
        evidenceData = rawData
      }
    } catch (e) {
      console.warn('[EvidenceAPI] Could not parse evidence_data_json')
    }

    // PRIORITY: Use evidence_filter_criteria if available (more reliable than evidence_data_json)
    let filters: any = {}
    try {
      const filterCriteria = insightResult.rows[0].evidence_filter_criteria
      if (filterCriteria) {
        if (typeof filterCriteria === 'string') {
          filters = JSON.parse(filterCriteria)
        } else if (typeof filterCriteria === 'object') {
          filters = filterCriteria
        }
        console.log('[EvidenceAPI] Using evidence_filter_criteria:', filters)
      }
    } catch (e) {
      console.warn('[EvidenceAPI] Could not parse evidence_filter_criteria')
    }

    // Fallback to extracting filters from evidence_data_json if no filter criteria
    if (!filters || Object.keys(filters).length === 0) {
      filters = extractFilters(evidenceData)
      console.log('[EvidenceAPI] Using filters from evidence_data_json:', filters)
    }
    
    // Enhance filters with intelligent commodity detection
    await enhanceFiltersWithCommodityDetection(filters, insightTitle)

    // Query sample records based on evidence type
    // Route to the correct table based on evidenceType parameter
    let sampleData: any[] = []

    switch (evidenceType) {
      case 'procurement_to_pay':
      case 'p2p-combined':
        console.log('[EvidenceAPI] Querying procurement_to_pay table')
        sampleData = await getSampleP2P(filters)
        break
      case 'supplier_performance_metrics':
        sampleData = await getSampleSupplierMetrics(filters)
        break
      case 'cost_center_efficiency_metrics':
        sampleData = await getSampleCostCenterMetrics(filters)
        break
      case 'temporal_spend_trends':
        sampleData = await getSampleTemporalTrends(filters)
        break
      case 'baanspending':
        console.log('[EvidenceAPI] Querying baanspending table')
        // First try to get data from baanspending table using filters
        sampleData = await getSampleBaanSpending(filters)
        
        // If no data found from table query, fall back to evidence_data_json
        if (sampleData.length === 0 && evidenceData.length > 0) {
          console.log(`[EvidenceAPI] No baanspending matches found, falling back to evidence_data_json with ${evidenceData.length} records`)
          // Return up to 1000 records for display (reasonable cap while showing more than 100)
          sampleData = evidenceData
            .filter(row => !row._summary_row)
            .slice(0, 1000)
        }
        break
      case 'coupaspending':
      case 'coupa':
        console.log('[EvidenceAPI] Querying coupaspending table')
        sampleData = await getSampleCoupaSpending(filters)
        break
      default:
        return NextResponse.json(
          { error: 'Invalid evidence type' },
          { status: 400 }
        )
    }

    // Filter out embedding columns before returning (client-side backup)
    const cleanedData = filterEmbeddingColumns(sampleData)
    
    return NextResponse.json({
      success: true,
      evidenceType,
      recordCount: cleanedData.length,
      data: cleanedData
    })
  } catch (error: any) {
    console.error('[EvidenceAPI] Error fetching sample:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch sample data' },
      { status: 500 }
    )
  }
}

async function handlePivotTableEvidence(insightId: number, evidenceType: string): Promise<NextResponse> {
  try {
    // Get evidence file path from database
    const fileResult = await Database.query(
      `SELECT file_path, record_count, total_spend FROM insight_evidence_files 
       WHERE insight_id = $1 AND evidence_type = $2`,
      [insightId, evidenceType]
    )

    if (fileResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Evidence file not found' },
        { status: 404 }
      )
    }

    const { file_path, record_count, total_spend } = fileResult.rows[0]

    // Parse object storage path (format: /bucket_name/object_name)
    const pathParts = file_path.split('/')
    if (pathParts.length < 3) {
      throw new Error('Invalid file path format')
    }

    const bucketName = pathParts[1]
    const objectName = pathParts.slice(2).join('/')

    // Read CSV file from object storage
    const bucket = objectStorageClient.bucket(bucketName)
    const file = bucket.file(objectName)

    // Check if file exists
    const [exists] = await file.exists()
    if (!exists) {
      return NextResponse.json(
        { error: 'Evidence file not found in storage' },
        { status: 404 }
      )
    }

    // Download file content
    const [content] = await file.download()
    const csvContent = content.toString('utf-8')

    // Parse CSV using papaparse
    const parseResult = Papa.parse(csvContent, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true
    })

    if (parseResult.errors.length > 0) {
      console.error('[EvidenceAPI] CSV parse errors:', parseResult.errors)
    }

    // Filter out 2025 data - only show 2023-2024 for annualized baseline consistency
    const yearFilteredData = parseResult.data.filter((row: any) => {
      // Check various year column formats that might exist
      const year = row.year || row.Year || row.YEAR || 
                   row.fiscal_year || row.Fiscal_Year || row.FISCAL_YEAR ||
                   row.fiscal_year_number || row.Fiscal_Year_Number

      // If no year column found, keep the row (might be non-temporal pivot)
      if (!year) return true

      // Exclude 2025 data - use regex to extract 4-digit year from formats like "FY2024", "2023-Q4"
      let yearNum: number
      if (typeof year === 'number') {
        yearNum = year
      } else if (typeof year === 'string') {
        const match = year.match(/\d{4}/)
        if (!match) return true // Can't determine year, keep row
        yearNum = parseInt(match[0])
      } else {
        return true // Unknown format, keep row
      }

      return yearNum !== 2025
    })

    // CRITICAL FIX: Filter out embedding columns from pivot data before returning
    const filteredData = filterEmbeddingColumns(yearFilteredData)
    console.log(`[EvidenceAPI] Filtered embedding columns from pivot data: ${evidenceType}`)

    return NextResponse.json({
      success: true,
      evidenceType,
      recordCount: filteredData.length,
      data: filteredData,
      metadata: {
        file_path,
        total_spend,
        record_count,
        filtered_2025: true,
        filtered_embeddings: true,
        original_record_count: parseResult.data.length
      }
    })
  } catch (error: any) {
    console.error('[EvidenceAPI] Error handling pivot table evidence:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch pivot table data' },
      { status: 500 }
    )
  }
}

function extractFilters(evidenceData: any[]): any {
  const filters: any = {}

  const suppliers = evidenceData
    .filter(row => row.supplier && !row._summary_row)
    .map(row => row.supplier)
    .filter(Boolean)
  if (suppliers.length > 0) filters.suppliers = [...new Set(suppliers)]

  const commodities = evidenceData
    .filter(row => row.commodity && !row._summary_row)
    .map(row => row.commodity)
    .filter(Boolean)
  if (commodities.length > 0) filters.commodities = [...new Set(commodities)]

  const costCenters = evidenceData
    .filter(row => row.cost_center && !row._summary_row)
    .map(row => row.cost_center)
    .filter(Boolean)
  if (costCenters.length > 0) filters.costCenters = [...new Set(costCenters)]

  const hfmEntities = evidenceData
    .filter(row => row.hfm_entity && !row._summary_row)
    .map(row => row.hfm_entity)
    .filter(Boolean)
  if (hfmEntities.length > 0) filters.hfmEntities = [...new Set(hfmEntities)]

  const fimAccounts = evidenceData
    .filter(row => row.fim_account && !row._summary_row)
    .map(row => row.fim_account)
    .filter(Boolean)
  if (fimAccounts.length > 0) filters.fimAccounts = [...new Set(fimAccounts)]

  const summaryRow = evidenceData.find(row => row._summary_row === true)
  if (summaryRow) {
    if (summaryRow.year) filters.year = summaryRow.year
    if (summaryRow.quarter) filters.quarter = summaryRow.quarter
    if (summaryRow.month) filters.month = summaryRow.month
  }

  return filters
}

async function enhanceFiltersWithCommodityDetection(filters: any, insightTitle: string): Promise<void> {
  if (filters.suppliers && filters.suppliers.length > 0 && !filters.commodities) {
    try {
      const result = await Database.query(
        `SELECT commodity, 
                SUM(reporting_total::numeric) as total_spend,
                COUNT(*) as transaction_count
         FROM baanspending
         WHERE supplier = ANY($1)
         GROUP BY commodity
         ORDER BY total_spend DESC
         LIMIT 5`,
        [filters.suppliers]
      )

      if (result.rows.length > 0) {
        const primaryCommodity = result.rows[0].commodity
        const commodities = result.rows.map(row => row.commodity)
        
        const insightTitleLower = insightTitle.toLowerCase()
        
        if (insightTitleLower.includes('freight') || insightTitleLower.includes('logistics')) {
          const freightCommodities = commodities.filter(c => 
            c && (c.toLowerCase().includes('freight') || 
                  c.toLowerCase().includes('3pl') ||
                  c.toLowerCase().includes('logistics') ||
                  c.toLowerCase().includes('shipping'))
          )
          if (freightCommodities.length > 0) {
            filters.commodities = freightCommodities
          }
        } else if (insightTitleLower.includes('construction')) {
          const constructionCommodities = commodities.filter(c => 
            c && c.toLowerCase().includes('construction')
          )
          if (constructionCommodities.length > 0) {
            filters.commodities = constructionCommodities
          }
        } else {
          filters.commodities = [primaryCommodity]
        }
      }
    } catch (error) {
      console.error('[EvidenceAPI] Error in commodity detection:', error)
    }
  }
}

async function getSampleP2P(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  // Apply HFM entity filters
  if (filters.hfm_entities && filters.hfm_entities.length > 0) {
    conditions.push(`coupa_hfm_entity = ANY($${paramIndex})`)
    params.push(filters.hfm_entities)
    paramIndex++
  } else if (filters.hfmEntities && filters.hfmEntities.length > 0) {
    conditions.push(`coupa_hfm_entity = ANY($${paramIndex})`)
    params.push(filters.hfmEntities)
    paramIndex++
  }

  // Apply HFM cost group filters
  if (filters.hfm_cost_groups && filters.hfm_cost_groups.length > 0) {
    conditions.push(`coupa_hfm_cost_group = ANY($${paramIndex})`)
    params.push(filters.hfm_cost_groups)
    paramIndex++
  } else if (filters.costGroups && filters.costGroups.length > 0) {
    conditions.push(`coupa_hfm_cost_group = ANY($${paramIndex})`)
    params.push(filters.costGroups)
    paramIndex++
  }

  // Apply supplier filters
  if (filters.suppliers && filters.suppliers.length > 0) {
    conditions.push(`baan_supplier = ANY($${paramIndex})`)
    params.push(filters.suppliers)
    paramIndex++
  }

  // Apply commodity filters
  if (filters.commodities && filters.commodities.length > 0) {
    conditions.push(`baan_commodity = ANY($${paramIndex})`)
    params.push(filters.commodities)
    paramIndex++
  }

  // Apply year filter
  if (filters.year) {
    conditions.push(`baan_year = $${paramIndex}`)
    params.push(filters.year)
    paramIndex++
  }

  // Always exclude 2025 data for annualized baseline consistency
  conditions.push(`baan_year != 2025`)

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT 
      id,
      baan_invoice_created_date,
      baan_year,
      baan_month,
      baan_quarter,
      baan_commodity,
      baan_supplier,
      baan_reporting_total,
      baan_po_ship_to_city,
      coupa_cost_center,
      coupa_hfm_entity,
      coupa_amount
    FROM procurement_to_pay
    ${whereClause}
    ORDER BY baan_reporting_total DESC
    LIMIT 100
  `

  const result = await Database.query(query, params)
  return result.rows
}

async function getSampleSupplierMetrics(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  if (filters.suppliers && filters.suppliers.length > 0) {
    conditions.push(`supplier = ANY($${paramIndex})`)
    params.push(filters.suppliers)
    paramIndex++
  }

  if (filters.commodities && filters.commodities.length > 0) {
    conditions.push(`commodity = ANY($${paramIndex})`)
    params.push(filters.commodities)
    paramIndex++
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT *
    FROM supplier_performance_metrics
    ${whereClause}
    ORDER BY RANDOM()
    LIMIT 100
  `

  const result = await Database.query(query, params)
  return result.rows
}

async function getSampleCostCenterMetrics(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  if (filters.costCenters && filters.costCenters.length > 0) {
    conditions.push(`cost_center = ANY($${paramIndex})`)
    params.push(filters.costCenters)
    paramIndex++
  }

  if (filters.hfmEntities && filters.hfmEntities.length > 0) {
    conditions.push(`hfm_entity = ANY($${paramIndex})`)
    params.push(filters.hfmEntities)
    paramIndex++
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT *
    FROM cost_center_efficiency_metrics
    ${whereClause}
    ORDER BY RANDOM()
    LIMIT 100
  `

  const result = await Database.query(query, params)
  return result.rows
}

async function getSampleTemporalTrends(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  if (filters.hfmEntities && filters.hfmEntities.length > 0) {
    conditions.push(`hfm_entity = ANY($${paramIndex})`)
    params.push(filters.hfmEntities)
    paramIndex++
  }

  if (filters.commodities && filters.commodities.length > 0) {
    conditions.push(`commodity = ANY($${paramIndex})`)
    params.push(filters.commodities)
    paramIndex++
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT *
    FROM temporal_spend_trends
    ${whereClause}
    ORDER BY RANDOM()
    LIMIT 100
  `

  const result = await Database.query(query, params)
  return result.rows
}

async function getSampleBaanSpending(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  if (filters.suppliers && filters.suppliers.length > 0) {
    conditions.push(`supplier = ANY($${paramIndex})`)
    params.push(filters.suppliers)
    paramIndex++
  }

  if (filters.commodities && filters.commodities.length > 0) {
    conditions.push(`commodity = ANY($${paramIndex})`)
    params.push(filters.commodities)
    paramIndex++
  }

  if (filters.year) {
    conditions.push(`year = $${paramIndex}`)
    params.push(filters.year)
    paramIndex++
  }

  // Always exclude 2025 data for annualized baseline consistency
  conditions.push(`year != 2025`)

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT 
      invoice_created_date,
      year,
      month,
      quarter,
      commodity,
      description,
      supplier,
      reporting_total,
      po_ship_to_city,
      chart_of_accounts,
      invoice_number
    FROM baanspending
    ${whereClause}
    ORDER BY reporting_total DESC
    LIMIT 1000
  `

  const result = await Database.query(query, params)
  return result.rows
}

async function getSampleCoupaSpending(filters: any): Promise<any[]> {
  const conditions: string[] = []
  const params: any[] = []
  let paramIndex = 1

  if (filters.costCenters && filters.costCenters.length > 0) {
    conditions.push(`cost_center = ANY($${paramIndex})`)
    params.push(filters.costCenters)
    paramIndex++
  }

  if (filters.hfmEntities && filters.hfmEntities.length > 0) {
    conditions.push(`hfm_entity = ANY($${paramIndex})`)
    params.push(filters.hfmEntities)
    paramIndex++
  }

  if (filters.year) {
    conditions.push(`fiscal_year_number = $${paramIndex}`)
    params.push(filters.year)
    paramIndex++
  }

  // Always exclude 2025 data for annualized baseline consistency
  conditions.push(`fiscal_year_number != 2025`)

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const query = `
    SELECT 
      fiscal_year_number,
      fiscal_quarter_number,
      fiscal_year_month,
      fiscal_day,
      hfm_entity,
      hfm_cost_group,
      account,
      cost_center,
      transaction_type_code,
      reference,
      amount
    FROM coupaspending
    ${whereClause}
    ORDER BY amount DESC
    LIMIT 100
  `

  const result = await Database.query(query, params)
  return result.rows
}
