import { NextRequest, NextResponse } from 'next/server'
import { streamlinedPipeline } from '@/lib/query-pipeline/streamlined-pipeline'
import { EvalResult, EvidenceRow } from '@/lib/eval/types'
import { getQueryById, ALL_VALID_QUERIES } from '@/lib/eval/query-set'

export const runtime = 'nodejs'
export const maxDuration = 120

interface EvalQueryRequest {
  queryId?: number
  query?: string
  mode?: 'quick' | 'pro'
  includeRawEvidence?: boolean
}

interface DataRow {
  [key: string]: string | number | null | undefined
}

export async function POST(req: NextRequest) {
  try {
    const body: EvalQueryRequest = await req.json()
    const startTime = Date.now()
    
    let query: string
    let mode: 'quick' | 'pro' = 'pro'
    let queryId: number = 0
    let category: string = 'Unknown'
    
    if (body.queryId) {
      const evalQuery = getQueryById(body.queryId)
      if (!evalQuery) {
        return NextResponse.json({ error: `Query ID ${body.queryId} not found` }, { status: 404 })
      }
      query = evalQuery.query
      mode = evalQuery.mode
      queryId = evalQuery.id
      category = evalQuery.category
    } else if (body.query) {
      query = body.query
      mode = body.mode || 'pro'
    } else {
      return NextResponse.json({ error: 'Either queryId or query is required' }, { status: 400 })
    }
    
    console.log(`[EvalRunner] Executing query #${queryId}: "${query}" (${mode} mode)`)
    
    const pipelineOutput = await streamlinedPipeline.execute({ query })
    
    const responseTimeMs = Date.now() - startTime
    
    const queryResult = pipelineOutput.result
    const sqlEvidence = queryResult.sqlEvidence
    
    const sqlQuery = sqlEvidence?.sql || null
    const sqlTable = (sqlEvidence?.tablesTouched?.[0]) || queryResult.metadata.tablesTouched[0] || null
    const rawData: DataRow[] = queryResult.data || []
    
    const top5Evidence: EvidenceRow[] = rawData.slice(0, 5).map((row: DataRow) => {
      const cleaned: EvidenceRow = {}
      for (const [key, value] of Object.entries(row)) {
        cleaned[key] = value as string | number | null
      }
      return cleaned
    })
    
    let aggregatedEvidence = null
    if (rawData.length > 0) {
      const spendColumn = Object.keys(rawData[0]).find((k: string) => 
        ['total_spend', 'amount', 'reporting_total', 'total'].some(s => k.toLowerCase().includes(s))
      )
      
      if (spendColumn) {
        const totalSpend = rawData.reduce((sum: number, row: DataRow) => sum + (parseFloat(String(row[spendColumn])) || 0), 0)
        
        const entityColumn = Object.keys(rawData[0]).find((k: string) => k.toLowerCase().includes('entity'))
        const supplierColumn = Object.keys(rawData[0]).find((k: string) => k.toLowerCase().includes('supplier'))
        const yearColumn = Object.keys(rawData[0]).find((k: string) => ['fiscal_year', 'year', 'fiscal_year_number'].includes(k.toLowerCase()))
        
        const uniqueEntities = entityColumn ? new Set(rawData.map((r: DataRow) => r[entityColumn])).size : undefined
        const uniqueSuppliers = supplierColumn ? new Set(rawData.map((r: DataRow) => r[supplierColumn])).size : undefined
        
        let yearRange: string | undefined
        if (yearColumn) {
          const years = rawData.map((r: DataRow) => parseInt(String(r[yearColumn]))).filter((y: number) => !isNaN(y))
          if (years.length > 0) {
            const minYear = Math.min(...years)
            const maxYear = Math.max(...years)
            yearRange = minYear === maxYear ? `FY${minYear}` : `FY${minYear}-FY${maxYear}`
          }
        }
        
        aggregatedEvidence = {
          totalSpend,
          recordCount: rawData.length,
          entityCount: uniqueEntities,
          supplierCount: uniqueSuppliers,
          yearRange
        }
      }
    }
    
    const evalResult: Partial<EvalResult> = {
      queryId,
      query,
      category,
      mode,
      response: queryResult.formattedResponse || '',
      responseTimeMs,
      sqlQuery,
      sqlTable,
      top5Evidence,
      aggregatedEvidence,
      rawTransactionCount: rawData.length,
      executedAt: new Date().toISOString(),
      evalVersion: '1.0.0'
    }
    
    return NextResponse.json({
      success: true,
      result: evalResult,
      rawDataSample: body.includeRawEvidence ? rawData.slice(0, 20) : undefined
    })
    
  } catch (error: unknown) {
    const err = error as Error
    console.error('[EvalRunner] Error:', err)
    return NextResponse.json({
      success: false,
      error: err.message || 'Unknown error',
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const queryId = searchParams.get('queryId')
  
  if (queryId) {
    const evalQuery = getQueryById(parseInt(queryId))
    if (!evalQuery) {
      return NextResponse.json({ error: `Query ID ${queryId} not found` }, { status: 404 })
    }
    return NextResponse.json({ query: evalQuery })
  }
  
  return NextResponse.json({
    totalQueries: ALL_VALID_QUERIES.length,
    queries: ALL_VALID_QUERIES.map(q => ({
      id: q.id,
      query: q.query,
      category: q.category,
      mode: q.mode
    }))
  })
}
