/**
 * LLM Judge Service
 * 
 * Uses GPT-5 Mini to score evaluation responses on multiple dimensions:
 * - Accuracy: Are the numbers and facts correct?
 * - Completeness: Does it answer the full question?
 * - Formatting: Is it professional and well-structured?
 * - Business Value: Would a CFO find this useful?
 */

import { DatabaseClient as Database } from './lib/database-client'
import { openai } from '@ai-sdk/openai'
import { generateText } from 'ai'

interface EvaluationData {
  queryId: number
  responseId: number
  query: string
  category: string
  response: string
  executionTime: number
  confidence: number
}

interface JudgeScore {
  overall: number
  accuracy: number
  completeness: number
  formatting: number
  businessValue: number
  reasoning: string
}

async function scoreResponse(data: EvaluationData): Promise<JudgeScore> {
  const prompt = `You are an expert evaluator for a CFO-grade procurement analytics platform. Score this AI-generated response on multiple dimensions.

QUERY: "${data.query}"
CATEGORY: ${data.category}
RESPONSE TIME: ${data.executionTime}ms
AI CONFIDENCE: ${(data.confidence * 100).toFixed(1)}%

RESPONSE:
${data.response}

Score the response on these 4 dimensions (0-100 each):

1. ACCURACY (0-100): Are the numbers, facts, and data correct? Does it properly interpret the query?
   - 90-100: Perfectly accurate, numbers make sense, correct interpretation
   - 70-89: Mostly accurate with minor issues
   - 50-69: Some accuracy issues or unclear data
   - 0-49: Major accuracy problems or incorrect data

2. COMPLETENESS (0-100): Does it fully answer the question asked?
   - 90-100: Comprehensive answer covering all aspects
   - 70-89: Good answer but missing some details
   - 50-69: Partial answer, some gaps
   - 0-49: Incomplete or missing key information

3. FORMATTING (0-100): Is it professional, well-structured, and CFO-ready?
   - 90-100: Excellent formatting with tables, metrics, percentages
   - 70-89: Good structure but could be improved
   - 50-69: Basic formatting, lacks professional polish
   - 0-49: Poor formatting or hard to read

4. BUSINESS VALUE (0-100): Would a CFO or procurement executive find this useful?
   - 90-100: High business value with actionable insights
   - 70-89: Useful information presented well
   - 50-69: Basic information, limited insights
   - 0-49: Low value or not useful for decision-making

Provide your scores in this exact JSON format:
{
  "accuracy": <number>,
  "completeness": <number>,
  "formatting": <number>,
  "businessValue": <number>,
  "overall": <number>,
  "reasoning": "<1-2 sentence explanation of your scoring>"
}

The overall score should be the weighted average: (accuracy * 0.35) + (completeness * 0.30) + (formatting * 0.20) + (businessValue * 0.15)`

  try {
    const { text } = await generateText({
      model: openai('gpt-4o-mini'),
      prompt,
      temperature: 0.3,
    })
    
    // Extract JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      throw new Error('No JSON found in judge response')
    }
    
    const scores = JSON.parse(jsonMatch[0])
    
    return {
      overall: scores.overall || 0,
      accuracy: scores.accuracy || 0,
      completeness: scores.completeness || 0,
      formatting: scores.formatting || 0,
      businessValue: scores.businessValue || 0,
      reasoning: scores.reasoning || 'No reasoning provided'
    }
  } catch (error: any) {
    console.error('❌ Error scoring response:', error.message)
    return {
      overall: 0,
      accuracy: 0,
      completeness: 0,
      formatting: 0,
      businessValue: 0,
      reasoning: `Error: ${error.message}`
    }
  }
}

async function judgeEvaluationRun(runId: number) {
  console.log(`🤖 Starting LLM Judge for Evaluation Run ${runId}...\n`)
  console.log('=' .repeat(80) + '\n')
  
  // Get all responses for this run
  const responsesResult = await Database.query(`
    SELECT 
      r.id as response_id,
      q.id as query_id,
      q.query_text,
      q.category,
      r.response_text,
      r.execution_time_ms,
      r.confidence
    FROM eval_responses r
    JOIN eval_queries q ON r.query_id = q.id
    WHERE q.run_id = $1 AND r.success = true
    ORDER BY q.query_number
  `, [runId])
  
  const responses = responsesResult.rows
  console.log(`Found ${responses.length} successful responses to score\n`)
  
  let totalScore = 0
  let scoredCount = 0
  
  for (let i = 0; i < responses.length; i++) {
    const response = responses[i]
    const queryNumber = i + 1
    
    console.log(`[${queryNumber}/${responses.length}] Scoring: "${response.query_text.substring(0, 60)}..."`)
    
    const score = await scoreResponse({
      queryId: response.query_id,
      responseId: response.response_id,
      query: response.query_text,
      category: response.category,
      response: response.response_text,
      executionTime: response.execution_time_ms,
      confidence: response.confidence
    })
    
    console.log(`  Overall: ${score.overall}/100 | Accuracy: ${score.accuracy} | Completeness: ${score.completeness} | Formatting: ${score.formatting} | Business: ${score.businessValue}`)
    console.log(`  ${score.reasoning}\n`)
    
    // Store score in database
    await Database.query(`
      INSERT INTO eval_scores 
      (response_id, overall_score, accuracy_score, completeness_score, formatting_score, business_value_score, judge_reasoning, judge_model)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      response.response_id,
      score.overall,
      score.accuracy,
      score.completeness,
      score.formatting,
      score.businessValue,
      score.reasoning,
      'gpt-4o-mini'
    ])
    
    totalScore += score.overall
    scoredCount++
    
    // Small delay to avoid rate limits
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  
  // Update run with average quality score
  const avgScore = scoredCount > 0 ? totalScore / scoredCount : 0
  await Database.query(
    `UPDATE eval_runs SET avg_quality_score = $1 WHERE id = $2`,
    [avgScore, runId]
  )
  
  console.log('=' .repeat(80))
  console.log('📊 Judging Summary')
  console.log('=' .repeat(80))
  console.log(`Total Scored: ${scoredCount}`)
  console.log(`Average Quality Score: ${avgScore.toFixed(1)}/100`)
  console.log(`\n✅ Scores saved to database`)
  console.log(`\nNext step: Generate report with: npm run eval:report ${runId}`)
}

// CLI execution
if (require.main === module) {
  const runId = parseInt(process.argv[2])
  
  if (!runId || isNaN(runId)) {
    console.error('❌ Usage: npm run eval:judge <run_id>')
    process.exit(1)
  }
  
  judgeEvaluationRun(runId)
    .then(() => {
      console.log('\n✅ Judging complete!')
      process.exit(0)
    })
    .catch((error) => {
      console.error('\n❌ Judging failed:', error)
      process.exit(1)
    })
}

export { judgeEvaluationRun, scoreResponse }
