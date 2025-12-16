/**
 * Analyze Evidence Files for Sync Issues with Insights
 * Identifies evidence data that doesn't align with insight claims
 * Run with: npx tsx scripts/analyze-evidence-sync.ts
 */

import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

interface EvidenceIssue {
  insightId: number
  insightTitle: string
  issueType: string
  severity: 'critical' | 'warning' | 'info'
  description: string
  details?: Record<string, any>
}

async function analyzeInsightEvidence(insightId: number): Promise<EvidenceIssue[]> {
  const issues: EvidenceIssue[] = []
  
  const result = await pool.query(`
    SELECT 
      id, title, description, category,
      savings_amount, savings_lower_bound, savings_upper_bound,
      annualized_baseline, confidence,
      evidence_sql, evidence_data_json, evidence_tables,
      key_findings, recommendations,
      hfm_entities, hfm_cost_groups, suppliers, commodities,
      time_period_years, filtered_transaction_count
    FROM ai_insights
    WHERE id = $1
  `, [insightId])
  
  if (result.rows.length === 0) return issues
  
  const insight = result.rows[0]
  
  // Parse evidence data
  let evidenceData: any[] = []
  try {
    if (insight.evidence_data_json) {
      evidenceData = typeof insight.evidence_data_json === 'string' 
        ? JSON.parse(insight.evidence_data_json) 
        : insight.evidence_data_json
    }
  } catch (e) {
    issues.push({
      insightId,
      insightTitle: insight.title,
      issueType: 'INVALID_EVIDENCE_JSON',
      severity: 'critical',
      description: 'Evidence data JSON is malformed or unparseable'
    })
    return issues
  }
  
  // Check 1: No evidence data
  if (!evidenceData || evidenceData.length === 0) {
    issues.push({
      insightId,
      insightTitle: insight.title,
      issueType: 'NO_EVIDENCE_DATA',
      severity: 'critical',
      description: 'Insight has no underlying evidence data to support claims'
    })
    return issues
  }
  
  // Check 2: Evidence SQL missing
  if (!insight.evidence_sql || insight.evidence_sql.trim().length === 0) {
    issues.push({
      insightId,
      insightTitle: insight.title,
      issueType: 'NO_EVIDENCE_SQL',
      severity: 'warning',
      description: 'No SQL query to reproduce evidence data'
    })
  }
  
  // Check 3: Calculate total spend from evidence
  let evidenceTotal = 0
  let recordCount = 0
  const spendFields = ['spend_amount', 'reporting_total', 'amount', 'total']
  
  for (const record of evidenceData) {
    recordCount++
    for (const field of spendFields) {
      if (record[field] && typeof record[field] === 'number') {
        evidenceTotal += record[field]
        break
      }
    }
  }
  
  // Check 4: Compare evidence total to baseline
  const baseline = parseFloat(insight.annualized_baseline) || 0
  if (baseline > 0 && evidenceTotal > 0) {
    const variance = Math.abs(evidenceTotal - baseline) / baseline
    if (variance > 0.5) {
      issues.push({
        insightId,
        insightTitle: insight.title,
        issueType: 'BASELINE_MISMATCH',
        severity: 'warning',
        description: `Evidence total ($${(evidenceTotal/1000000).toFixed(2)}M) differs from baseline ($${(baseline/1000000).toFixed(2)}M) by ${(variance * 100).toFixed(1)}%`,
        details: { evidenceTotal, baseline, variance: variance * 100 }
      })
    }
  }
  
  // Check 5: Record count mismatch - count from grouped evidence
  const claimedCount = parseInt(insight.filtered_transaction_count) || 0
  let evidenceTotalRecords = 0
  for (const record of evidenceData) {
    const countFields = ['record_count', 'transaction_count', 'count']
    let found = false
    for (const field of countFields) {
      if (record[field]) {
        evidenceTotalRecords += parseInt(record[field]) || 0
        found = true
        break
      }
    }
    if (!found) evidenceTotalRecords++
  }
  
  if (claimedCount > 0 && evidenceTotalRecords > 0) {
    const countVariance = Math.abs(evidenceTotalRecords - claimedCount) / claimedCount
    if (countVariance > 0.2) {
      issues.push({
        insightId,
        insightTitle: insight.title,
        issueType: 'RECORD_COUNT_MISMATCH',
        severity: 'info',
        description: `Evidence totals ${evidenceTotalRecords} records but insight claims ${claimedCount} (${(countVariance * 100).toFixed(1)}% difference)`,
        details: { evidenceRecords: evidenceTotalRecords, claimedRecords: claimedCount }
      })
    }
  }
  
  // Check 6: Fiscal year coverage
  const claimedYears = insight.time_period_years || []
  const evidenceYears = new Set<number>()
  for (const record of evidenceData) {
    if (record.fiscal_year) evidenceYears.add(record.fiscal_year)
    if (record.year) evidenceYears.add(record.year)
  }
  
  for (const year of claimedYears) {
    if (!evidenceYears.has(year)) {
      issues.push({
        insightId,
        insightTitle: insight.title,
        issueType: 'MISSING_YEAR_DATA',
        severity: 'warning',
        description: `Insight claims data for FY${year} but evidence contains no records for this year`,
        details: { claimedYear: year, evidenceYears: Array.from(evidenceYears) }
      })
    }
  }
  
  // Check 7: Entity coverage
  const claimedEntities = insight.hfm_entities || []
  const evidenceEntities = new Set<string>()
  for (const record of evidenceData) {
    if (record.hfm_entity) evidenceEntities.add(record.hfm_entity)
  }
  
  if (claimedEntities.length > 0 && evidenceEntities.size > 0) {
    for (const entity of claimedEntities) {
      if (!evidenceEntities.has(entity)) {
        issues.push({
          insightId,
          insightTitle: insight.title,
          issueType: 'MISSING_ENTITY_DATA',
          severity: 'warning',
          description: `Insight claims data for ${entity} but evidence contains no records for this entity`,
          details: { claimedEntity: entity, evidenceEntities: Array.from(evidenceEntities) }
        })
      }
    }
  }
  
  // Check 8: Key findings verification - look for quantified claims
  const keyFindings = insight.key_findings || ''
  const percentageMatches = keyFindings.match(/\d+%/g) || []
  const dollarMatches = keyFindings.match(/\$[\d,]+[KMB]?/gi) || []
  const vendorCountMatches = keyFindings.match(/(\d+)\s*(vendor|supplier)s?/gi) || []
  
  // Count unique suppliers in evidence
  const evidenceSuppliers = new Set<string>()
  for (const record of evidenceData) {
    if (record.supplier) evidenceSuppliers.add(record.supplier)
  }
  
  // Check vendor count claims
  for (const match of vendorCountMatches) {
    const claimed = parseInt(match.match(/\d+/)?.[0] || '0')
    if (claimed > 0 && evidenceSuppliers.size > 0) {
      const variance = Math.abs(evidenceSuppliers.size - claimed) / claimed
      if (variance > 0.3) {
        issues.push({
          insightId,
          insightTitle: insight.title,
          issueType: 'VENDOR_COUNT_CLAIM_MISMATCH',
          severity: 'info',
          description: `Key findings claim ${claimed} vendors but evidence shows ${evidenceSuppliers.size} unique suppliers`,
          details: { claimedVendors: claimed, evidenceVendors: evidenceSuppliers.size }
        })
      }
    }
  }
  
  // Check 9: Savings reasonableness
  const savingsUpper = parseFloat(insight.savings_upper_bound) || 0
  if (baseline > 0 && savingsUpper > 0) {
    const savingsPercent = (savingsUpper / baseline) * 100
    if (savingsPercent > 20) {
      issues.push({
        insightId,
        insightTitle: insight.title,
        issueType: 'AGGRESSIVE_SAVINGS_CLAIM',
        severity: 'info',
        description: `Upper savings estimate of ${savingsPercent.toFixed(1)}% of baseline may be aggressive for typical cost optimization`,
        details: { savingsPercent, savingsUpper, baseline }
      })
    }
  }
  
  return issues
}

async function main() {
  console.log('=' .repeat(80))
  console.log('EVIDENCE SYNC ANALYSIS REPORT')
  console.log('Bio Lab Products Manufacturing - CFO Verification')
  console.log('=' .repeat(80))
  console.log('')
  
  const result = await pool.query('SELECT id, title FROM ai_insights ORDER BY id')
  
  let totalIssues = 0
  let criticalCount = 0
  let warningCount = 0
  let infoCount = 0
  
  const allIssues: EvidenceIssue[] = []
  
  for (const row of result.rows) {
    const issues = await analyzeInsightEvidence(row.id)
    allIssues.push(...issues)
    totalIssues += issues.length
    
    for (const issue of issues) {
      if (issue.severity === 'critical') criticalCount++
      else if (issue.severity === 'warning') warningCount++
      else infoCount++
    }
  }
  
  // Group issues by insight
  const issuesByInsight = new Map<number, EvidenceIssue[]>()
  for (const issue of allIssues) {
    if (!issuesByInsight.has(issue.insightId)) {
      issuesByInsight.set(issue.insightId, [])
    }
    issuesByInsight.get(issue.insightId)!.push(issue)
  }
  
  // Print summary
  console.log('SUMMARY')
  console.log('-'.repeat(40))
  console.log(`Total Insights Analyzed: ${result.rows.length}`)
  console.log(`Total Issues Found: ${totalIssues}`)
  console.log(`  - Critical: ${criticalCount}`)
  console.log(`  - Warning: ${warningCount}`)
  console.log(`  - Info: ${infoCount}`)
  console.log('')
  
  // Print issues by insight
  console.log('DETAILED FINDINGS')
  console.log('-'.repeat(40))
  
  for (const [insightId, issues] of issuesByInsight) {
    const insight = result.rows.find(r => r.id === insightId)
    console.log('')
    console.log(`INSIGHT #${insightId}: ${insight?.title}`)
    console.log('')
    
    for (const issue of issues) {
      const severityIcon = issue.severity === 'critical' ? '🔴' : issue.severity === 'warning' ? '🟡' : '🔵'
      console.log(`  ${severityIcon} [${issue.severity.toUpperCase()}] ${issue.issueType}`)
      console.log(`     ${issue.description}`)
      if (issue.details) {
        console.log(`     Details: ${JSON.stringify(issue.details)}`)
      }
    }
  }
  
  // Print clean insights
  console.log('')
  console.log('CLEAN INSIGHTS (No Issues)')
  console.log('-'.repeat(40))
  
  for (const row of result.rows) {
    if (!issuesByInsight.has(row.id)) {
      console.log(`  ✅ #${row.id}: ${row.title}`)
    }
  }
  
  console.log('')
  console.log('=' .repeat(80))
  console.log('END OF REPORT')
  console.log('=' .repeat(80))
  
  await pool.end()
}

main().catch(err => {
  console.error('Error:', err)
  process.exit(1)
})
