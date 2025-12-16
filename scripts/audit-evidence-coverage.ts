/**
 * Evidence Coverage Audit Script - Phase 2
 * 
 * Purpose: Identify insights with underscoped evidence_sql queries
 * that capture only a small fraction of the total available spend.
 * 
 * For each insight:
 * 1. Execute evidence_sql to get filtered baseline
 * 2. Analyze WHERE clause filters (entity, commodity, supplier, cost_group)
 * 3. Query raw data without restrictive filters to find full baseline
 * 4. Calculate coverage percentage
 * 5. Flag insights with < 50% coverage as underscoped
 * 
 * Generates: EVIDENCE_COVERAGE_AUDIT.md
 */

import { Pool } from 'pg'
import * as fs from 'fs'
import * as path from 'path'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

interface CoverageAuditResult {
  insight_id: number
  title: string
  filtered_baseline: number
  filtered_count: number
  filter_issues: FilterIssue[]
  overall_coverage: number
  is_underscoped: boolean
  recommendations: string[]
}

interface FilterIssue {
  filter_type: string // 'entity', 'commodity', 'supplier', 'cost_group'
  filter_value: string
  captured_baseline: number
  full_baseline: number
  coverage_pct: number
  is_problematic: boolean
  suggestion: string
}

/**
 * Extract filter patterns from evidence_sql WHERE clause
 */
function extractFilters(evidenceSql: string): {
  entities: string[]
  commodities: string[]
  suppliers: string[]
  costGroups: string[]
  usesEntityLike: boolean
  usesEntityIn: boolean
} {
  const result = {
    entities: [] as string[],
    commodities: [] as string[],
    suppliers: [] as string[],
    costGroups: [] as string[],
    usesEntityLike: false,
    usesEntityIn: false
  }
  
  // Extract entity filters
  const entityInMatch = evidenceSql.match(/coupa_hfm_entity\s+IN\s*\(([^)]+)\)/i)
  if (entityInMatch) {
    result.usesEntityIn = true
    const values = entityInMatch[1].match(/'([^']+)'/g) || []
    result.entities = values.map(v => v.replace(/'/g, ''))
  }
  
  const entityLikeMatch = evidenceSql.match(/coupa_hfm_entity\s+LIKE\s+'([^']+)'/i)
  if (entityLikeMatch) {
    result.usesEntityLike = true
    result.entities = [entityLikeMatch[1]]
  }
  
  // Extract commodity filters
  const commodityMatch = evidenceSql.match(/baan_commodity\s+IN\s*\(([^)]+)\)/i)
  if (commodityMatch) {
    const values = commodityMatch[1].match(/'([^']+)'/g) || []
    result.commodities = values.map(v => v.replace(/'/g, ''))
  }
  
  // Extract supplier filters
  const supplierMatch = evidenceSql.match(/baan_supplier\s+IN\s*\(([^)]+)\)/i)
  if (supplierMatch) {
    const values = supplierMatch[1].match(/'([^']+)'/g) || []
    result.suppliers = values.map(v => v.replace(/'/g, ''))
  }
  
  // Extract cost group filters
  const costGroupMatch = evidenceSql.match(/coupa_hfm_cost_group\s+IN\s*\(([^)]+)\)/i)
  if (costGroupMatch) {
    const values = costGroupMatch[1].match(/'([^']+)'/g) || []
    result.costGroups = values.map(v => v.replace(/'/g, ''))
  }
  
  return result
}

async function auditEvidenceCoverage() {
  const client = await pool.connect()
  const auditResults: CoverageAuditResult[] = []
  
  try {
    console.log('🔍 PHASE 2: Evidence Coverage Audit\n')
    console.log('=' .repeat(80))
    
    // Fetch all insights
    const insightsResult = await client.query(`
      SELECT 
        id,
        title,
        evidence_sql,
        annualized_baseline,
        filtered_transaction_count
      FROM ai_insights
      WHERE evidence_sql IS NOT NULL
      ORDER BY id
    `)
    
    const insights = insightsResult.rows
    console.log(`\n📊 Auditing ${insights.length} insights for evidence coverage...\n`)
    
    for (const insight of insights) {
      console.log(`\n🔎 Insight #${insight.id}: ${insight.title}`)
      console.log('-'.repeat(80))
      
      try {
        // Execute evidence SQL to get filtered results
        const evidenceResult = await client.query(insight.evidence_sql)
        
        let filteredBaseline = 0
        let filteredCount = 0
        
        for (const row of evidenceResult.rows) {
          if (row.total_spend !== undefined && row.total_spend !== null) {
            filteredBaseline += parseFloat(row.total_spend.toString())
          }
          if (row.transaction_count !== undefined && row.transaction_count !== null) {
            filteredCount += parseInt(row.transaction_count.toString(), 10)
          }
        }
        
        console.log(`   Filtered baseline: $${filteredBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${filteredCount} tx)`)
        
        // Extract filters from WHERE clause
        const filters = extractFilters(insight.evidence_sql)
        const filterIssues: FilterIssue[] = []
        
        // Check entity filter coverage
        if (filters.usesEntityIn && filters.entities.length > 0) {
          // User uses IN clause - check if they should use LIKE instead
          for (const entity of filters.entities) {
            // Query with LIKE to see if there are related entities
            const likeResult = await client.query(`
              SELECT 
                COUNT(*) as transaction_count,
                SUM(
                  CASE 
                    WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
                    ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
                  END
                ) as total_spend
              FROM procurement_to_pay
              WHERE coupa_hfm_entity LIKE $1
                AND COALESCE(coupa_fiscal_year_number, baan_year) = 2024
            `, [`${entity}%`])
            
            if (likeResult.rows.length > 0 && likeResult.rows[0].total_spend) {
              const fullBaseline = parseFloat(likeResult.rows[0].total_spend)
              const coverage = (filteredBaseline / fullBaseline) * 100
              
              if (coverage < 50) {
                filterIssues.push({
                  filter_type: 'entity',
                  filter_value: `IN ('${entity}')`,
                  captured_baseline: filteredBaseline,
                  full_baseline: fullBaseline,
                  coverage_pct: coverage,
                  is_problematic: true,
                  suggestion: `Change to: coupa_hfm_entity LIKE '${entity}%' to capture all related entities (${entity}, ${entity}SVC, ${entity}Other)`
                })
                
                console.log(`   🚨 Entity filter issue: Using IN('${entity}') captures only ${coverage.toFixed(1)}% of available spend`)
                console.log(`      Full baseline with LIKE '${entity}%': $${fullBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
              }
            }
          }
        }
        
        // Check commodity filter - look for non-existent commodities
        if (filters.commodities.length > 0) {
          for (const commodity of filters.commodities) {
            const commodityResult = await client.query(`
              SELECT 
                COUNT(*) as transaction_count,
                SUM(
                  CASE 
                    WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
                    ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
                  END
                ) as total_spend
              FROM procurement_to_pay
              WHERE baan_commodity = $1
                AND COALESCE(coupa_fiscal_year_number, baan_year) = 2024
            `, [commodity])
            
            if (commodityResult.rows.length > 0) {
              const count = parseInt(commodityResult.rows[0].transaction_count)
              
              if (count === 0) {
                filterIssues.push({
                  filter_type: 'commodity',
                  filter_value: commodity,
                  captured_baseline: 0,
                  full_baseline: 0,
                  coverage_pct: 0,
                  is_problematic: true,
                  suggestion: `Remove non-existent commodity: '${commodity}' (0 transactions)`
                })
                
                console.log(`   ⚠️  Commodity '${commodity}' has 0 transactions - should be removed`)
              }
            }
          }
        }
        
        // Check if cost group filter is too restrictive
        if (filters.costGroups.length > 0 && filters.entities.length > 0) {
          // Query without cost group filter to see full spend
          const entityPattern = filters.usesEntityLike ? filters.entities[0] : filters.entities[0] + '%'
          
          const noCostGroupResult = await client.query(`
            SELECT 
              COUNT(*) as transaction_count,
              SUM(
                CASE 
                  WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
                  ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
                END
              ) as total_spend
            FROM procurement_to_pay
            WHERE coupa_hfm_entity LIKE $1
              ${filters.commodities.length > 0 ? `AND baan_commodity IN (${filters.commodities.map(c => `'${c}'`).join(',')})` : ''}
              AND COALESCE(coupa_fiscal_year_number, baan_year) = 2024
          `, [entityPattern])
          
          if (noCostGroupResult.rows.length > 0 && noCostGroupResult.rows[0].total_spend) {
            const fullBaseline = parseFloat(noCostGroupResult.rows[0].total_spend)
            const coverage = (filteredBaseline / fullBaseline) * 100
            
            if (coverage < 50) {
              filterIssues.push({
                filter_type: 'cost_group',
                filter_value: filters.costGroups.join(', '),
                captured_baseline: filteredBaseline,
                full_baseline: fullBaseline,
                coverage_pct: coverage,
                is_problematic: true,
                suggestion: `Cost group filter too restrictive - captures only ${coverage.toFixed(1)}% of spend. Consider removing or expanding.`
              })
              
              console.log(`   🚨 Cost group filter issue: Captures only ${coverage.toFixed(1)}% of available spend`)
              console.log(`      Full baseline without cost group filter: $${fullBaseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
            }
          }
        }
        
        // Determine overall coverage and recommendations
        const isUnderscoped = filterIssues.some(issue => issue.is_problematic)
        const minCoverage = filterIssues.length > 0 
          ? Math.min(...filterIssues.map(i => i.coverage_pct))
          : 100
        
        const recommendations: string[] = []
        
        if (isUnderscoped) {
          recommendations.push('⚠️ UNDERSCOPED: Evidence SQL captures significantly less than full available spend')
          filterIssues.forEach(issue => {
            if (issue.is_problematic) {
              recommendations.push(issue.suggestion)
            }
          })
        }
        
        auditResults.push({
          insight_id: insight.id,
          title: insight.title,
          filtered_baseline: filteredBaseline,
          filtered_count: filteredCount,
          filter_issues: filterIssues,
          overall_coverage: minCoverage,
          is_underscoped: isUnderscoped,
          recommendations
        })
        
        if (isUnderscoped) {
          console.log(`   ❌ Status: UNDERSCOPED (${minCoverage.toFixed(1)}% coverage)`)
        } else {
          console.log(`   ✅ Status: OK`)
        }
        
      } catch (error: any) {
        console.error(`   ❌ Error auditing insight: ${error.message}`)
        auditResults.push({
          insight_id: insight.id,
          title: insight.title,
          filtered_baseline: 0,
          filtered_count: 0,
          filter_issues: [],
          overall_coverage: 0,
          is_underscoped: false,
          recommendations: [`Error: ${error.message}`]
        })
      }
    }
    
    // Generate report
    await generateCoverageReport(auditResults)
    
    // Print summary
    console.log('\n' + '='.repeat(80))
    console.log('📋 AUDIT SUMMARY')
    console.log('='.repeat(80))
    
    const underscopedInsights = auditResults.filter(r => r.is_underscoped)
    const healthyInsights = auditResults.filter(r => !r.is_underscoped && r.filtered_baseline > 0)
    
    console.log(`\nTotal insights audited: ${auditResults.length}`)
    console.log(`✅ Healthy (good coverage): ${healthyInsights.length}`)
    console.log(`🚨 Underscoped (<50% coverage): ${underscopedInsights.length}`)
    
    if (underscopedInsights.length > 0) {
      console.log(`\n⚠️  Insights requiring attention:`)
      underscopedInsights.forEach(insight => {
        console.log(`   - Insight #${insight.insight_id}: ${insight.title} (${insight.overall_coverage.toFixed(1)}% coverage)`)
      })
    }
    
    console.log(`\n📄 Full report generated: EVIDENCE_COVERAGE_AUDIT.md`)
    console.log('\n' + '='.repeat(80))
    console.log('✅ PHASE 2 COMPLETE\n')
    
  } finally {
    client.release()
    await pool.end()
  }
}

async function generateCoverageReport(results: CoverageAuditResult[]) {
  const reportPath = path.join(process.cwd(), 'EVIDENCE_COVERAGE_AUDIT.md')
  
  let report = `# Evidence Coverage Audit Report\n\n`
  report += `**Generated:** ${new Date().toISOString()}\n\n`
  
  report += `## Executive Summary\n\n`
  const underscopedInsights = results.filter(r => r.is_underscoped)
  const healthyInsights = results.filter(r => !r.is_underscoped && r.filtered_baseline > 0)
  
  report += `- **Total Insights Audited:** ${results.length}\n`
  report += `- **Healthy Coverage (≥50%):** ${healthyInsights.length}\n`
  report += `- **Underscoped (<50%):** ${underscopedInsights.length}\n\n`
  
  if (underscopedInsights.length > 0) {
    report += `## 🚨 Underscoped Insights\n\n`
    report += `These insights have evidence_sql queries that capture less than 50% of the available spend:\n\n`
    
    for (const result of underscopedInsights) {
      report += `### Insight #${result.insight_id}: ${result.title}\n\n`
      report += `- **Filtered Baseline:** $${result.filtered_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${result.filtered_count} transactions)\n`
      report += `- **Coverage:** ${result.overall_coverage.toFixed(1)}%\n\n`
      
      if (result.filter_issues.length > 0) {
        report += `**Filter Issues:**\n\n`
        result.filter_issues.forEach(issue => {
          if (issue.is_problematic) {
            report += `- **${issue.filter_type.toUpperCase()}:** ${issue.filter_value}\n`
            report += `  - Captured: $${issue.captured_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}\n`
            report += `  - Full Available: $${issue.full_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })}\n`
            report += `  - Coverage: ${issue.coverage_pct.toFixed(1)}%\n`
            report += `  - **Suggestion:** ${issue.suggestion}\n\n`
          }
        })
      }
      
      if (result.recommendations.length > 0) {
        report += `**Recommendations:**\n\n`
        result.recommendations.forEach(rec => {
          report += `- ${rec}\n`
        })
        report += `\n`
      }
      
      report += `---\n\n`
    }
  }
  
  report += `## ✅ Healthy Insights\n\n`
  report += `These insights have appropriate coverage (≥50%):\n\n`
  report += `| ID | Title | Baseline | Transactions | Coverage |\n`
  report += `|----|-------|----------|--------------|----------|\n`
  
  for (const result of healthyInsights) {
    report += `| ${result.insight_id} | ${result.title} | $${result.filtered_baseline.toLocaleString('en-US', { minimumFractionDigits: 0 })} | ${result.filtered_count} | ${result.overall_coverage.toFixed(1)}% |\n`
  }
  
  report += `\n## Recommendations\n\n`
  
  if (underscopedInsights.length > 0) {
    report += `1. **Immediate Action:** Review and fix the ${underscopedInsights.length} underscoped insights\n`
    report += `2. Update evidence_sql queries to use LIKE patterns instead of restrictive IN clauses\n`
    report += `3. Remove non-existent commodity/supplier filters\n`
    report += `4. Consider removing overly restrictive cost_group filters\n`
    report += `5. Re-run baseline recalculation after fixes\n\n`
  } else {
    report += `All insights have appropriate coverage. No action needed.\n\n`
  }
  
  fs.writeFileSync(reportPath, report)
  console.log(`\n📄 Coverage audit report saved to: ${reportPath}`)
}

// Run the audit
auditEvidenceCoverage().catch(console.error)
