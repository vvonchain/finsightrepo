/**
 * Comprehensive Response Review Script
 * Runs GPT-4o-mini review on evaluation queries
 * Generates detailed report on every aspect of responses
 * Saves results to JSON and markdown for audit trails
 */

import { comprehensiveReviewer, ComprehensiveReviewResult } from '../lib/eval/comprehensive-response-reviewer'
import * as fs from 'fs'
import * as path from 'path'

interface EvalQuery {
  query: string
  category: string
  expectedIntent?: string
}

const REVIEW_QUERIES: EvalQuery[] = [
  { query: "Compare Q1 2024 vs Q1 2023 spending", category: "Temporal Trends", expectedIntent: "quarter_comparison" },
  { query: "List suppliers with spending over $500K", category: "Supplier Intelligence", expectedIntent: "threshold_filter" },
  { query: "Who are our top 5 suppliers?", category: "Spend Intelligence", expectedIntent: "supplier_ranking" },
  { query: "What is our total spend in 2024?", category: "Spend Intelligence", expectedIntent: "total_spend" },
  { query: "Show me monthly spending trends for 2024", category: "Temporal Trends", expectedIntent: "monthly_trend" },
  { query: "What's our spending on Professional Services?", category: "Category Analysis", expectedIntent: "commodity_spend" },
  { query: "Show spending by HFM entity", category: "Entity Analysis", expectedIntent: "entity_breakdown" },
  { query: "Which entity has the highest spend?", category: "Entity Analysis", expectedIntent: "entity_ranking" },
  { query: "What's our Amazon total spend?", category: "Supplier Intelligence", expectedIntent: "supplier_spend" },
  { query: "Compare Manufacturing Overhead vs Service Overhead", category: "Cost Group Analysis", expectedIntent: "cost_group_comparison" }
]

async function queryChat(query: string): Promise<{ answer: string; sql?: string; table?: string; executionTime?: number }> {
  const startTime = Date.now()
  
  try {
    const response = await fetch('http://localhost:5000/api/chat', {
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
    
    if (!response.ok) {
      return { answer: `Error: HTTP ${response.status}` }
    }
    
    const text = await response.text()
    const lines = text.split('\n').filter(line => line.startsWith('data: '))
    
    let answer = ''
    let sql = ''
    let table = ''
    
    for (const line of lines) {
      try {
        const data = JSON.parse(line.substring(6))
        if (data.type === 'final') {
          answer = data.answer || ''
          sql = data.sql || ''
          table = data.primaryTable || ''
          break
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
    
    return {
      answer,
      sql,
      table,
      executionTime: Date.now() - startTime
    }
  } catch (error: any) {
    return { answer: `Error: ${error.message}` }
  }
}

async function runComprehensiveReview() {
  console.log('╔═══════════════════════════════════════════════════════════════╗')
  console.log('║       FinSight AI - Comprehensive Response Review             ║')
  console.log('║                   GPT-5.2-chat Analysis                       ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  
  const results: { query: EvalQuery; chatResponse: any; review: ComprehensiveReviewResult }[] = []
  
  for (let i = 0; i < REVIEW_QUERIES.length; i++) {
    const evalQuery = REVIEW_QUERIES[i]
    console.log(`\n[${i + 1}/${REVIEW_QUERIES.length}] ${evalQuery.category}: "${evalQuery.query}"`)
    console.log('  Querying chat...')
    
    const chatResponse = await queryChat(evalQuery.query)
    
    if (chatResponse.answer.startsWith('Error:')) {
      console.log(`  ❌ ${chatResponse.answer}`)
      continue
    }
    
    console.log(`  ✅ Got response (${chatResponse.executionTime}ms)`)
    console.log('  🤖 Running GPT-5.2-chat review...')
    
    try {
      const review = await comprehensiveReviewer.reviewResponse({
        query: evalQuery.query,
        response: chatResponse.answer,
        sqlExecuted: chatResponse.sql,
        tableUsed: chatResponse.table,
        executionTimeMs: chatResponse.executionTime,
        expectedIntent: evalQuery.expectedIntent
      })
      
      console.log(`  📊 Score: ${review.overallScore}/100 (${review.grade})`)
      console.log(`     Accuracy: ${review.dimensions.accuracy.score} | Completeness: ${review.dimensions.completeness.score}`)
      console.log(`     Formatting: ${review.dimensions.formatting.score} | Business Value: ${review.dimensions.businessValue.score}`)
      console.log(`     Tone: ${review.dimensions.tone.score} | Numbers: ${review.dimensions.numbers.score}`)
      console.log(`     Table Selection: ${review.dimensions.tableSelection.score} | Query Routing: ${review.dimensions.queryRouting.score}`)
      
      if (review.criticalIssues.length > 0) {
        console.log('  ⚠️  Critical Issues:')
        review.criticalIssues.forEach(issue => console.log(`     - ${issue}`))
      }
      
      results.push({ query: evalQuery, chatResponse, review })
    } catch (error: any) {
      console.log(`  ❌ Review failed: ${error.message}`)
    }
  }
  
  // Generate summary report
  console.log('\n\n')
  console.log('═══════════════════════════════════════════════════════════════')
  console.log('                    SUMMARY REPORT                              ')
  console.log('═══════════════════════════════════════════════════════════════\n')
  
  if (results.length === 0) {
    console.log('No successful reviews completed.')
    return
  }
  
  // Calculate averages
  const avgScores = {
    overall: 0,
    accuracy: 0,
    completeness: 0,
    formatting: 0,
    businessValue: 0,
    tone: 0,
    numbers: 0,
    tableSelection: 0,
    queryRouting: 0
  }
  
  results.forEach(r => {
    avgScores.overall += r.review.overallScore
    avgScores.accuracy += r.review.dimensions.accuracy.score
    avgScores.completeness += r.review.dimensions.completeness.score
    avgScores.formatting += r.review.dimensions.formatting.score
    avgScores.businessValue += r.review.dimensions.businessValue.score
    avgScores.tone += r.review.dimensions.tone.score
    avgScores.numbers += r.review.dimensions.numbers.score
    avgScores.tableSelection += r.review.dimensions.tableSelection.score
    avgScores.queryRouting += r.review.dimensions.queryRouting.score
  })
  
  const count = results.length
  Object.keys(avgScores).forEach(key => {
    avgScores[key as keyof typeof avgScores] = Math.round(avgScores[key as keyof typeof avgScores] / count)
  })
  
  console.log('AVERAGE SCORES BY DIMENSION:')
  console.log('────────────────────────────')
  console.log(`Overall:         ${avgScores.overall}/100`)
  console.log(`Accuracy:        ${avgScores.accuracy}/100`)
  console.log(`Completeness:    ${avgScores.completeness}/100`)
  console.log(`Formatting:      ${avgScores.formatting}/100`)
  console.log(`Business Value:  ${avgScores.businessValue}/100`)
  console.log(`Tone:            ${avgScores.tone}/100`)
  console.log(`Numbers:         ${avgScores.numbers}/100`)
  console.log(`Table Selection: ${avgScores.tableSelection}/100`)
  console.log(`Query Routing:   ${avgScores.queryRouting}/100`)
  
  // Find worst performing dimensions
  const dimensionScores = Object.entries(avgScores)
    .filter(([k]) => k !== 'overall')
    .sort((a, b) => a[1] - b[1])
  
  console.log('\nAREAS NEEDING IMPROVEMENT (Lowest Scores):')
  console.log('───────────────────────────────────────────')
  dimensionScores.slice(0, 3).forEach(([dim, score], i) => {
    console.log(`${i + 1}. ${dim}: ${score}/100`)
  })
  
  // Collect all critical issues
  const allCriticalIssues = results.flatMap(r => r.review.criticalIssues)
  if (allCriticalIssues.length > 0) {
    console.log('\nALL CRITICAL ISSUES:')
    console.log('────────────────────')
    const uniqueIssues = [...new Set(allCriticalIssues)]
    uniqueIssues.forEach((issue, i) => console.log(`${i + 1}. ${issue}`))
  }
  
  // Collect all recommendations
  const allRecommendations = results.flatMap(r => r.review.recommendations)
  if (allRecommendations.length > 0) {
    console.log('\nTOP RECOMMENDATIONS:')
    console.log('────────────────────')
    const uniqueRecs = [...new Set(allRecommendations)]
    uniqueRecs.slice(0, 10).forEach((rec, i) => console.log(`${i + 1}. ${rec}`))
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════')
  console.log(`Review completed: ${results.length}/${REVIEW_QUERIES.length} queries analyzed`)
  console.log('═══════════════════════════════════════════════════════════════')

  // Persist results to files for audit trail
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outputDir = path.join(process.cwd(), 'eval-results')
  
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }

  // Save JSON results
  const jsonResults = {
    timestamp: new Date().toISOString(),
    queryCount: REVIEW_QUERIES.length,
    successCount: results.length,
    averageScores: avgScores,
    results: results.map(r => ({
      query: r.query.query,
      category: r.query.category,
      expectedIntent: r.query.expectedIntent,
      executionTimeMs: r.chatResponse.executionTime,
      tableUsed: r.chatResponse.table,
      review: {
        overallScore: r.review.overallScore,
        grade: r.review.grade,
        dimensions: r.review.dimensions,
        criticalIssues: r.review.criticalIssues,
        recommendations: r.review.recommendations,
        executiveSummary: r.review.executiveSummary
      }
    })),
    allCriticalIssues: [...new Set(allCriticalIssues)],
    allRecommendations: [...new Set(allRecommendations)]
  }

  const jsonPath = path.join(outputDir, `review-${timestamp}.json`)
  fs.writeFileSync(jsonPath, JSON.stringify(jsonResults, null, 2))
  console.log(`\nJSON results saved to: ${jsonPath}`)

  // Save markdown summary
  const mdLines: string[] = []
  mdLines.push(`# FinSight AI Comprehensive Review Report`)
  mdLines.push(`Generated: ${new Date().toISOString()}`)
  mdLines.push('')
  mdLines.push(`## Summary`)
  mdLines.push(`- Queries Analyzed: ${results.length}/${REVIEW_QUERIES.length}`)
  mdLines.push(`- Overall Score: ${avgScores.overall}/100`)
  mdLines.push('')
  mdLines.push(`## Dimension Scores`)
  mdLines.push('| Dimension | Score |')
  mdLines.push('|-----------|-------|')
  Object.entries(avgScores).forEach(([dim, score]) => {
    mdLines.push(`| ${dim} | ${score}/100 |`)
  })
  mdLines.push('')
  mdLines.push('## Query Results')
  results.forEach((r, i) => {
    mdLines.push(`### ${i + 1}. ${r.query.query}`)
    mdLines.push(`- **Score**: ${r.review.overallScore}/100 (${r.review.grade})`)
    mdLines.push(`- **Category**: ${r.query.category}`)
    mdLines.push(`- **Critical Issues**:`)
    r.review.criticalIssues.forEach(issue => mdLines.push(`  - ${issue}`))
    mdLines.push('')
  })

  const mdPath = path.join(outputDir, `review-${timestamp}.md`)
  fs.writeFileSync(mdPath, mdLines.join('\n'))
  console.log(`Markdown report saved to: ${mdPath}`)

  // Quality gate check
  const minScore = 70
  const failedDimensions = Object.entries(avgScores)
    .filter(([k, v]) => k !== 'overall' && v < minScore)
  
  if (failedDimensions.length > 0) {
    console.log('\n⚠️  QUALITY GATE FAILED')
    console.log(`The following dimensions scored below ${minScore}:`)
    failedDimensions.forEach(([dim, score]) => console.log(`  - ${dim}: ${score}/100`))
    process.exit(1)
  } else {
    console.log('\n✅ QUALITY GATE PASSED')
  }
}

runComprehensiveReview().catch(console.error)
