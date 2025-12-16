/**
 * Evaluation Report Generator
 * 
 * Generates a comprehensive markdown report with:
 * - Overall statistics
 * - Category breakdown
 * - Individual query results with actual responses
 * - Critical analysis
 * - Recommendations
 */

import { DatabaseClient as Database } from './lib/database-client'
import * as fs from 'fs'
import * as path from 'path'

interface RunStats {
  version: string
  description: string
  totalQueries: number
  successfulQueries: number
  failedQueries: number
  avgResponseTime: number
  avgQualityScore: number
  createdAt: Date
}

interface CategoryStats {
  category: string
  totalQueries: number
  successfulQueries: number
  avgScore: number
  avgResponseTime: number
}

interface QueryResult {
  queryNumber: number
  query: string
  category: string
  expectedIntent: string
  success: boolean
  response: string
  responseTime: number
  confidence: number
  usedStrategy: string
  overallScore: number
  accuracyScore: number
  completenessScore: number
  formattingScore: number
  businessValueScore: number
  judgeReasoning: string
  errorMessage?: string
}

async function generateReport(runId: number) {
  console.log(`📝 Generating Evaluation Report for Run ${runId}...\n`)
  
  // Get run statistics
  const runResult = await Database.query(`
    SELECT version, description, total_queries, successful_queries, failed_queries, 
           avg_response_time_ms, avg_quality_score, created_at
    FROM eval_runs WHERE id = $1
  `, [runId])
  
  if (runResult.rows.length === 0) {
    throw new Error(`Run ${runId} not found`)
  }
  
  const runStats: RunStats = {
    version: runResult.rows[0].version,
    description: runResult.rows[0].description,
    totalQueries: runResult.rows[0].total_queries,
    successfulQueries: runResult.rows[0].successful_queries,
    failedQueries: runResult.rows[0].failed_queries,
    avgResponseTime: runResult.rows[0].avg_response_time_ms,
    avgQualityScore: runResult.rows[0].avg_quality_score,
    createdAt: runResult.rows[0].created_at
  }
  
  // Get category statistics
  const categoryResult = await Database.query(`
    SELECT 
      q.category,
      COUNT(*) as total_queries,
      SUM(CASE WHEN r.success THEN 1 ELSE 0 END) as successful_queries,
      AVG(s.overall_score) as avg_score,
      AVG(r.execution_time_ms) as avg_response_time
    FROM eval_queries q
    LEFT JOIN eval_responses r ON r.query_id = q.id
    LEFT JOIN eval_scores s ON s.response_id = r.id
    WHERE q.run_id = $1
    GROUP BY q.category
    ORDER BY q.category
  `, [runId])
  
  const categoryStats: CategoryStats[] = categoryResult.rows.map(row => ({
    category: row.category,
    totalQueries: parseInt(row.total_queries),
    successfulQueries: parseInt(row.successful_queries),
    avgScore: parseFloat(row.avg_score) || 0,
    avgResponseTime: parseFloat(row.avg_response_time) || 0
  }))
  
  // Get all query results
  const queryResult = await Database.query(`
    SELECT 
      q.query_number,
      q.query_text,
      q.category,
      q.expected_intent,
      r.success,
      r.response_text,
      r.response_time_ms,
      r.confidence,
      r.used_strategy,
      r.error_message,
      s.overall_score,
      s.accuracy_score,
      s.completeness_score,
      s.formatting_score,
      s.business_value_score,
      s.judge_reasoning
    FROM eval_queries q
    LEFT JOIN eval_responses r ON r.query_id = q.id
    LEFT JOIN eval_scores s ON s.response_id = r.id
    WHERE q.run_id = $1
    ORDER BY q.query_number
  `, [runId])
  
  const queryResults: QueryResult[] = queryResult.rows.map(row => ({
    queryNumber: row.query_number,
    query: row.query_text,
    category: row.category,
    expectedIntent: row.expected_intent,
    success: row.success,
    response: row.response_text || '',
    responseTime: row.response_time_ms || 0,
    confidence: row.confidence || 0,
    usedStrategy: row.used_strategy || '',
    overallScore: row.overall_score || 0,
    accuracyScore: row.accuracy_score || 0,
    completenessScore: row.completeness_score || 0,
    formattingScore: row.formatting_score || 0,
    businessValueScore: row.business_value_score || 0,
    judgeReasoning: row.judge_reasoning || '',
    errorMessage: row.error_message
  }))
  
  // Generate markdown report
  let markdown = generateMarkdown(runStats, categoryStats, queryResults)
  
  // Save to file
  const filename = `EVALUATION_V2_RUN${runId}.md`
  fs.writeFileSync(filename, markdown)
  
  console.log(`✅ Report generated: ${filename}`)
  return filename
}

function generateMarkdown(stats: RunStats, categories: CategoryStats[], queries: QueryResult[]): string {
  const successRate = ((stats.successfulQueries / stats.totalQueries) * 100).toFixed(1)
  const qualityGrade = getGrade(stats.avgQualityScore)
  
  let md = `# FinSight AI - V2 Evaluation Report\n\n`
  md += `**Version:** ${stats.version}\n`
  md += `**Date:** ${new Date(stats.createdAt).toLocaleString()}\n`
  md += `**Description:** ${stats.description}\n\n`
  
  md += `---\n\n`
  
  // Executive Summary
  md += `## Executive Summary\n\n`
  md += `### Overall Performance\n\n`
  md += `| Metric | Value | Grade |\n`
  md += `|--------|-------|-------|\n`
  md += `| **Total Queries** | ${stats.totalQueries} | - |\n`
  md += `| **Success Rate** | ${stats.successfulQueries}/${stats.totalQueries} (${successRate}%) | ${getGrade(parseFloat(successRate))} |\n`
  md += `| **Avg Response Time** | ${stats.avgResponseTime.toFixed(0)}ms | ${getResponseTimeGrade(stats.avgResponseTime)} |\n`
  md += `| **Avg Quality Score** | ${stats.avgQualityScore.toFixed(1)}/100 | ${qualityGrade} |\n\n`
  
  // Critical Analysis
  md += `### Critical Analysis\n\n`
  md += analyzPerformance(stats, categories, queries)
  md += `\n\n`
  
  // Category Breakdown
  md += `## Performance by Category\n\n`
  md += `| Category | Queries | Success | Avg Score | Avg Time | Grade |\n`
  md += `|----------|---------|---------|-----------|----------|-------|\n`
  categories.forEach(cat => {
    const catSuccessRate = ((cat.successfulQueries / cat.totalQueries) * 100).toFixed(0)
    md += `| **${cat.category}** | ${cat.totalQueries} | ${catSuccessRate}% | ${cat.avgScore.toFixed(1)} | ${cat.avgResponseTime.toFixed(0)}ms | ${getGrade(cat.avgScore)} |\n`
  })
  md += `\n\n`
  
  // Top Performers
  const topQueries = queries
    .filter(q => q.success)
    .sort((a, b) => b.overallScore - a.overallScore)
    .slice(0, 5)
  
  md += `## 🏆 Top 5 Best Responses\n\n`
  topQueries.forEach((q, i) => {
    md += `### ${i + 1}. ${q.query} (Score: ${q.overallScore.toFixed(0)}/100)\n\n`
    md += `**Category:** ${q.category} | **Time:** ${q.responseTime}ms | **Confidence:** ${(q.confidence * 100).toFixed(1)}%\n\n`
    md += `**Judge Reasoning:** ${q.judgeReasoning}\n\n`
    md += `**Response:**\n\`\`\`\n${q.response.substring(0, 500)}${q.response.length > 500 ? '...' : ''}\n\`\`\`\n\n`
  })
  
  // Bottom Performers
  const bottomQueries = queries
    .filter(q => q.success)
    .sort((a, b) => a.overallScore - b.overallScore)
    .slice(0, 5)
  
  md += `## 📉 Bottom 5 Responses (Need Improvement)\n\n`
  bottomQueries.forEach((q, i) => {
    md += `### ${i + 1}. ${q.query} (Score: ${q.overallScore.toFixed(0)}/100)\n\n`
    md += `**Category:** ${q.category} | **Time:** ${q.responseTime}ms\n\n`
    md += `**Judge Reasoning:** ${q.judgeReasoning}\n\n`
    md += `**Issues:**\n`
    md += `- Accuracy: ${q.accuracyScore.toFixed(0)}/100\n`
    md += `- Completeness: ${q.completenessScore.toFixed(0)}/100\n`
    md += `- Formatting: ${q.formattingScore.toFixed(0)}/100\n`
    md += `- Business Value: ${q.businessValueScore.toFixed(0)}/100\n\n`
  })
  
  // All Query Results
  md += `---\n\n## Complete Results - All 50 Queries\n\n`
  
  queries.forEach(q => {
    const status = q.success ? '✅' : '❌'
    md += `### Query #${q.queryNumber}: ${q.query}\n\n`
    md += `**Category:** ${q.category} | **Expected Intent:** ${q.expectedIntent} | **Status:** ${status}\n\n`
    
    if (q.success) {
      md += `**Performance:**\n`
      md += `- Response Time: ${q.responseTime}ms\n`
      md += `- Confidence: ${(q.confidence * 100).toFixed(1)}%\n`
      md += `- Strategy: ${q.usedStrategy}\n\n`
      
      md += `**Quality Scores:**\n`
      md += `- Overall: ${q.overallScore.toFixed(0)}/100 (${getGrade(q.overallScore)})\n`
      md += `- Accuracy: ${q.accuracyScore.toFixed(0)}/100\n`
      md += `- Completeness: ${q.completenessScore.toFixed(0)}/100\n`
      md += `- Formatting: ${q.formattingScore.toFixed(0)}/100\n`
      md += `- Business Value: ${q.businessValueScore.toFixed(0)}/100\n\n`
      
      md += `**Judge Analysis:** ${q.judgeReasoning}\n\n`
      
      md += `**Actual Response:**\n\`\`\`\n${q.response}\n\`\`\`\n\n`
    } else {
      md += `**Error:** ${q.errorMessage}\n\n`
    }
    
    md += `---\n\n`
  })
  
  // Recommendations
  md += `## Recommendations\n\n`
  md += generateRecommendations(stats, categories, queries)
  
  return md
}

function analyzPerformance(stats: RunStats, categories: CategoryStats[], queries: QueryResult[]): string {
  let analysis = ''
  
  // Success rate analysis
  const successRate = (stats.successfulQueries / stats.totalQueries) * 100
  if (successRate === 100) {
    analysis += `✅ **Perfect Success Rate:** All ${stats.totalQueries} queries executed successfully with zero failures.\n\n`
  } else if (successRate >= 90) {
    analysis += `✅ **Excellent Success Rate:** ${successRate.toFixed(1)}% success rate indicates high reliability.\n\n`
  } else {
    analysis += `⚠️ **Success Rate Needs Improvement:** ${successRate.toFixed(1)}% success rate with ${stats.failedQueries} failures.\n\n`
  }
  
  // Response time analysis
  if (stats.avgResponseTime < 500) {
    analysis += `🚀 **Exceptional Speed:** Average response time of ${stats.avgResponseTime.toFixed(0)}ms is excellent (target: <10s).\n\n`
  } else if (stats.avgResponseTime < 2000) {
    analysis += `✅ **Good Speed:** Average response time of ${stats.avgResponseTime.toFixed(0)}ms meets performance targets.\n\n`
  } else {
    analysis += `⚠️ **Speed Improvement Needed:** Average response time of ${stats.avgResponseTime.toFixed(0)}ms exceeds target.\n\n`
  }
  
  // Quality analysis
  if (stats.avgQualityScore >= 85) {
    analysis += `🏆 **Outstanding Quality:** Average quality score of ${stats.avgQualityScore.toFixed(1)}/100 indicates CFO-grade responses.\n\n`
  } else if (stats.avgQualityScore >= 70) {
    analysis += `✅ **Good Quality:** Average quality score of ${stats.avgQualityScore.toFixed(1)}/100 is solid.\n\n`
  } else {
    analysis += `⚠️ **Quality Improvement Needed:** Average quality score of ${stats.avgQualityScore.toFixed(1)}/100 needs work.\n\n`
  }
  
  // Category analysis
  const weakestCategory = categories.sort((a, b) => a.avgScore - b.avgScore)[0]
  const strongestCategory = categories.sort((a, b) => b.avgScore - a.avgScore)[0]
  
  analysis += `**Strongest Category:** ${strongestCategory.category} (${strongestCategory.avgScore.toFixed(1)}/100)\n\n`
  analysis += `**Weakest Category:** ${weakestCategory.category} (${weakestCategory.avgScore.toFixed(1)}/100)\n\n`
  
  return analysis
}

function generateRecommendations(stats: RunStats, categories: CategoryStats[], queries: QueryResult[]): string {
  let recs = ''
  
  const successRate = (stats.successfulQueries / stats.totalQueries) * 100
  
  if (successRate < 100) {
    recs += `1. **Improve Error Handling:** ${stats.failedQueries} queries failed. Investigate error patterns and add fallback logic.\n\n`
  }
  
  if (stats.avgResponseTime > 1000) {
    recs += `2. **Optimize Response Time:** Average ${stats.avgResponseTime.toFixed(0)}ms. Consider additional caching layers or query optimization.\n\n`
  }
  
  if (stats.avgQualityScore < 80) {
    recs += `3. **Enhance Response Quality:** Average score ${stats.avgQualityScore.toFixed(1)}/100. Improve formatting templates and business insights.\n\n`
  }
  
  const lowFormattingQueries = queries.filter(q => q.success && q.formattingScore < 70)
  if (lowFormattingQueries.length > 0) {
    recs += `4. **Improve Formatting:** ${lowFormattingQueries.length} queries scored low on formatting. Enhance ResponseFormatter templates.\n\n`
  }
  
  const lowBusinessValueQueries = queries.filter(q => q.success && q.businessValueScore < 70)
  if (lowBusinessValueQueries.length > 0) {
    recs += `5. **Add Business Insights:** ${lowBusinessValueQueries.length} queries lack business value. Include recommendations and insights.\n\n`
  }
  
  if (recs === '') {
    recs = `No major issues identified. System is performing excellently across all metrics.\n\n`
  }
  
  return recs
}

function getGrade(score: number): string {
  if (score >= 90) return '🟢 A'
  if (score >= 80) return '🟢 B'
  if (score >= 70) return '🟡 C'
  if (score >= 60) return '🟠 D'
  return '🔴 F'
}

function getResponseTimeGrade(ms: number): string {
  if (ms < 500) return '🟢 A'
  if (ms < 2000) return '🟢 B'
  if (ms < 5000) return '🟡 C'
  if (ms < 10000) return '🟠 D'
  return '🔴 F'
}

// CLI execution
if (require.main === module) {
  const runId = parseInt(process.argv[2])
  
  if (!runId || isNaN(runId)) {
    console.error('❌ Usage: npm run eval:report <run_id>')
    process.exit(1)
  }
  
  generateReport(runId)
    .then((filename) => {
      console.log(`\n✅ Report complete: ${filename}`)
      process.exit(0)
    })
    .catch((error) => {
      console.error('\n❌ Report generation failed:', error)
      process.exit(1)
    })
}

export { generateReport }
