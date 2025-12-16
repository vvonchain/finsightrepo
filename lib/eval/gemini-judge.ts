import { generateText } from 'ai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { GeminiJudgeRequest, GeminiJudgeResponse, EvidenceRow } from './types'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY || ''
})

const JUDGE_SYSTEM_PROMPT = `You are a CFO-grade financial analytics evaluation expert. Your job is to critically analyze AI chat responses about manufacturing overhead and procurement data.

Evaluate each response on these dimensions (score 0-10 each):

1. **Accuracy** (0-10): Are the numbers correct? Do the totals match the evidence? Are YoY calculations correct (sign, percentage, absolute change)?

2. **Data Completeness** (0-10): Does the response cover all relevant dimensions (entity, cost group, commodity, supplier, temporal)? Are key metrics included?

3. **SQL Correctness** (0-10): If SQL is provided, is it valid? Does it query the right tables (baanspending for supplier/commodity, coupaspending for entity/temporal)? Are filters applied correctly?

4. **Response Quality** (0-10): Is the narrative clear and CFO-appropriate? Are insights actionable? Is formatting professional?

Identify CRITICAL ISSUES that would cause a FAIL:
- Wrong numbers (>5% deviation from evidence)
- Wrong YoY direction (claimed increase when actually decrease)
- "No data found" when evidence shows data exists
- Query routed to wrong table
- Missing key dimensions mentioned in query

IMPORTANT: You MUST respond with ONLY a valid JSON object. No markdown, no explanation, just the JSON object:
{"score":7,"analysis":{"accuracy":8,"dataCompleteness":7,"sqlCorrectness":8,"responseQuality":6,"criticalIssues":[],"recommendations":["Add more context"],"overallVerdict":"PASS"}}`

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelayMs: number = 2000
): Promise<T> {
  let lastError: Error | null = null
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error
      
      const status = error?.status || error?.statusCode
      if ((status === 429 || status === 503) && attempt < maxRetries) {
        const delay = initialDelayMs * Math.pow(2, attempt)
        console.log(`[GeminiJudge] Rate limited, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`)
        await sleep(delay)
        continue
      }
      
      throw error
    }
  }
  
  throw lastError
}

export async function evaluateWithGemini(request: GeminiJudgeRequest): Promise<GeminiJudgeResponse> {
  try {
    const evidenceSummary = formatEvidenceSummary(request.evidenceData, request.aggregatedTotals)
    
    const prompt = `${JUDGE_SYSTEM_PROMPT}

---
QUERY: "${request.query}"
EXPECTED CATEGORY: ${request.expectedCategory}

SQL QUERY:
${request.sqlQuery || 'No SQL captured'}

RESPONSE TO EVALUATE:
${request.response.substring(0, 3000)}

EVIDENCE DATA (${request.aggregatedTotals?.recordCount || request.evidenceData.length} total records):
${evidenceSummary}

---
Evaluate this response. Return JSON only.`

    const result = await retryWithBackoff(async () => {
      return await generateText({
        model: openrouter('openai/gpt-5.2-chat'),
        prompt,
        temperature: 0.3
      })
    }, 3, 2000)
    
    const responseText = result.text
    
    console.log(`[GeminiJudge] Raw response (first 500 chars): ${responseText.substring(0, 500)}`)
    
    let jsonText = responseText
    
    const codeBlockMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (codeBlockMatch) {
      jsonText = codeBlockMatch[1].trim()
    } else {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        jsonText = jsonMatch[0]
      }
    }
    
    jsonText = jsonText.replace(/[\x00-\x1F\x7F]/g, ' ')
    jsonText = jsonText.replace(/,\s*}/g, '}').replace(/,\s*]/g, ']')
    jsonText = jsonText.replace(/\n/g, ' ').replace(/\r/g, ' ')
    jsonText = jsonText.replace(/\t/g, ' ')
    jsonText = jsonText.replace(/"\s*:\s*'([^']*)'/g, '": "$1"')
    
    let parsed: { score?: number; analysis?: Record<string, unknown> }
    try {
      parsed = JSON.parse(jsonText)
    } catch (parseError) {
      console.error(`[GeminiJudge] JSON parse failed. Attempting advanced recovery...`)
      
      const scoreMatch = responseText.match(/"score"\s*:\s*(\d+(?:\.\d+)?)/)
      const verdictMatch = responseText.match(/"overallVerdict"\s*:\s*"(PASS|FAIL|NEEDS_REVIEW)"/)
      const accuracyMatch = responseText.match(/"accuracy"\s*:\s*(\d+(?:\.\d+)?)/)
      const completenessMatch = responseText.match(/"dataCompleteness"\s*:\s*(\d+(?:\.\d+)?)/)
      const sqlMatch = responseText.match(/"sqlCorrectness"\s*:\s*(\d+(?:\.\d+)?)/)
      const qualityMatch = responseText.match(/"responseQuality"\s*:\s*(\d+(?:\.\d+)?)/)
      
      const criticalIssuesMatch = responseText.match(/"criticalIssues"\s*:\s*\[([\s\S]*?)\]/)
      let criticalIssues: string[] = []
      if (criticalIssuesMatch && criticalIssuesMatch[1]) {
        const issuesStr = criticalIssuesMatch[1]
        const issueMatches = issuesStr.match(/"([^"]+)"/g)
        if (issueMatches) {
          criticalIssues = issueMatches.map(m => m.replace(/"/g, ''))
        }
      }
      
      if (scoreMatch || accuracyMatch) {
        const avgScore = scoreMatch 
          ? parseFloat(scoreMatch[1])
          : Math.round((
              (parseFloat(accuracyMatch?.[1] || '5') +
               parseFloat(completenessMatch?.[1] || '5') +
               parseFloat(sqlMatch?.[1] || '5') +
               parseFloat(qualityMatch?.[1] || '5')) / 4
            ))
        
        const verdict = verdictMatch?.[1] || (avgScore >= 6 ? 'PASS' : 'FAIL')
        
        parsed = {
          score: avgScore,
          analysis: {
            accuracy: parseFloat(accuracyMatch?.[1] || '5'),
            dataCompleteness: parseFloat(completenessMatch?.[1] || '5'),
            sqlCorrectness: parseFloat(sqlMatch?.[1] || '5'),
            responseQuality: parseFloat(qualityMatch?.[1] || '5'),
            criticalIssues: criticalIssues.length > 0 ? criticalIssues : ['JSON parsing required recovery'],
            recommendations: [],
            overallVerdict: verdict as 'PASS' | 'FAIL' | 'NEEDS_REVIEW'
          }
        }
        console.log(`[GeminiJudge] Recovery successful: score=${avgScore}, verdict=${verdict}`)
      } else {
        throw parseError
      }
    }
    
    const analysis = parsed.analysis as {
      accuracy?: number
      dataCompleteness?: number
      sqlCorrectness?: number
      responseQuality?: number
      criticalIssues?: string[]
      recommendations?: string[]
      overallVerdict?: 'PASS' | 'FAIL' | 'NEEDS_REVIEW'
    } | undefined
    
    return {
      score: parsed.score || 5,
      analysis: {
        accuracy: analysis?.accuracy ?? 5,
        dataCompleteness: analysis?.dataCompleteness ?? 5,
        sqlCorrectness: analysis?.sqlCorrectness ?? 5,
        responseQuality: analysis?.responseQuality ?? 5,
        criticalIssues: analysis?.criticalIssues ?? [],
        recommendations: analysis?.recommendations ?? [],
        overallVerdict: analysis?.overallVerdict ?? 'NEEDS_REVIEW'
      }
    }
  } catch (error) {
    console.error('[GeminiJudge] Error:', error)
    return {
      score: 0,
      analysis: {
        accuracy: 0,
        dataCompleteness: 0,
        sqlCorrectness: 0,
        responseQuality: 0,
        criticalIssues: [`Evaluation failed: ${(error as Error).message}`],
        recommendations: ['Manual review required'],
        overallVerdict: 'NEEDS_REVIEW'
      }
    }
  }
}

interface AggregatedTotals {
  totalSpend: number
  recordCount: number
  entityCount?: number
  supplierCount?: number
  yearRange?: string
}

function formatEvidenceSummary(data: EvidenceRow[], aggregatedTotals?: AggregatedTotals): string {
  if (!data || data.length === 0) return 'No evidence data'
  
  const columns = Object.keys(data[0])
  const header = columns.join(' | ')
  const separator = columns.map(() => '---').join(' | ')
  
  const rows = data.slice(0, 15).map(row => 
    columns.map(col => {
      const val = row[col]
      if (val === null || val === undefined) return '-'
      if (typeof val === 'number') {
        if (Math.abs(val) >= 1000) return `$${(val / 1000000).toFixed(2)}M`
        return val.toFixed(2)
      }
      return String(val).substring(0, 30)
    }).join(' | ')
  )
  
  let summary = `| ${header} |\n| ${separator} |\n`
  rows.forEach(row => {
    summary += `| ${row} |\n`
  })
  
  if (data.length > 15) {
    summary += `\n... and ${data.length - 15} more rows`
  }
  
  if (aggregatedTotals) {
    summary += `\n\n**AUTHORITATIVE TOTALS (use these for accuracy checks):**`
    summary += `\n- TOTAL SPEND: $${(aggregatedTotals.totalSpend / 1000000).toFixed(2)}M`
    summary += `\n- RECORD COUNT: ${aggregatedTotals.recordCount}`
    if (aggregatedTotals.entityCount) summary += `\n- ENTITY COUNT: ${aggregatedTotals.entityCount}`
    if (aggregatedTotals.supplierCount) summary += `\n- SUPPLIER COUNT: ${aggregatedTotals.supplierCount}`
    if (aggregatedTotals.yearRange) summary += `\n- YEAR RANGE: ${aggregatedTotals.yearRange}`
  } else {
    const spendColumn = columns.find(c => ['total_spend', 'amount', 'reporting_total'].some(s => c.includes(s)))
    if (spendColumn) {
      const totalSpend = data.reduce((sum, row) => sum + (parseFloat(String(row[spendColumn])) || 0), 0)
      summary += `\n\nTOTAL SPEND: $${(totalSpend / 1000000).toFixed(2)}M across ${data.length} records`
    }
  }
  
  return summary
}

export async function batchEvaluate(
  requests: GeminiJudgeRequest[],
  options?: { delayMs?: number; maxConcurrent?: number }
): Promise<GeminiJudgeResponse[]> {
  const { delayMs = 2000, maxConcurrent = 2 } = options || {}
  const results: GeminiJudgeResponse[] = []
  
  for (let i = 0; i < requests.length; i += maxConcurrent) {
    const batch = requests.slice(i, i + maxConcurrent)
    const batchResults = await Promise.all(batch.map(req => evaluateWithGemini(req)))
    results.push(...batchResults)
    
    if (i + maxConcurrent < requests.length) {
      await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }
  
  return results
}
