import { generateText } from 'ai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY || ''
})

export interface QueryGeneratorRequest {
  query: string
  schemaContext?: string
  evidenceData?: any[]
}

export interface QueryGeneratorResponse {
  response: string
  reasoningTokens?: number
  totalTokens?: number
  error?: string
}

const SYSTEM_PROMPT = `You are a CFO-grade financial analytics assistant for manufacturing procurement data. 
You analyze spending, overhead costs, and procurement transactions for a bio lab manufacturing company.

Available tables:
- coupaspending: Primary for entity/temporal queries (hfm_entity, fiscal_year_number, quarter, amount, hfm_cost_group)  
- baanspending: Primary for supplier/commodity queries (supplier_name, commodity, amount)
- baan_coupa_matched: Cross-dimensional analysis (supplier + entity)

Respond with:
1. Clear executive summary with key findings (numbered, not bullets)
2. Specific dollar amounts with proper formatting ($X.XXM)
3. YoY comparisons where relevant
4. Actionable recommendations

Keep responses concise but data-driven.`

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
        console.log(`[GPT5MiniGenerator] Rate limited, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`)
        await sleep(delay)
        continue
      }
      
      throw error
    }
  }
  
  throw lastError
}

export async function generateQueryResponse(request: QueryGeneratorRequest): Promise<QueryGeneratorResponse> {
  try {
    const prompt = `${SYSTEM_PROMPT}

User Query: "${request.query}"

${request.evidenceData && request.evidenceData.length > 0 ? 
  `Available Evidence Data (${request.evidenceData.length} rows):
${JSON.stringify(request.evidenceData.slice(0, 10), null, 2)}` : ''}

Provide a professional response to this financial query.`

    const result = await retryWithBackoff(async () => {
      return await generateText({
        model: openrouter('openai/gpt-5-mini'),
        prompt,
        temperature: 0.4
      })
    }, 3, 2000)

    return {
      response: result.text,
      totalTokens: result.usage?.totalTokens
    }
  } catch (error) {
    console.error('[GPT5MiniGenerator] Error:', error)
    return {
      response: '',
      error: (error as Error).message
    }
  }
}

export async function batchGenerateResponses(
  queries: string[],
  options?: { delayMs?: number }
): Promise<QueryGeneratorResponse[]> {
  const { delayMs = 1500 } = options || {}
  const results: QueryGeneratorResponse[] = []

  for (let i = 0; i < queries.length; i++) {
    console.log(`[GPT5MiniGenerator] Generating response ${i + 1}/${queries.length}`)
    const result = await generateQueryResponse({ query: queries[i] })
    results.push(result)

    if (i < queries.length - 1) {
      await sleep(delayMs)
    }
  }

  return results
}
