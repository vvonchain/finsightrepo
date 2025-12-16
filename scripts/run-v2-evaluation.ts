/**
 * V2 Evaluation Runner
 * 
 * Executes 50 real queries against the chat API, captures actual responses,
 * and stores results in database for LLM judge scoring.
 */

import { DatabaseClient as Database } from './lib/database-client'

interface EvaluationQuery {
  query: string
  category: string
  expectedIntent: string
}

// 50 diverse queries covering all major use cases
const EVALUATION_QUERIES: EvaluationQuery[] = [
  // Spend Intelligence (10 queries)
  { query: "Who are our top 5 suppliers?", category: "Spend Intelligence", expectedIntent: "supplier_ranking" },
  { query: "What is our total spend in 2024?", category: "Spend Intelligence", expectedIntent: "aggregation" },
  { query: "Show me monthly spending trends for 2024", category: "Spend Intelligence", expectedIntent: "time_series" },
  { query: "What are our top spending categories?", category: "Spend Intelligence", expectedIntent: "commodity_breakdown" },
  { query: "How much did we spend on IT services?", category: "Spend Intelligence", expectedIntent: "category_analysis" },
  { query: "Compare Q1 2024 vs Q1 2023 spending", category: "Spend Intelligence", expectedIntent: "temporal_comparison" },
  { query: "What's our average monthly spend?", category: "Spend Intelligence", expectedIntent: "aggregation" },
  { query: "Show spending by HFM entity", category: "Spend Intelligence", expectedIntent: "entity_breakdown" },
  { query: "Which supplier had the biggest increase in 2024?", category: "Spend Intelligence", expectedIntent: "supplier_analysis" },
  { query: "What's our year-over-year growth rate?", category: "Spend Intelligence", expectedIntent: "temporal_analysis" },
  
  // Supplier Intelligence (10 queries)
  { query: "Who is our largest supplier?", category: "Supplier Intelligence", expectedIntent: "supplier_ranking" },
  { query: "How many active suppliers do we have?", category: "Supplier Intelligence", expectedIntent: "aggregation" },
  { query: "Show me spending with ILENSYS TECHNOLOGIES", category: "Supplier Intelligence", expectedIntent: "supplier_analysis" },
  { query: "Which suppliers serve multiple entities?", category: "Supplier Intelligence", expectedIntent: "supplier_analysis" },
  { query: "What's our supplier concentration risk?", category: "Supplier Intelligence", expectedIntent: "supplier_analysis" },
  { query: "List suppliers with spending over $500K", category: "Supplier Intelligence", expectedIntent: "supplier_ranking" },
  { query: "Show quarterly trends for top 3 suppliers", category: "Supplier Intelligence", expectedIntent: "time_series" },
  { query: "Which suppliers only billed us once?", category: "Supplier Intelligence", expectedIntent: "supplier_analysis" },
  { query: "Compare CYIENT vs COGNIZANT spending", category: "Supplier Intelligence", expectedIntent: "supplier_comparison" },
  { query: "What categories does Kloeckner Metals supply?", category: "Supplier Intelligence", expectedIntent: "supplier_analysis" },
  
  // Category Analysis (10 queries)
  { query: "What's our spending on Professional Services?", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "Show me all commodity categories", category: "Category Analysis", expectedIntent: "category_list" },
  { query: "Which category has the highest spend?", category: "Category Analysis", expectedIntent: "commodity_breakdown" },
  { query: "Compare IT vs Manufacturing spend", category: "Category Analysis", expectedIntent: "category_comparison" },
  { query: "What percentage of spend is on Materials?", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "Show category spending trends over time", category: "Category Analysis", expectedIntent: "time_series" },
  { query: "Which categories are growing fastest?", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "List categories with declining spend", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "What's our average category spend?", category: "Category Analysis", expectedIntent: "aggregation" },
  { query: "Show top 5 categories by transaction count", category: "Category Analysis", expectedIntent: "commodity_breakdown" },
  
  // Temporal Trends (10 queries)
  { query: "Show spending by month for 2024", category: "Temporal Trends", expectedIntent: "time_series" },
  { query: "What was our highest spending month?", category: "Temporal Trends", expectedIntent: "temporal_analysis" },
  { query: "Compare Q4 2024 to Q4 2023", category: "Temporal Trends", expectedIntent: "temporal_comparison" },
  { query: "Show year-over-year growth by quarter", category: "Temporal Trends", expectedIntent: "temporal_analysis" },
  { query: "What's our quarterly average spend?", category: "Temporal Trends", expectedIntent: "aggregation" },
  { query: "Identify seasonal spending patterns", category: "Temporal Trends", expectedIntent: "temporal_analysis" },
  { query: "Show monthly variance from average", category: "Temporal Trends", expectedIntent: "temporal_analysis" },
  { query: "Which month had the lowest spend?", category: "Temporal Trends", expectedIntent: "temporal_analysis" },
  { query: "Compare first half vs second half of 2024", category: "Temporal Trends", expectedIntent: "temporal_comparison" },
  { query: "Show spending trends by fiscal quarter", category: "Temporal Trends", expectedIntent: "time_series" },
  
  // Entity & Hierarchy Analysis (10 queries)
  { query: "Show spending by HFM entity", category: "Entity Analysis", expectedIntent: "entity_breakdown" },
  { query: "Which entity has the highest spend?", category: "Entity Analysis", expectedIntent: "entity_analysis" },
  { query: "Compare PN5 entities spending", category: "Entity Analysis", expectedIntent: "entity_comparison" },
  { query: "What's the spend distribution across entities?", category: "Entity Analysis", expectedIntent: "entity_breakdown" },
  { query: "Show cost center breakdown", category: "Entity Analysis", expectedIntent: "entity_analysis" },
  { query: "Which entities use Cognizant?", category: "Entity Analysis", expectedIntent: "entity_analysis" },
  { query: "List entities with spend over $1M", category: "Entity Analysis", expectedIntent: "entity_breakdown" },
  { query: "Show entity spending trends", category: "Entity Analysis", expectedIntent: "time_series" },
  { query: "Compare manufacturing vs service entities", category: "Entity Analysis", expectedIntent: "entity_comparison" },
  { query: "What's our average entity spend?", category: "Entity Analysis", expectedIntent: "aggregation" },
]

interface APIResponse {
  success: boolean
  answer?: string
  confidence?: number
  executionTime?: number
  usedStrategy?: string
  error?: string
}

async function executeQuery(query: string, queryNumber: number): Promise<APIResponse> {
  const startTime = Date.now()
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-test-mode': 'true'
      },
      body: JSON.stringify({
        message: query,
        persona: 'quick',
        action: 'new'
      })
    })
    
    const responseTime = Date.now() - startTime
    
    if (!response.ok) {
      return {
        success: false,
        error: `HTTP ${response.status}: ${response.statusText}`
      }
    }
    
    // Read the streaming response
    const text = await response.text()
    
    // Extract final answer from stream
    const lines = text.split('\n').filter(line => line.startsWith('data: '))
    let finalAnswer = ''
    let confidence = 0
    let executionTime = 0
    let usedStrategy = ''
    
    for (const line of lines) {
      try {
        const data = JSON.parse(line.substring(6)) // Remove "data: " prefix
        if (data.type === 'final') {
          finalAnswer = data.answer || ''
          // Cap confidence at 1.0 to prevent numeric overflow (precision 5, scale 4)
          confidence = Math.min(data.confidence || 0, 1.0)
          executionTime = data.executionTime || 0
          usedStrategy = data.usedStrategy || ''
          break
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
    
    if (!finalAnswer) {
      return {
        success: false,
        error: 'No final answer in response'
      }
    }
    
    return {
      success: true,
      answer: finalAnswer,
      confidence,
      executionTime,
      usedStrategy
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    }
  }
}

async function runEvaluation() {
  console.log('🚀 Starting V2 Evaluation Run...\n')
  console.log(`Total queries: ${EVALUATION_QUERIES.length}`)
  console.log('=' .repeat(80) + '\n')
  
  // Create evaluation run record
  const runResult = await Database.query(
    `INSERT INTO eval_runs (version, description, total_queries) 
     VALUES ($1, $2, $3) 
     RETURNING id`,
    ['V2', 'Performance optimization evaluation with ResponseFormatter, PerformanceLogger, and SQL EXPLAIN analyzer', EVALUATION_QUERIES.length]
  )
  const runId = runResult.rows[0].id
  
  console.log(`📊 Evaluation Run ID: ${runId}\n`)
  
  let successCount = 0
  let failCount = 0
  let totalResponseTime = 0
  
  // Execute each query
  for (let i = 0; i < EVALUATION_QUERIES.length; i++) {
    const { query, category, expectedIntent } = EVALUATION_QUERIES[i]
    const queryNumber = i + 1
    
    console.log(`[${queryNumber}/${EVALUATION_QUERIES.length}] ${category}: "${query}"`)
    
    // Store query in database
    const queryResult = await Database.query(
      `INSERT INTO eval_queries (run_id, query_number, query_text, category, expected_intent) 
       VALUES ($1, $2, $3, $4, $5) 
       RETURNING id`,
      [runId, queryNumber, query, category, expectedIntent]
    )
    const queryId = queryResult.rows[0].id
    
    // Execute query
    const response = await executeQuery(query, queryNumber)
    
    if (response.success) {
      successCount++
      totalResponseTime += response.executionTime || 0
      
      console.log(`  ✅ Success (${response.executionTime}ms, confidence: ${(response.confidence || 0) * 100}%)`)
      console.log(`  📝 Answer: ${response.answer?.substring(0, 100)}...`)
      
      // Store response
      await Database.query(
        `INSERT INTO eval_responses (query_id, success, response_text, response_time_ms, confidence, used_strategy, execution_time_ms) 
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [queryId, true, response.answer, response.executionTime, response.confidence, response.usedStrategy, response.executionTime]
      )
    } else {
      failCount++
      console.log(`  ❌ Failed: ${response.error}`)
      
      // Store error
      await Database.query(
        `INSERT INTO eval_responses (query_id, success, error_message) 
         VALUES ($1, $2, $3)`,
        [queryId, false, response.error]
      )
    }
    
    console.log('')
    
    // Small delay to avoid overwhelming the server
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  
  // Update run statistics
  const avgResponseTime = successCount > 0 ? totalResponseTime / successCount : 0
  await Database.query(
    `UPDATE eval_runs 
     SET successful_queries = $1, failed_queries = $2, avg_response_time_ms = $3 
     WHERE id = $4`,
    [successCount, failCount, avgResponseTime, runId]
  )
  
  console.log('=' .repeat(80))
  console.log('📊 Evaluation Summary')
  console.log('=' .repeat(80))
  console.log(`Total Queries: ${EVALUATION_QUERIES.length}`)
  console.log(`Successful: ${successCount} (${((successCount / EVALUATION_QUERIES.length) * 100).toFixed(1)}%)`)
  console.log(`Failed: ${failCount} (${((failCount / EVALUATION_QUERIES.length) * 100).toFixed(1)}%)`)
  console.log(`Avg Response Time: ${avgResponseTime.toFixed(0)}ms`)
  console.log(`\n✅ Results saved to database (run_id: ${runId})`)
  console.log(`\nNext step: Run LLM judge scoring with: npm run eval:judge ${runId}`)
}

// Execute if run directly
if (require.main === module) {
  runEvaluation()
    .then(() => {
      console.log('\n✅ Evaluation complete!')
      process.exit(0)
    })
    .catch((error) => {
      console.error('\n❌ Evaluation failed:', error)
      process.exit(1)
    })
}

export { runEvaluation }
