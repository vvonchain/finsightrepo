import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { INSIGHT_EVIDENCE_QUERIES } from '@/lib/evidence/sql-queries'
import { generatePivotTables } from '@/lib/evidence/pivot-generators'
import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'
import Papa from 'papaparse'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

interface EvidenceGenerationResult {
  success: boolean
  insightId: number
  transactionCount: number
  baselineExpected: number
  baselineActual: number
  baselineMatch: boolean
  variance: number
  variancePercentage: number
  files: {
    transactions: string
    pivots: string[]
  }
  stagingPath?: string
  error?: string
}

/**
 * POST /api/insights/[id]/evidence/generate
 * Generate evidence files for a specific insight
 * - Executes SQL query with filters
 * - Creates evidence_transactions.csv
 * - Generates 2 strategic pivot tables
 * - Validates baseline match
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const insightId = parseInt(params.id)
  
  console.log(`[Evidence Generate] Starting for insight #${insightId}`)
  
  try {
    // Get insight details from database
    const insightResult = await Database.query(
      `SELECT * FROM ai_insights WHERE id = $1`,
      [insightId]
    )
    
    if (insightResult.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: `Insight #${insightId} not found` },
        { status: 404 }
      )
    }
    
    const insight = insightResult.rows[0]
    
    // Get SQL query template for this insight
    const evidenceQuery = INSIGHT_EVIDENCE_QUERIES[insightId]
    if (!evidenceQuery) {
      return NextResponse.json(
        { success: false, error: `No evidence query defined for insight #${insightId}` },
        { status: 400 }
      )
    }
    
    console.log(`[Evidence Generate] Executing SQL query...`)
    console.log(`[Evidence Generate] Filters:`, evidenceQuery.filters)
    
    // Execute SQL query to get transaction evidence
    const evidenceResult = await Database.query(evidenceQuery.sqlQuery)
    const transactions = evidenceResult.rows
    
    console.log(`[Evidence Generate] Found ${transactions.length} transactions`)
    
    if (transactions.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No transactions found matching filters' },
        { status: 400 }
      )
    }
    
    // Calculate baseline from evidence with robust numeric coercion and FAIL-FAST on invalid data
    let baselineActual = 0
    const invalidRows: string[] = []
    
    for (const row of transactions) {
      const amount = parseFloat(row.amount_yearly)
      if (isNaN(amount) || amount === null || amount === undefined) {
        invalidRows.push(row.p2p_transaction_id || 'unknown')
      } else {
        baselineActual += amount
      }
    }
    
    // FAIL-FAST: Reject evidence generation if ANY transaction has invalid amount
    if (invalidRows.length > 0) {
      console.error(`[Evidence Generate] FAILED: ${invalidRows.length} transactions have invalid amount_yearly`)
      console.error(`[Evidence Generate] Invalid invoices:`, invalidRows.slice(0, 10))
      return NextResponse.json(
        { 
          success: false, 
          error: `Data quality failure: ${invalidRows.length} transactions have invalid or missing amount_yearly values. Evidence cannot be generated with incomplete data.`,
          invalidCount: invalidRows.length,
          sampleInvalidInvoices: invalidRows.slice(0, 10)
        },
        { status: 400 }
      )
    }
    
    if (baselineActual === 0) {
      return NextResponse.json(
        { success: false, error: 'Baseline sum is zero - possible data quality issue' },
        { status: 400 }
      )
    }
    
    // Get expected baseline from insight (annualized_baseline or calculated from years)
    const baselineExpected = parseFloat(insight.annualized_baseline) || 0
    
    // Calculate variance
    const variance = Math.abs(baselineActual - baselineExpected)
    const variancePercentage = baselineExpected > 0 
      ? (variance / baselineExpected) * 100 
      : 0
    
    const baselineMatch = variancePercentage < 1 // Allow 1% variance
    
    console.log(`[Evidence Generate] Baseline validation:`, {
      expected: baselineExpected,
      actual: baselineActual,
      variance,
      variancePercentage: `${variancePercentage.toFixed(2)}%`,
      match: baselineMatch
    })
    
    // Generate CSV content for transactions using PapaParse for proper encoding
    const transactionsCsv = Papa.unparse(transactions, {
      quotes: true,
      header: true
    })
    
    // Generate 2 strategic pivot tables
    const { pivot1Csv, pivot2Csv } = await generatePivotTables(
      transactions,
      evidenceQuery.strategicPivots
    )
    
    // Create slug from insight title
    const slug = insight.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50)
    
    // Create staging directory (not in public/evidence-approved yet - requires approval workflow)
    const stagingDir = join(process.cwd(), 'evidence-staging', `insight_${insightId}_${slug}`)
    await mkdir(stagingDir, { recursive: true })
    
    // Write CSV files to staging directory
    const transactionsPath = join(stagingDir, 'evidence_transactions.csv')
    const pivot1Path = join(stagingDir, `pivot_${evidenceQuery.strategicPivots.pivot1.type}.csv`)
    const pivot2Path = join(stagingDir, `pivot_${evidenceQuery.strategicPivots.pivot2.type}.csv`)
    
    await writeFile(transactionsPath, transactionsCsv, 'utf-8')
    await writeFile(pivot1Path, pivot1Csv, 'utf-8')
    await writeFile(pivot2Path, pivot2Csv, 'utf-8')
    
    console.log(`[Evidence Generate] Files written to staging directory: ${stagingDir}`)
    
    // Create validation report
    const validationReport = {
      insight_id: insightId,
      insight_title: insight.title,
      generation_timestamp: new Date().toISOString(),
      transaction_count: transactions.length,
      baseline_validation: {
        expected_baseline: baselineExpected,
        actual_total: baselineActual,
        variance,
        variance_percentage: variancePercentage,
        match: baselineMatch
      },
      filter_criteria: evidenceQuery.filters,
      baseline_method: evidenceQuery.baselineMethod,
      strategic_pivots: [
        {
          type: evidenceQuery.strategicPivots.pivot1.type,
          rationale: evidenceQuery.strategicPivots.pivot1.rationale,
          file: `pivot_${evidenceQuery.strategicPivots.pivot1.type}.csv`
        },
        {
          type: evidenceQuery.strategicPivots.pivot2.type,
          rationale: evidenceQuery.strategicPivots.pivot2.rationale,
          file: `pivot_${evidenceQuery.strategicPivots.pivot2.type}.csv`
        }
      ]
    }
    
    const validationPath = join(stagingDir, 'validation_report.json')
    await writeFile(validationPath, JSON.stringify(validationReport, null, 2), 'utf-8')
    
    const result: EvidenceGenerationResult = {
      success: true,
      insightId,
      transactionCount: transactions.length,
      baselineExpected,
      baselineActual,
      baselineMatch,
      variance,
      variancePercentage,
      files: {
        transactions: 'evidence_transactions.csv',
        pivots: [
          `pivot_${evidenceQuery.strategicPivots.pivot1.type}.csv`,
          `pivot_${evidenceQuery.strategicPivots.pivot2.type}.csv`
        ]
      },
      stagingPath: `evidence-staging/insight_${insightId}_${slug}`
    }
    
    return NextResponse.json(result)
    
  } catch (error: any) {
    console.error(`[Evidence Generate] Error:`, error)
    return NextResponse.json(
      {
        success: false,
        insightId,
        error: error.message
      },
      { status: 500 }
    )
  }
}

// Removed manual CSV generation - using PapaParse for robust CSV encoding

/**
 * GET /api/insights/[id]/evidence/generate
 * Get evidence generation status
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const insightId = parseInt(params.id)
  
  try {
    // Check staging directory for latest evidence
    const stagingBaseDir = join(process.cwd(), 'evidence-staging')
    const fs = await import('fs/promises')
    
    try {
      const dirs = await fs.readdir(stagingBaseDir)
      const matchingDirs = dirs.filter(d => d.startsWith(`insight_${insightId}_`))
      
      if (matchingDirs.length > 0) {
        const latestDir = matchingDirs.sort().reverse()[0]
        const validationPath = join(stagingBaseDir, latestDir, 'validation_report.json')
        const validationContent = await fs.readFile(validationPath, 'utf-8')
        const validation = JSON.parse(validationContent)
        
        return NextResponse.json({
          success: true,
          exists: true,
          status: 'staging',
          validation
        })
      }
    } catch {}
    
    return NextResponse.json({
      success: true,
      exists: false,
      message: 'No evidence files generated yet for this insight'
    })
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}
