import { NextRequest, NextResponse } from 'next/server'
import { streamlinedPipeline } from '@/lib/query-pipeline/streamlined-pipeline'
import { evaluateWithGemini } from '@/lib/eval/gemini-judge'
import { EvalResult, EvidenceRow, EvalBatchRun } from '@/lib/eval/types'
import { ALL_VALID_QUERIES, getQueryById } from '@/lib/eval/query-set'
import { Database } from '@/lib/database'
import { nanoid } from 'nanoid'

export const runtime = 'nodejs'
export const maxDuration = 300

interface DataRow {
  [key: string]: string | number | null | undefined
}

interface BatchRequest {
  queryIds?: number[]
  runAll?: boolean
  includeGeminiScoring?: boolean
  delayBetweenQueriesMs?: number
}

export async function POST(req: NextRequest) {
  try {
    const body: BatchRequest = await req.json()
    const batchId = nanoid()
    const startTime = Date.now()
    
    let queriesToRun = ALL_VALID_QUERIES
    if (body.queryIds && body.queryIds.length > 0) {
      queriesToRun = body.queryIds
        .map(id => getQueryById(id))
        .filter((q): q is NonNullable<typeof q> => q !== undefined && q.isValid)
    }
    
    console.log(`[EvalBatch] Starting batch ${batchId} with ${queriesToRun.length} queries`)
    
    const results: EvalResult[] = []
    let passedCount = 0
    let failedCount = 0
    
    for (let i = 0; i < queriesToRun.length; i++) {
      const evalQuery = queriesToRun[i]
      const queryStartTime = Date.now()
      
      console.log(`[EvalBatch] [${i + 1}/${queriesToRun.length}] Running query #${evalQuery.id}: "${evalQuery.query.substring(0, 50)}..."`)
      
      try {
        const pipelineOutput = await streamlinedPipeline.execute({ query: evalQuery.query })
        const queryResult = pipelineOutput.result
        const sqlEvidence = queryResult.sqlEvidence
        
        const sqlQuery = sqlEvidence?.sql || null
        const sqlTable = (sqlEvidence?.tablesTouched?.[0]) || queryResult.metadata.tablesTouched[0] || null
        const tablesTouched = sqlEvidence?.tablesTouched || queryResult.metadata.tablesTouched || []
        const metadata = queryResult.metadata as Record<string, unknown>
        const queryIntent = (metadata?.intent as string) || queryResult.metadata?.strategy || null
        const resolvedEntities = metadata?.entities || null
        const entitiesObj = (metadata?.entities || {}) as Record<string, unknown>
        const dataScope = {
          years: metadata?.years || entitiesObj?.years,
          entity: entitiesObj?.hfmEntity,
          costGroup: entitiesObj?.costGroup,
          commodity: entitiesObj?.commodity,
          supplier: entitiesObj?.supplier,
          limit: metadata?.limit
        }
        const pipelineMetadata = {
          strategy: queryResult.metadata?.strategy,
          tablesTouched,
          executionTimeMs: queryResult.metadata?.executionTimeMs,
          ruleMatched: metadata?.ruleMatched,
          responseFormat: metadata?.responseFormat
        }
        const rawData: DataRow[] = queryResult.data || []
        
        const allEvidence: EvidenceRow[] = rawData.map((row: DataRow) => {
          const cleaned: EvidenceRow = {}
          for (const [key, value] of Object.entries(row)) {
            cleaned[key] = value as string | number | null
          }
          return cleaned
        })
        
        const top5Evidence: EvidenceRow[] = allEvidence.slice(0, 5)
        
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
        
        let geminiScore = 0
        let geminiAnalysis: {
          accuracy: number
          dataCompleteness: number
          sqlCorrectness: number
          responseQuality: number
          criticalIssues: string[]
          recommendations: string[]
          overallVerdict: 'PASS' | 'FAIL' | 'NEEDS_REVIEW'
        } = {
          accuracy: 0,
          dataCompleteness: 0,
          sqlCorrectness: 0,
          responseQuality: 0,
          criticalIssues: [],
          recommendations: [],
          overallVerdict: 'NEEDS_REVIEW'
        }
        
        if (body.includeGeminiScoring !== false) {
          try {
            const judgeResult = await evaluateWithGemini({
              query: evalQuery.query,
              response: queryResult.formattedResponse || '',
              sqlQuery,
              evidenceData: allEvidence,
              expectedCategory: evalQuery.category,
              aggregatedTotals: aggregatedEvidence || undefined
            })
            geminiScore = judgeResult.score
            geminiAnalysis = judgeResult.analysis
            
            const delayMs = body.delayBetweenQueriesMs || 1500
            if (i < queriesToRun.length - 1) {
              await new Promise(resolve => setTimeout(resolve, delayMs))
            }
          } catch (judgeError) {
            console.error(`[EvalBatch] Gemini scoring failed for query #${evalQuery.id}:`, judgeError)
          }
        }
        
        const responseTimeMs = Date.now() - queryStartTime
        
        const evalResult: EvalResult = {
          queryId: evalQuery.id,
          query: evalQuery.query,
          category: evalQuery.category,
          mode: evalQuery.mode,
          response: queryResult.formattedResponse || '',
          responseTimeMs,
          sqlQuery,
          sqlTable,
          top5Evidence,
          aggregatedEvidence,
          rawTransactionCount: rawData.length,
          geminiScore,
          geminiAnalysis,
          executedAt: new Date().toISOString(),
          evalVersion: '1.0.0'
        }
        
        results.push(evalResult)
        
        const totalSpendReturned = aggregatedEvidence?.totalSpend || 0
        
        try {
          await Database.query(`
            INSERT INTO eval_results (
              batch_id, query_id, query, category, mode, response, response_time_ms,
              sql_query, sql_table, top5_evidence, aggregated_evidence, raw_transaction_count,
              gemini_score, gemini_analysis, executed_at, eval_version,
              tables_touched, query_intent, resolved_entities, data_scope, pipeline_metadata,
              row_count, total_spend_returned
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
          `, [
            batchId, evalResult.queryId, evalResult.query, evalResult.category, evalResult.mode,
            evalResult.response, evalResult.responseTimeMs, evalResult.sqlQuery, evalResult.sqlTable,
            JSON.stringify(evalResult.top5Evidence), JSON.stringify(evalResult.aggregatedEvidence),
            evalResult.rawTransactionCount, evalResult.geminiScore, JSON.stringify(evalResult.geminiAnalysis),
            evalResult.executedAt, evalResult.evalVersion,
            tablesTouched, queryIntent, JSON.stringify(resolvedEntities), JSON.stringify(dataScope),
            JSON.stringify(pipelineMetadata), rawData.length, totalSpendReturned
          ])
        } catch (dbError) {
          console.error(`[EvalBatch] Failed to save result to database:`, dbError)
        }
        
        if (geminiAnalysis.overallVerdict === 'PASS') {
          passedCount++
        } else if (geminiAnalysis.overallVerdict === 'FAIL') {
          failedCount++
        }
        
      } catch (queryError) {
        console.error(`[EvalBatch] Query #${evalQuery.id} failed:`, queryError)
        
        const errorResult: EvalResult = {
          queryId: evalQuery.id,
          query: evalQuery.query,
          category: evalQuery.category,
          mode: evalQuery.mode,
          response: `Error: ${(queryError as Error).message}`,
          responseTimeMs: Date.now() - queryStartTime,
          sqlQuery: null,
          sqlTable: null,
          top5Evidence: [],
          aggregatedEvidence: null,
          rawTransactionCount: 0,
          geminiScore: 0,
          geminiAnalysis: {
            accuracy: 0,
            dataCompleteness: 0,
            sqlCorrectness: 0,
            responseQuality: 0,
            criticalIssues: [`Query execution failed: ${(queryError as Error).message}`],
            recommendations: ['Debug query execution'],
            overallVerdict: 'FAIL'
          },
          executedAt: new Date().toISOString(),
          evalVersion: '1.0.0'
        }
        results.push(errorResult)
        
        try {
          await Database.query(`
            INSERT INTO eval_results (
              batch_id, query_id, query, category, mode, response, response_time_ms,
              sql_query, sql_table, top5_evidence, aggregated_evidence, raw_transaction_count,
              gemini_score, gemini_analysis, executed_at, eval_version,
              tables_touched, query_intent, resolved_entities, data_scope, pipeline_metadata,
              row_count, total_spend_returned
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
          `, [
            batchId, errorResult.queryId, errorResult.query, errorResult.category, errorResult.mode,
            errorResult.response, errorResult.responseTimeMs, errorResult.sqlQuery, errorResult.sqlTable,
            JSON.stringify(errorResult.top5Evidence), JSON.stringify(errorResult.aggregatedEvidence),
            errorResult.rawTransactionCount, errorResult.geminiScore, JSON.stringify(errorResult.geminiAnalysis),
            errorResult.executedAt, errorResult.evalVersion,
            [], null, null, null, null, 0, 0
          ])
        } catch (dbError) {
          console.error(`[EvalBatch] Failed to save error result to database:`, dbError)
        }
        
        failedCount++
      }
      
      if (body.delayBetweenQueriesMs && i < queriesToRun.length - 1) {
        await new Promise(resolve => setTimeout(resolve, body.delayBetweenQueriesMs))
      }
    }
    
    const totalTimeMs = Date.now() - startTime
    const avgScore = results.length > 0 ? results.reduce((sum, r) => sum + r.geminiScore, 0) / results.length : 0
    
    const batchRun: EvalBatchRun = {
      id: batchId,
      runName: `Eval Run ${new Date().toISOString().split('T')[0]}`,
      totalQueries: queriesToRun.length,
      completedQueries: results.length,
      passedQueries: passedCount,
      failedQueries: failedCount,
      avgScore,
      status: 'completed',
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date().toISOString(),
      results
    }
    
    console.log(`[EvalBatch] Completed batch ${batchId}: ${passedCount} passed, ${failedCount} failed, avg score ${avgScore.toFixed(1)}`)
    
    return NextResponse.json({
      success: true,
      batchRun,
      summary: {
        totalQueries: queriesToRun.length,
        passedQueries: passedCount,
        failedQueries: failedCount,
        needsReview: results.length - passedCount - failedCount,
        avgScore: avgScore.toFixed(2),
        totalTimeMs,
        avgResponseTimeMs: Math.round(totalTimeMs / results.length)
      }
    })
    
  } catch (error: unknown) {
    const err = error as Error
    console.error('[EvalBatch] Error:', err)
    return NextResponse.json({
      success: false,
      error: err.message || 'Unknown error'
    }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({
    availableQueries: ALL_VALID_QUERIES.length,
    categories: [...new Set(ALL_VALID_QUERIES.map(q => q.category))],
    endpoints: {
      runSingle: 'POST /api/eval/run-query',
      runBatch: 'POST /api/eval/batch',
      getQueries: 'GET /api/eval/run-query'
    },
    usage: {
      runAll: { runAll: true, includeGeminiScoring: true },
      runSpecific: { queryIds: [1, 2, 3], includeGeminiScoring: true },
      withDelay: { runAll: true, delayBetweenQueriesMs: 1000 }
    }
  })
}
