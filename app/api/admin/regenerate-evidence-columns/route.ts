import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { requireAuth } from '@/lib/dal'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

interface InsightEvidenceConfig {
  insightId: number
  title: string
  category: string
  focusType: 'commodity' | 'supplier' | 'efficiency' | 'general'
}

function detectInsightFocus(title: string, category: string): 'commodity' | 'supplier' | 'efficiency' | 'general' {
  const titleLower = title.toLowerCase()
  const categoryLower = category.toLowerCase()
  
  if (titleLower.includes('professional services') || 
      titleLower.includes('equipment') || 
      titleLower.includes('calibration') ||
      titleLower.includes('software') ||
      titleLower.includes('mro') ||
      titleLower.includes('janitorial') ||
      titleLower.includes('construction') ||
      titleLower.includes('industrial gas') ||
      titleLower.includes('facilities')) {
    return 'commodity'
  }
  
  if (titleLower.includes('supplier') || 
      titleLower.includes('cyient') ||
      titleLower.includes('volume deal')) {
    return 'supplier'
  }
  
  if (categoryLower.includes('efficiency') || 
      titleLower.includes('discount') ||
      titleLower.includes('streamlining') ||
      titleLower.includes('optimization')) {
    return 'efficiency'
  }
  
  return 'general'
}

function generateEvidenceSQL(config: InsightEvidenceConfig, existingSQL: string | null): string {
  const { focusType, title } = config
  const titleLower = title.toLowerCase()
  
  let baseColumns = `
    baan_invoice_created_date as transaction_date,
    COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
    baan_quarter_year as quarter,
    coupa_hfm_entity as hfm_entity,
    coupa_cost_center as cost_center,
    baan_commodity as commodity,
    baan_supplier as supplier,
    COALESCE(baan_reporting_total, coupa_amount) as spend_amount,
    baan_invoice_number as invoice_number`
  
  if (focusType === 'commodity') {
    baseColumns = `
    baan_invoice_created_date as transaction_date,
    COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
    baan_quarter_year as quarter,
    coupa_hfm_entity as hfm_entity,
    coupa_cost_center as cost_center,
    baan_commodity as commodity,
    baan_supplier as supplier,
    COALESCE(baan_reporting_total, coupa_amount) as spend_amount,
    baan_invoice_number as invoice_number`
  } else if (focusType === 'supplier') {
    baseColumns = `
    baan_invoice_created_date as transaction_date,
    COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
    baan_quarter_year as quarter,
    coupa_hfm_entity as hfm_entity,
    coupa_cost_center as cost_center,
    baan_commodity as commodity,
    baan_supplier as supplier,
    COALESCE(baan_reporting_total, coupa_amount) as spend_amount,
    baan_invoice_number as invoice_number`
  } else if (focusType === 'efficiency') {
    baseColumns = `
    baan_invoice_created_date as transaction_date,
    COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
    baan_quarter_year as quarter,
    coupa_hfm_entity as hfm_entity,
    coupa_cost_center as cost_center,
    baan_commodity as commodity,
    baan_supplier as supplier,
    COALESCE(baan_reporting_total, coupa_amount) as spend_amount,
    baan_invoice_number as invoice_number`
  }
  
  let whereClause = "WHERE baan_year IN (2023, 2024)"
  
  if (titleLower.includes('professional services')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Professional Services%' 
       OR baan_commodity ILIKE '%Consulting%' 
       OR baan_commodity ILIKE '%IT Services%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('software') || titleLower.includes('it optimization')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Software%' 
       OR baan_commodity ILIKE '%IT%' 
       OR baan_commodity ILIKE '%SaaS%'
       OR baan_commodity ILIKE '%Cloud%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('equipment maintenance') || titleLower.includes('calibration')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Equipment Maintenance%' 
       OR baan_commodity ILIKE '%Calibration%'
       OR baan_commodity ILIKE '%Material Handling Equipment%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('equipment rental')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Equipment Rental%' 
       OR baan_commodity ILIKE '%Rental%'
       OR baan_description ILIKE '%surcharge%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('volume deal') || titleLower.includes('cyient')) {
    whereClause = `WHERE baan_supplier ILIKE '%CYIENT%'
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('r&d') || titleLower.includes('streamlining')) {
    whereClause = `WHERE (baan_commodity ILIKE '%R&D%' 
       OR baan_commodity ILIKE '%Research%'
       OR baan_commodity ILIKE '%Development%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('facilities') || titleLower.includes('janitorial') || titleLower.includes('construction')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Janitorial%' 
       OR baan_commodity ILIKE '%Construction%'
       OR baan_commodity ILIKE '%Facilities%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('mro') || titleLower.includes('factory')) {
    whereClause = `WHERE (baan_commodity ILIKE '%MRO%' 
       OR baan_commodity ILIKE '%Factory%'
       OR baan_description ILIKE '%Factory Services%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('industrial gas')) {
    whereClause = `WHERE (baan_commodity ILIKE '%Industrial Gas%' 
       OR baan_commodity ILIKE '%Gas%')
      AND baan_year IN (2023, 2024)`
  } else if (titleLower.includes('payment discount') || titleLower.includes('early payment')) {
    whereClause = `WHERE baan_year IN (2023, 2024)
      AND COALESCE(baan_reporting_total, coupa_amount) > 1000`
  }
  
  return `SELECT ${baseColumns}
  FROM procurement_to_pay
  ${whereClause}
  ORDER BY transaction_date DESC
  LIMIT 100`
}

export async function POST(request: NextRequest) {
  try {
    await requireAuth()
    
    console.log('[Regenerate Evidence Columns] Starting regeneration...')
    
    const result = await Database.query(`
      SELECT id, title, category, evidence_sql
      FROM ai_insights
      WHERE archived_at IS NULL
      ORDER BY id ASC
    `)
    
    const insights = result.rows
    console.log(`[Regenerate Evidence Columns] Found ${insights.length} insights to process`)
    
    const results = {
      total: insights.length,
      success: 0,
      errors: 0,
      details: [] as Array<{ id: number; title: string; focusType: string; status: string; message?: string }>
    }
    
    for (const insight of insights) {
      try {
        const focusType = detectInsightFocus(insight.title, insight.category)
        
        const config: InsightEvidenceConfig = {
          insightId: insight.id,
          title: insight.title,
          category: insight.category,
          focusType
        }
        
        const newEvidenceSQL = generateEvidenceSQL(config, insight.evidence_sql)
        
        await Database.query(`
          UPDATE ai_insights
          SET 
            evidence_sql = $1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $2
        `, [newEvidenceSQL, insight.id])
        
        results.success++
        results.details.push({
          id: insight.id,
          title: insight.title,
          focusType,
          status: 'success'
        })
        
        console.log(`[Regenerate Evidence Columns] ✅ Insight #${insight.id} (${focusType}): Evidence SQL updated`)
      } catch (error) {
        results.errors++
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        results.details.push({
          id: insight.id,
          title: insight.title,
          focusType: 'unknown',
          status: 'error',
          message: errorMessage
        })
        console.error(`[Regenerate Evidence Columns] ❌ Insight #${insight.id}: Error - ${errorMessage}`)
      }
    }
    
    console.log('[Regenerate Evidence Columns] Regeneration complete:')
    console.log(`  ✅ Success: ${results.success}`)
    console.log(`  ❌ Errors: ${results.errors}`)
    
    return NextResponse.json({
      success: true,
      message: 'Evidence SQL regeneration complete with commodity and cost center columns',
      results
    })
  } catch (error) {
    console.error('[Regenerate Evidence Columns] Fatal error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to regenerate evidence SQL',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
