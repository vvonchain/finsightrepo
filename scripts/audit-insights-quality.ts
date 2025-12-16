/**
 * Comprehensive Insights Quality Audit Script
 * 
 * Uses GPT-5.2-chat (GPT-4o-mini) to review ALL ai_insights data:
 * - Generates per-insight markdown reports
 * - Creates aggregate index.md with full summary
 * - Scores across 8 dimensions
 * - No LIMIT - audits all 15 insights
 */

import { Pool } from 'pg'
import { comprehensiveReviewer, ComprehensiveReviewResult } from '../lib/eval/comprehensive-response-reviewer'
import * as fs from 'fs'
import * as path from 'path'

// Direct database connection for scripts (avoids server-only import)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

const ScriptDatabase = {
  async query(text: string, params?: any[]) {
    const client = await pool.connect()
    try {
      return await client.query(text, params)
    } finally {
      client.release()
    }
  }
}

interface InsightRecord {
  id: number
  title: string
  description: string
  structured_summary: any
  evidence_data_json: any
  category: string
  savings_amount: number
  annualized_baseline: number
  confidence: number
  status: string
  created_at: Date
  key_findings: string
  recommendations: string
  business_context: string
  executive_summary: string
}

interface InsightAuditResult {
  insightId: number
  title: string
  category: string
  savingsAmount: number
  baselineAmount: number
  confidenceScore: number
  status: string
  review: ComprehensiveReviewResult
  textContent: string
  numberContent: string[]
  issues: string[]
  structuredSummary: any
  evidenceData: any
}

async function fetchAllInsights(): Promise<InsightRecord[]> {
  const sql = `
    SELECT 
      id, 
      title, 
      description,
      structured_summary,
      evidence_data_json,
      category,
      savings_amount,
      annualized_baseline,
      confidence,
      status,
      created_at,
      key_findings,
      recommendations,
      business_context,
      executive_summary
    FROM ai_insights
    WHERE status != 'archived'
    ORDER BY id ASC
  `
  
  try {
    const result = await ScriptDatabase.query(sql, [])
    return result.rows as InsightRecord[]
  } catch (error) {
    console.error('Failed to fetch insights:', error)
    return []
  }
}

function extractTextContent(insight: InsightRecord): string {
  const parts: string[] = []
  
  parts.push(`Title: ${insight.title}`)
  parts.push(`Description: ${insight.description}`)
  parts.push(`Category: ${insight.category}`)
  parts.push(`Status: ${insight.status}`)
  
  // Extract key findings
  if (insight.key_findings) {
    parts.push('Key Findings:')
    parts.push(insight.key_findings)
  }
  
  // Extract recommendations
  if (insight.recommendations) {
    parts.push('Recommendations:')
    parts.push(insight.recommendations)
  }
  
  // Extract business context
  if (insight.business_context) {
    parts.push(`Business Context: ${insight.business_context}`)
  }
  
  // Extract executive summary
  if (insight.executive_summary) {
    parts.push(`Executive Summary: ${insight.executive_summary}`)
  }
  
  // Also check structured_summary for additional data
  if (insight.structured_summary) {
    const summary = typeof insight.structured_summary === 'string' 
      ? JSON.parse(insight.structured_summary) 
      : insight.structured_summary
    
    if (summary.follow_up_questions) {
      parts.push('Follow-up Questions:')
      summary.follow_up_questions.forEach((q: string, i: number) => parts.push(`  ${i + 1}. ${q}`))
    }
  }
  
  return parts.join('\n')
}

function extractNumbers(insight: InsightRecord): string[] {
  const numbers: string[] = []
  
  if (insight.savings_amount) {
    numbers.push(`Savings Amount: $${Number(insight.savings_amount).toLocaleString()}`)
  }
  if (insight.annualized_baseline) {
    numbers.push(`Baseline Amount: $${Number(insight.annualized_baseline).toLocaleString()}`)
  }
  if (insight.confidence) {
    numbers.push(`Confidence Score: ${(Number(insight.confidence) * 100).toFixed(1)}%`)
  }
  
  if (insight.evidence_data_json) {
    const evidence = typeof insight.evidence_data_json === 'string'
      ? JSON.parse(insight.evidence_data_json)
      : insight.evidence_data_json
    
    if (Array.isArray(evidence)) {
      evidence.slice(0, 10).forEach((e: any, i: number) => {
        if (e.amount) numbers.push(`Evidence ${i + 1}: $${Number(e.amount).toLocaleString()}`)
        if (e.total) numbers.push(`Evidence ${i + 1} Total: $${Number(e.total).toLocaleString()}`)
        if (e.spend) numbers.push(`Evidence ${i + 1} Spend: $${Number(e.spend).toLocaleString()}`)
        if (e.total_spend) numbers.push(`Evidence ${i + 1} Total Spend: $${Number(e.total_spend).toLocaleString()}`)
      })
    }
  }
  
  return numbers
}

async function auditInsight(insight: InsightRecord): Promise<InsightAuditResult> {
  const textContent = extractTextContent(insight)
  const numberContent = extractNumbers(insight)
  
  const structuredSummary = insight.structured_summary 
    ? (typeof insight.structured_summary === 'string' 
      ? JSON.parse(insight.structured_summary) 
      : insight.structured_summary)
    : null
    
  const evidenceData = insight.evidence_data_json
    ? (typeof insight.evidence_data_json === 'string'
      ? JSON.parse(insight.evidence_data_json)
      : insight.evidence_data_json)
    : null
  
  const fullContent = `
INSIGHT AUDIT REQUEST

TITLE: ${insight.title}
CATEGORY: ${insight.category}
STATUS: ${insight.status}

FULL TEXT CONTENT:
${textContent}

NUMERICAL VALUES:
${numberContent.join('\n')}

SAVINGS CLAIM: $${insight.savings_amount ? Number(insight.savings_amount).toLocaleString() : 'N/A'}
BASELINE: $${insight.annualized_baseline ? Number(insight.annualized_baseline).toLocaleString() : 'N/A'}
CONFIDENCE: ${((Number(insight.confidence) || 0) * 100).toFixed(1)}%

STRUCTURED SUMMARY:
${JSON.stringify(structuredSummary, null, 2)}

EVIDENCE DATA (first 5 rows):
${JSON.stringify(Array.isArray(evidenceData) ? evidenceData.slice(0, 5) : evidenceData, null, 2)}
`

  const review = await comprehensiveReviewer.reviewResponse({
    query: `Audit insight: ${insight.title}`,
    response: fullContent,
    expectedIntent: 'insight_audit'
  })
  
  return {
    insightId: insight.id,
    title: insight.title,
    category: insight.category,
    savingsAmount: Number(insight.savings_amount) || 0,
    baselineAmount: Number(insight.annualized_baseline) || 0,
    confidenceScore: Number(insight.confidence) || 0,
    status: insight.status,
    review,
    textContent,
    numberContent,
    issues: review.criticalIssues,
    structuredSummary,
    evidenceData
  }
}

function generateInsightMarkdown(result: InsightAuditResult): string {
  const lines: string[] = []
  
  lines.push(`# Insight #${result.insightId}: ${result.title}`)
  lines.push('')
  lines.push(`**Generated:** ${new Date().toISOString()}`)
  lines.push('')
  
  lines.push('## Overview')
  lines.push('')
  lines.push(`| Field | Value |`)
  lines.push(`|-------|-------|`)
  lines.push(`| **ID** | ${result.insightId} |`)
  lines.push(`| **Category** | ${result.category} |`)
  lines.push(`| **Status** | ${result.status} |`)
  lines.push(`| **Savings Amount** | $${result.savingsAmount?.toLocaleString() || 'N/A'} |`)
  lines.push(`| **Baseline Amount** | $${result.baselineAmount?.toLocaleString() || 'N/A'} |`)
  lines.push(`| **Confidence Score** | ${((result.confidenceScore || 0) * 100).toFixed(1)}% |`)
  lines.push('')
  
  lines.push('## Quality Scores')
  lines.push('')
  lines.push(`**Overall Score: ${result.review.overallScore}/100 (Grade: ${result.review.grade})**`)
  lines.push('')
  lines.push('| Dimension | Score | Grade |')
  lines.push('|-----------|-------|-------|')
  
  for (const [key, dim] of Object.entries(result.review.dimensions)) {
    const dimGrade = dim.score >= 90 ? 'A' : dim.score >= 80 ? 'B' : dim.score >= 70 ? 'C' : dim.score >= 60 ? 'D' : 'F'
    lines.push(`| ${dim.name} | ${dim.score}/100 | ${dimGrade} |`)
  }
  lines.push('')
  
  lines.push('## Dimension Details')
  lines.push('')
  
  for (const [key, dim] of Object.entries(result.review.dimensions)) {
    lines.push(`### ${dim.name} (${dim.score}/100)`)
    lines.push('')
    
    if (dim.issues.length > 0) {
      lines.push('**Issues:**')
      dim.issues.forEach((issue, i) => lines.push(`${i + 1}. ${issue}`))
      lines.push('')
    }
    
    if (dim.suggestions.length > 0) {
      lines.push('**Suggestions:**')
      dim.suggestions.forEach((sugg, i) => lines.push(`${i + 1}. ${sugg}`))
      lines.push('')
    }
    
    if (dim.issues.length === 0 && dim.suggestions.length === 0) {
      lines.push('No issues identified.')
      lines.push('')
    }
  }
  
  if (result.issues.length > 0) {
    lines.push('## Critical Issues')
    lines.push('')
    result.issues.forEach((issue, i) => lines.push(`${i + 1}. ${issue}`))
    lines.push('')
  }
  
  if (result.review.recommendations.length > 0) {
    lines.push('## Recommendations')
    lines.push('')
    result.review.recommendations.forEach((rec, i) => lines.push(`${i + 1}. ${rec}`))
    lines.push('')
  }
  
  lines.push('## Executive Summary')
  lines.push('')
  lines.push(result.review.executiveSummary)
  lines.push('')
  
  lines.push('## Content Analysis')
  lines.push('')
  lines.push('### Text Content')
  lines.push('```')
  lines.push(result.textContent)
  lines.push('```')
  lines.push('')
  
  lines.push('### Numerical Values')
  lines.push('')
  result.numberContent.forEach(num => lines.push(`- ${num}`))
  lines.push('')
  
  if (result.structuredSummary) {
    lines.push('### Structured Summary')
    lines.push('')
    
    if (result.structuredSummary.key_findings) {
      lines.push('**Key Findings:**')
      result.structuredSummary.key_findings.forEach((f: string, i: number) => lines.push(`${i + 1}. ${f}`))
      lines.push('')
    }
    
    if (result.structuredSummary.recommendations) {
      lines.push('**Recommendations:**')
      result.structuredSummary.recommendations.forEach((r: string, i: number) => lines.push(`${i + 1}. ${r}`))
      lines.push('')
    }
    
    if (result.structuredSummary.business_context) {
      lines.push('**Business Context:**')
      lines.push(result.structuredSummary.business_context)
      lines.push('')
    }
  }
  
  lines.push('---')
  lines.push(`*Report generated by FinSight AI Insights Audit System*`)
  
  return lines.join('\n')
}

function generateIndexMarkdown(results: InsightAuditResult[], avgScores: Record<string, number>): string {
  const lines: string[] = []
  
  lines.push('# FinSight AI - Comprehensive Insights Quality Audit Report')
  lines.push('')
  lines.push(`**Generated:** ${new Date().toISOString()}`)
  lines.push('')
  lines.push(`**Model Used:** GPT-5.2-chat (GPT-4o-mini via OpenRouter)`)
  lines.push('')
  
  lines.push('## Executive Summary')
  lines.push('')
  lines.push(`This report provides a comprehensive quality audit of **${results.length} insights** in the FinSight AI platform.`)
  lines.push(`Each insight was reviewed across 8 quality dimensions by GPT-5.2-chat.`)
  lines.push('')
  
  lines.push('## Overall Scores')
  lines.push('')
  const overallGrade = avgScores.overall >= 90 ? 'A' : avgScores.overall >= 80 ? 'B' : avgScores.overall >= 70 ? 'C' : avgScores.overall >= 60 ? 'D' : 'F'
  lines.push(`**Overall Average Score: ${avgScores.overall}/100 (Grade: ${overallGrade})**`)
  lines.push('')
  lines.push('| Dimension | Average Score | Status |')
  lines.push('|-----------|---------------|--------|')
  
  const dimensionOrder = ['accuracy', 'completeness', 'formatting', 'businessValue', 'tone', 'numbers', 'tableSelection', 'queryRouting']
  const dimensionNames: Record<string, string> = {
    accuracy: 'Accuracy',
    completeness: 'Completeness',
    formatting: 'Formatting',
    businessValue: 'Business Value',
    tone: 'Tone',
    numbers: 'Numbers',
    tableSelection: 'Table Selection',
    queryRouting: 'Query Routing'
  }
  
  for (const dim of dimensionOrder) {
    if (avgScores[dim] !== undefined) {
      const status = avgScores[dim] >= 80 ? '✅ Good' : avgScores[dim] >= 70 ? '⚠️ Needs Work' : '❌ Critical'
      lines.push(`| ${dimensionNames[dim]} | ${avgScores[dim]}/100 | ${status} |`)
    }
  }
  lines.push('')
  
  lines.push('## Insights Summary')
  lines.push('')
  lines.push('| ID | Title | Category | Score | Grade | Savings |')
  lines.push('|----|-------|----------|-------|-------|---------|')
  
  const sortedByScore = [...results].sort((a, b) => b.review.overallScore - a.review.overallScore)
  
  for (const r of sortedByScore) {
    const savings = r.savingsAmount ? `$${(r.savingsAmount / 1000).toFixed(0)}K` : 'N/A'
    lines.push(`| ${r.insightId} | [${r.title.substring(0, 40)}...](insight_${r.insightId}.md) | ${r.category} | ${r.review.overallScore}/100 | ${r.review.grade} | ${savings} |`)
  }
  lines.push('')
  
  lines.push('## Top Performing Insights')
  lines.push('')
  sortedByScore.slice(0, 5).forEach((r, i) => {
    lines.push(`### ${i + 1}. ${r.title} (${r.review.overallScore}/100)`)
    lines.push(`- **Category:** ${r.category}`)
    lines.push(`- **Savings:** $${r.savingsAmount?.toLocaleString() || 'N/A'}`)
    lines.push(`- **Grade:** ${r.review.grade}`)
    lines.push('')
  })
  
  lines.push('## Insights Needing Improvement')
  lines.push('')
  const needsWork = sortedByScore.slice(-5).reverse()
  needsWork.forEach((r, i) => {
    lines.push(`### ${i + 1}. ${r.title} (${r.review.overallScore}/100)`)
    lines.push(`- **Category:** ${r.category}`)
    lines.push(`- **Grade:** ${r.review.grade}`)
    if (r.issues.length > 0) {
      lines.push(`- **Critical Issues:**`)
      r.issues.slice(0, 3).forEach(issue => lines.push(`  - ${issue}`))
    }
    lines.push('')
  })
  
  lines.push('## All Critical Issues')
  lines.push('')
  const allIssues = results.flatMap(r => r.issues.map(issue => ({ insightId: r.insightId, issue })))
  const uniqueIssues = [...new Set(allIssues.map(i => i.issue))]
  
  if (uniqueIssues.length > 0) {
    uniqueIssues.forEach((issue, i) => {
      lines.push(`${i + 1}. ${issue}`)
    })
  } else {
    lines.push('No critical issues identified across all insights.')
  }
  lines.push('')
  
  lines.push('## Recommendations by Category')
  lines.push('')
  const categories = [...new Set(results.map(r => r.category))]
  for (const category of categories) {
    const categoryInsights = results.filter(r => r.category === category)
    const avgCategoryScore = Math.round(categoryInsights.reduce((sum, r) => sum + r.review.overallScore, 0) / categoryInsights.length)
    lines.push(`### ${category} (Avg: ${avgCategoryScore}/100)`)
    lines.push(`- **Insights:** ${categoryInsights.length}`)
    lines.push(`- **Total Savings:** $${categoryInsights.reduce((sum, r) => sum + (r.savingsAmount || 0), 0).toLocaleString()}`)
    lines.push('')
  }
  
  lines.push('## Individual Insight Reports')
  lines.push('')
  lines.push('Detailed reports for each insight:')
  lines.push('')
  results.forEach(r => {
    lines.push(`- [Insight #${r.insightId}: ${r.title}](insight_${r.insightId}.md)`)
  })
  lines.push('')
  
  lines.push('---')
  lines.push('*Report generated by FinSight AI Insights Audit System using GPT-5.2-chat*')
  
  return lines.join('\n')
}

async function runInsightsAudit() {
  console.log('╔═══════════════════════════════════════════════════════════════╗')
  console.log('║       FinSight AI - Comprehensive Insights Audit              ║')
  console.log('║              GPT-5.2-chat Quality Review                      ║')
  console.log('║         Reviewing ALL Insights (No Limit)                     ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  
  console.log('Fetching all insights from database...')
  const insights = await fetchAllInsights()
  
  if (insights.length === 0) {
    console.log('No insights found to audit.')
    return
  }
  
  console.log(`Found ${insights.length} insights to audit.\n`)
  
  const outputDir = path.join(process.cwd(), 'insight-audit-output')
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }
  
  const results: InsightAuditResult[] = []
  
  for (let i = 0; i < insights.length; i++) {
    const insight = insights[i]
    console.log(`\n[${i + 1}/${insights.length}] Auditing: "${insight.title.substring(0, 50)}..."`)
    
    try {
      const result = await auditInsight(insight)
      results.push(result)
      
      console.log(`  📊 Score: ${result.review.overallScore}/100 (${result.review.grade})`)
      console.log(`     Accuracy: ${result.review.dimensions.accuracy.score} | Completeness: ${result.review.dimensions.completeness.score}`)
      console.log(`     Business Value: ${result.review.dimensions.businessValue.score} | Numbers: ${result.review.dimensions.numbers.score}`)
      console.log(`     Tone: ${result.review.dimensions.tone.score} | Formatting: ${result.review.dimensions.formatting.score}`)
      
      if (result.issues.length > 0) {
        console.log('  ⚠️  Critical Issues:')
        result.issues.slice(0, 3).forEach(issue => console.log(`     - ${issue}`))
      }
      
      // Save individual insight markdown
      const insightMd = generateInsightMarkdown(result)
      const insightPath = path.join(outputDir, `insight_${result.insightId}.md`)
      fs.writeFileSync(insightPath, insightMd)
      console.log(`  📄 Saved: insight_${result.insightId}.md`)
      
    } catch (error: any) {
      console.log(`  ❌ Failed: ${error.message}`)
    }
  }
  
  // Generate summary
  console.log('\n\n═══════════════════════════════════════════════════════════════')
  console.log('                    INSIGHTS AUDIT SUMMARY                       ')
  console.log('═══════════════════════════════════════════════════════════════\n')
  
  if (results.length === 0) {
    console.log('No insights were successfully audited.')
    return
  }
  
  // Calculate averages
  const avgScores: Record<string, number> = {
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
    avgScores[key] = Math.round(avgScores[key] / count)
  })
  
  console.log('AVERAGE SCORES:')
  console.log('───────────────')
  console.log(`Overall:         ${avgScores.overall}/100`)
  console.log(`Accuracy:        ${avgScores.accuracy}/100`)
  console.log(`Completeness:    ${avgScores.completeness}/100`)
  console.log(`Formatting:      ${avgScores.formatting}/100`)
  console.log(`Business Value:  ${avgScores.businessValue}/100`)
  console.log(`Tone:            ${avgScores.tone}/100`)
  console.log(`Numbers:         ${avgScores.numbers}/100`)
  console.log(`Table Selection: ${avgScores.tableSelection}/100`)
  console.log(`Query Routing:   ${avgScores.queryRouting}/100`)
  
  // Find worst insights
  const sortedByScore = [...results].sort((a, b) => a.review.overallScore - b.review.overallScore)
  
  console.log('\nLOWEST SCORING INSIGHTS:')
  console.log('─────────────────────────')
  sortedByScore.slice(0, 5).forEach((r, i) => {
    console.log(`${i + 1}. [${r.review.overallScore}/100] ${r.title.substring(0, 60)}`)
    if (r.issues.length > 0) {
      console.log(`   Issue: ${r.issues[0]}`)
    }
  })
  
  // Collect all issues
  const allIssues = results.flatMap(r => r.issues)
  const uniqueIssues = [...new Set(allIssues)]
  
  if (uniqueIssues.length > 0) {
    console.log('\nALL CRITICAL ISSUES:')
    console.log('────────────────────')
    uniqueIssues.slice(0, 15).forEach((issue, i) => console.log(`${i + 1}. ${issue}`))
  }
  
  // Generate and save index markdown
  const indexMd = generateIndexMarkdown(results, avgScores)
  const indexPath = path.join(outputDir, 'index.md')
  fs.writeFileSync(indexPath, indexMd)
  console.log(`\n📄 Index report saved to: ${indexPath}`)
  
  // Save JSON results
  const jsonResults = {
    timestamp: new Date().toISOString(),
    model: 'GPT-5.2-chat (GPT-4o-mini)',
    insightCount: insights.length,
    auditedCount: results.length,
    averageScores: avgScores,
    results: results.map(r => ({
      insightId: r.insightId,
      title: r.title,
      category: r.category,
      savingsAmount: r.savingsAmount,
      overallScore: r.review.overallScore,
      grade: r.review.grade,
      dimensions: r.review.dimensions,
      criticalIssues: r.issues,
      recommendations: r.review.recommendations
    })),
    allCriticalIssues: uniqueIssues
  }
  
  const jsonPath = path.join(outputDir, 'audit-results.json')
  fs.writeFileSync(jsonPath, JSON.stringify(jsonResults, null, 2))
  console.log(`📊 JSON results saved to: ${jsonPath}`)
  
  // List all generated files
  console.log('\n📁 Generated Files:')
  console.log('────────────────────')
  console.log(`  ${indexPath}`)
  results.forEach(r => {
    console.log(`  ${path.join(outputDir, `insight_${r.insightId}.md`)}`)
  })
  console.log(`  ${jsonPath}`)
  
  // Quality gate
  const minScore = 70
  if (avgScores.overall < minScore) {
    console.log(`\n⚠️  QUALITY GATE FAILED: Average score ${avgScores.overall}/100 is below threshold ${minScore}/100`)
  } else {
    console.log(`\n✅ QUALITY GATE PASSED: Average score ${avgScores.overall}/100`)
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════')
  console.log(`Audit complete! ${results.length}/${insights.length} insights reviewed.`)
  console.log('═══════════════════════════════════════════════════════════════')
}

runInsightsAudit()
  .catch(console.error)
  .finally(() => pool.end())
