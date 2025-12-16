/**
 * Demo V2 Evaluation (10 queries)
 * Quick demonstration of the evaluation system
 */

import { DatabaseClient as Database } from './lib/database-client'
import { openai } from '@ai-sdk/openai'
import { generateText } from 'ai'
import * as fs from 'fs'

// 10 diverse demo queries
const DEMO_QUERIES = [
  { query: "Who are our top 5 suppliers?", category: "Spend Intelligence", expectedIntent: "supplier_ranking" },
  { query: "What is our total spend in 2024?", category: "Spend Intelligence", expectedIntent: "aggregation" },
  { query: "Show me monthly spending trends for 2024", category: "Spend Intelligence", expectedIntent: "time_series" },
  { query: "How much did we spend on IT services?", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "Compare Q1 2024 vs Q1 2023 spending", category: "Temporal Trends", expectedIntent: "temporal_comparison" },
  { query: "Show spending by HFM entity", category: "Entity Analysis", expectedIntent: "entity_breakdown" },
  { query: "List suppliers with spending over $500K", category: "Supplier Intelligence", expectedIntent: "supplier_ranking" },
  { query: "What's our spending on Professional Services?", category: "Category Analysis", expectedIntent: "category_analysis" },
  { query: "Show spending by month for 2024", category: "Temporal Trends", expectedIntent: "time_series" },
  { query: "Which entity has the highest spend?", category: "Entity Analysis", expectedIntent: "entity_analysis" },
]

async function executeQuery(query: string): Promise<any> {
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
    
    const text = await response.text()
    const lines = text.split('\n').filter(line => line.startsWith('data: '))
    
    for (const line of lines) {
      try {
        const data = JSON.parse(line.substring(6))
        if (data.type === 'final') {
          return {
            success: true,
            answer: data.answer || '',
            confidence: data.confidence || 0,
            executionTime: data.executionTime || 0,
            usedStrategy: data.usedStrategy || ''
          }
        }
      } catch (e) {}
    }
    
    return { success: false, error: 'No final answer' }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
}

async function scoreResponse(query: string, response: string): Promise<any> {
  const prompt = `Score this AI response on a 0-100 scale for each dimension:

QUERY: "${query}"
RESPONSE: ${response}

Provide JSON with:
{
  "accuracy": <0-100>,
  "completeness": <0-100>,
  "formatting": <0-100>,
  "businessValue": <0-100>,
  "overall": <average>,
  "reasoning": "<brief explanation>"
}`

  try {
    const { text } = await generateText({
      model: openai('gpt-4o-mini'),
      prompt,
      temperature: 0.3,
    })
    
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    return jsonMatch ? JSON.parse(jsonMatch[0]) : null
  } catch (error) {
    return null
  }
}

async function runDemoEvaluation() {
  console.log('╔═══════════════════════════════════════════════════════════════╗')
  console.log('║              FinSight AI - V2 Demo Evaluation                 ║')
  console.log('║                    (10 Sample Queries)                        ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  
  // Create evaluation run
  const runResult = await Database.query(
    `INSERT INTO eval_runs (version, description, total_queries) 
     VALUES ($1, $2, $3) RETURNING id`,
    ['V2-DEMO', 'Quick 10-query demo of V2 evaluation system', DEMO_QUERIES.length]
  )
  const runId = runResult.rows[0].id
  
  let results: any[] = []
  let successCount = 0
  let totalTime = 0
  let totalScore = 0
  
  // Execute queries
  for (let i = 0; i < DEMO_QUERIES.length; i++) {
    const { query, category, expectedIntent } = DEMO_QUERIES[i]
    const num = i + 1
    
    console.log(`\n[${num}/${DEMO_QUERIES.length}] ${category}: "${query}"`)
    
    // Store query
    const queryResult = await Database.query(
      `INSERT INTO eval_queries (run_id, query_number, query_text, category, expected_intent) 
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [runId, num, query, category, expectedIntent]
    )
    const queryId = queryResult.rows[0].id
    
    // Execute
    const response = await executeQuery(query)
    
    if (response.success) {
      successCount++
      totalTime += response.executionTime
      
      console.log(`  ✅ Success (${response.executionTime}ms, confidence: ${(response.confidence * 100).toFixed(1)}%)`)
      
      // Store response
      const respResult = await Database.query(
        `INSERT INTO eval_responses (query_id, success, response_text, response_time_ms, confidence, used_strategy, execution_time_ms) 
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [queryId, true, response.answer, response.executionTime, response.confidence, response.usedStrategy, response.executionTime]
      )
      const responseId = respResult.rows[0].id
      
      // Score with LLM
      console.log(`  🤖 Scoring...`)
      const score = await scoreResponse(query, response.answer)
      
      if (score) {
        totalScore += score.overall
        console.log(`  📊 Score: ${score.overall}/100 (A:${score.accuracy} C:${score.completeness} F:${score.formatting} B:${score.businessValue})`)
        console.log(`  💭 ${score.reasoning}`)
        
        // Store score
        await Database.query(
          `INSERT INTO eval_scores (response_id, overall_score, accuracy_score, completeness_score, formatting_score, business_value_score, judge_reasoning, judge_model)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [responseId, score.overall, score.accuracy, score.completeness, score.formatting, score.businessValue, score.reasoning, 'gpt-4o-mini']
        )
        
        results.push({
          num,
          query,
          category,
          response: response.answer,
          time: response.executionTime,
          confidence: response.confidence,
          score: score.overall,
          scores: score
        })
      }
    } else {
      console.log(`  ❌ Failed: ${response.error}`)
      await Database.query(
        `INSERT INTO eval_responses (query_id, success, error_message) VALUES ($1, $2, $3)`,
        [queryId, false, response.error]
      )
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  
  // Update run stats
  const avgTime = successCount > 0 ? totalTime / successCount : 0
  const avgScore = successCount > 0 ? totalScore / successCount : 0
  
  await Database.query(
    `UPDATE eval_runs 
     SET successful_queries = $1, failed_queries = $2, avg_response_time_ms = $3, avg_quality_score = $4 
     WHERE id = $5`,
    [successCount, DEMO_QUERIES.length - successCount, avgTime, avgScore, runId]
  )
  
  // Generate markdown report
  let md = `# FinSight AI - V2 Demo Evaluation Report\n\n`
  md += `**Run ID:** ${runId}\n`
  md += `**Date:** ${new Date().toLocaleString()}\n`
  md += `**Queries:** ${DEMO_QUERIES.length}\n\n`
  md += `---\n\n`
  md += `## Overall Results\n\n`
  md += `| Metric | Value |\n|--------|-------|\n`
  md += `| **Success Rate** | ${successCount}/${DEMO_QUERIES.length} (${((successCount/DEMO_QUERIES.length)*100).toFixed(1)}%) |\n`
  md += `| **Avg Response Time** | ${avgTime.toFixed(0)}ms |\n`
  md += `| **Avg Quality Score** | ${avgScore.toFixed(1)}/100 |\n\n`
  
  md += `## Individual Results\n\n`
  results.forEach(r => {
    md += `### ${r.num}. ${r.query}\n\n`
    md += `**Category:** ${r.category} | **Time:** ${r.time}ms | **Confidence:** ${(r.confidence*100).toFixed(1)}% | **Score:** ${r.score.toFixed(0)}/100\n\n`
    md += `**Scores:** Accuracy ${r.scores.accuracy} | Completeness ${r.scores.completeness} | Formatting ${r.scores.formatting} | Business ${r.scores.businessValue}\n\n`
    md += `**Judge:** ${r.scores.reasoning}\n\n`
    md += `**Response:**\n\`\`\`\n${r.response}\n\`\`\`\n\n---\n\n`
  })
  
  const filename = `EVALUATION_V2_DEMO_RUN${runId}.md`
  fs.writeFileSync(filename, md)
  
  console.log('\n╔═══════════════════════════════════════════════════════════════╗')
  console.log('║                  DEMO EVALUATION COMPLETE                     ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  console.log(`📊 Success Rate:      ${((successCount/DEMO_QUERIES.length)*100).toFixed(1)}% (${successCount}/${DEMO_QUERIES.length})`)
  console.log(`⚡ Avg Response Time: ${avgTime.toFixed(0)}ms`)
  console.log(`🎯 Avg Quality Score: ${avgScore.toFixed(1)}/100`)
  console.log(`\n📄 Report: ${filename}`)
  console.log(`\nRun ID: ${runId}\n`)
}

if (require.main === module) {
  runDemoEvaluation()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Error:', error)
      process.exit(1)
    })
}

export { runDemoEvaluation }
