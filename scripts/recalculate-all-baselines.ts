import { Pool } from 'pg'
import * as fs from 'fs'
import * as path from 'path'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

interface InsightBaseline {
  id: number
  title: string
  evidence_sql: string | null
  current_baseline: number | null
  current_transaction_count: number | null
  filter_metadata: any
  savings_percentage: number | null
  current_savings_amount: number | null
}

interface BaselineValidationResult {
  insight_id: number
  title: string
  current_baseline: number
  correct_baseline: number
  current_count: number
  correct_count: number
  difference_pct: number
  difference_amount: number
  needs_investigation: boolean
  filter_metadata: any
  recalculated_savings: number
  savings_difference: number
  error?: string
}

async function recalculateAllBaselines(dryRun: boolean = true) {
  const client = await pool.connect()
  const results: BaselineValidationResult[] = []
  
  try {
    console.log('🔍 Fetching all insights for baseline validation...\n')
    
    // Fetch all insights
    const insightsResult = await client.query<InsightBaseline>(`
      SELECT 
        id,
        title,
        evidence_sql,
        annualized_baseline as current_baseline,
        filtered_transaction_count as current_transaction_count,
        filter_metadata,
        savings_percentage,
        savings_amount as current_savings_amount
      FROM ai_insights
      ORDER BY id
    `)
    
    const insights = insightsResult.rows
    console.log(`📊 Found ${insights.length} insights to validate\n`)
    console.log('=' .repeat(100))
    
    for (const insight of insights) {
      console.log(`\n🔎 Validating Insight #${insight.id}: ${insight.title}`)
      console.log('-'.repeat(100))
      
      // Skip if no evidence SQL
      if (!insight.evidence_sql) {
        console.log(`⚠️  No evidence_sql found - skipping`)
        results.push({
          insight_id: insight.id,
          title: insight.title,
          current_baseline: insight.current_baseline || 0,
          correct_baseline: 0,
          current_count: insight.current_transaction_count || 0,
          correct_count: 0,
          difference_pct: 0,
          difference_amount: 0,
          needs_investigation: false,
          filter_metadata: insight.filter_metadata,
          recalculated_savings: 0,
          savings_difference: 0,
          error: 'No evidence_sql query'
        })
        continue
      }
      
      try {
        // Execute the evidence SQL
        console.log(`📝 Executing evidence_sql query...`)
        const evidenceResult = await client.query(insight.evidence_sql)
        
        // Calculate the correct baseline and transaction count
        // Evidence SQL should return total_spend and transaction_count columns
        let correctBaseline = 0
        let correctCount = 0
        
        // Aggregate the results
        for (const row of evidenceResult.rows) {
          if (row.total_spend !== undefined && row.total_spend !== null) {
            correctBaseline += parseFloat(row.total_spend.toString())
          }
          if (row.transaction_count !== undefined && row.transaction_count !== null) {
            correctCount += parseInt(row.transaction_count.toString(), 10)
          }
        }
        
        const currentBaseline = parseFloat(insight.current_baseline?.toString() || '0')
        const currentCount = parseInt(insight.current_transaction_count?.toString() || '0', 10)
        
        // Calculate difference
        const differenceAmount = correctBaseline - currentBaseline
        const differencePct = currentBaseline > 0 
          ? (Math.abs(differenceAmount) / currentBaseline) * 100 
          : (correctBaseline > 0 ? 100 : 0)
        
        // Recalculate savings based on correct baseline
        const savingsPercentage = parseFloat(insight.savings_percentage?.toString() || '0')
        const recalculatedSavings = (correctBaseline * savingsPercentage) / 100
        const currentSavingsAmount = parseFloat(insight.current_savings_amount?.toString() || '0')
        const savingsDifference = recalculatedSavings - currentSavingsAmount
        
        const needsInvestigation = differencePct > 10
        
        // Log results
        console.log(`📊 Current baseline: $${currentBaseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${currentCount} transactions)`)
        console.log(`✅ Correct baseline: $${correctBaseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${correctCount} transactions)`)
        console.log(`📈 Difference: $${Math.abs(differenceAmount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${differencePct.toFixed(2)}%)`)
        
        if (savingsPercentage > 0) {
          console.log(`💰 Current savings: $${currentSavingsAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
          console.log(`💰 Recalculated savings: $${recalculatedSavings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
          console.log(`💰 Savings difference: $${Math.abs(savingsDifference).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
        }
        
        if (needsInvestigation) {
          console.log(`🚨 NEEDS INVESTIGATION: Difference > 10%`)
          console.log(`🔍 Filter metadata:`, JSON.stringify(insight.filter_metadata, null, 2))
        } else if (differencePct > 1) {
          console.log(`⚠️  Minor difference detected (${differencePct.toFixed(2)}%)`)
        } else {
          console.log(`✅ Baseline is accurate`)
        }
        
        results.push({
          insight_id: insight.id,
          title: insight.title,
          current_baseline: currentBaseline,
          correct_baseline: correctBaseline,
          current_count: currentCount,
          correct_count: correctCount,
          difference_pct: differencePct,
          difference_amount: differenceAmount,
          needs_investigation: needsInvestigation,
          filter_metadata: insight.filter_metadata,
          recalculated_savings: recalculatedSavings,
          savings_difference: savingsDifference
        })
        
        // Update database if not dry run and difference > 1%
        if (!dryRun && differencePct > 1) {
          console.log(`🔄 Updating database with correct baseline...`)
          await client.query(`
            UPDATE ai_insights
            SET 
              annualized_baseline = $1,
              filtered_transaction_count = $2,
              savings_amount = $3,
              baseline_calculation_date = NOW()
            WHERE id = $4
          `, [correctBaseline, correctCount, recalculatedSavings, insight.id])
          console.log(`✅ Updated successfully`)
        }
        
      } catch (error: any) {
        console.error(`❌ Error executing evidence_sql for insight #${insight.id}:`, error.message)
        results.push({
          insight_id: insight.id,
          title: insight.title,
          current_baseline: insight.current_baseline || 0,
          correct_baseline: 0,
          current_count: insight.current_transaction_count || 0,
          correct_count: 0,
          difference_pct: 0,
          difference_amount: 0,
          needs_investigation: true,
          filter_metadata: insight.filter_metadata,
          recalculated_savings: 0,
          savings_difference: 0,
          error: error.message
        })
      }
    }
    
    console.log('\n' + '='.repeat(100))
    console.log('📋 SUMMARY STATISTICS')
    console.log('='.repeat(100))
    
    const totalInsights = results.length
    const insightsWithErrors = results.filter(r => r.error).length
    const insightsNeedingInvestigation = results.filter(r => r.needs_investigation && !r.error).length
    const insightsWithMinorDifference = results.filter(r => r.difference_pct > 1 && r.difference_pct <= 10 && !r.error).length
    const accurateInsights = results.filter(r => r.difference_pct <= 1 && !r.error).length
    
    console.log(`\nTotal insights analyzed: ${totalInsights}`)
    console.log(`✅ Accurate baselines (≤1% difference): ${accurateInsights}`)
    console.log(`⚠️  Minor differences (1-10%): ${insightsWithMinorDifference}`)
    console.log(`🚨 Critical differences (>10%): ${insightsNeedingInvestigation}`)
    console.log(`❌ Errors during validation: ${insightsWithErrors}`)
    
    // Generate report
    await generateReport(results, dryRun)
    
    if (dryRun) {
      console.log(`\n⚠️  DRY RUN MODE - No database updates were made`)
      console.log(`Run with dryRun=false to apply updates`)
    } else {
      console.log(`\n✅ Database updates complete`)
    }
    
  } finally {
    client.release()
  }
}

async function generateReport(results: BaselineValidationResult[], dryRun: boolean) {
  const reportPath = path.join(process.cwd(), 'BASELINE_RECALCULATION_REPORT.md')
  
  let report = `# Baseline Recalculation Report\n\n`
  report += `**Generated:** ${new Date().toISOString()}\n`
  report += `**Mode:** ${dryRun ? 'DRY RUN' : 'LIVE UPDATE'}\n\n`
  
  report += `## Executive Summary\n\n`
  const totalInsights = results.length
  const insightsWithErrors = results.filter(r => r.error).length
  const insightsNeedingInvestigation = results.filter(r => r.needs_investigation && !r.error).length
  const insightsWithMinorDifference = results.filter(r => r.difference_pct > 1 && r.difference_pct <= 10 && !r.error).length
  const accurateInsights = results.filter(r => r.difference_pct <= 1 && !r.error).length
  
  report += `- **Total Insights Analyzed:** ${totalInsights}\n`
  report += `- **Accurate Baselines (≤1% difference):** ${accurateInsights}\n`
  report += `- **Minor Differences (1-10%):** ${insightsWithMinorDifference}\n`
  report += `- **Critical Differences (>10%):** ${insightsNeedingInvestigation}\n`
  report += `- **Errors During Validation:** ${insightsWithErrors}\n\n`
  
  // Critical Issues Section
  if (insightsNeedingInvestigation > 0) {
    report += `## 🚨 Critical Issues (>10% Difference)\n\n`
    const criticalResults = results.filter(r => r.needs_investigation && !r.error)
    
    for (const result of criticalResults) {
      report += `### Insight #${result.insight_id}: ${result.title}\n\n`
      report += `- **Current Baseline:** $${result.current_baseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.current_count} transactions)\n`
      report += `- **Correct Baseline:** $${result.correct_baseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.correct_count} transactions)\n`
      report += `- **Difference:** $${Math.abs(result.difference_amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.difference_pct.toFixed(2)}%)\n`
      report += `- **Recalculated Savings:** $${result.recalculated_savings.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`
      report += `- **Savings Difference:** $${Math.abs(result.savings_difference).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n`
      report += `- **Filter Metadata:** \`\`\`json\n${JSON.stringify(result.filter_metadata, null, 2)}\n\`\`\`\n\n`
    }
  }
  
  // Minor Issues Section
  if (insightsWithMinorDifference > 0) {
    report += `## ⚠️ Minor Differences (1-10%)\n\n`
    const minorResults = results.filter(r => r.difference_pct > 1 && r.difference_pct <= 10 && !r.error)
    
    for (const result of minorResults) {
      report += `### Insight #${result.insight_id}: ${result.title}\n\n`
      report += `- **Current Baseline:** $${result.current_baseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.current_count} transactions)\n`
      report += `- **Correct Baseline:** $${result.correct_baseline.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.correct_count} transactions)\n`
      report += `- **Difference:** $${Math.abs(result.difference_amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${result.difference_pct.toFixed(2)}%)\n\n`
    }
  }
  
  // Errors Section
  if (insightsWithErrors > 0) {
    report += `## ❌ Errors\n\n`
    const errorResults = results.filter(r => r.error)
    
    for (const result of errorResults) {
      report += `### Insight #${result.insight_id}: ${result.title}\n\n`
      report += `- **Error:** ${result.error}\n\n`
    }
  }
  
  // All Results Table
  report += `## Complete Results\n\n`
  report += `| ID | Title | Current Baseline | Correct Baseline | Difference % | Status |\n`
  report += `|----|-------|------------------|------------------|--------------|--------|\n`
  
  for (const result of results) {
    const status = result.error 
      ? '❌ Error' 
      : result.needs_investigation 
        ? '🚨 Critical' 
        : result.difference_pct > 1 
          ? '⚠️ Minor' 
          : '✅ Accurate'
    
    report += `| ${result.insight_id} | ${result.title} | $${result.current_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} | $${result.correct_baseline.toLocaleString('en-US', { minimumFractionDigits: 2 })} | ${result.difference_pct.toFixed(2)}% | ${status} |\n`
  }
  
  report += `\n## Recommendations\n\n`
  if (insightsNeedingInvestigation > 0) {
    report += `1. **Immediate Action Required:** Investigate and fix the ${insightsNeedingInvestigation} insights with critical baseline differences (>10%)\n`
    report += `2. Review filter_metadata to understand why baselines are incorrect\n`
    report += `3. Update evidence_sql queries to include all relevant entities and cost groups\n`
  }
  if (insightsWithMinorDifference > 0) {
    report += `4. Review ${insightsWithMinorDifference} insights with minor differences (1-10%) to ensure accuracy\n`
  }
  if (insightsWithErrors > 0) {
    report += `5. Fix ${insightsWithErrors} insights with SQL execution errors\n`
  }
  
  fs.writeFileSync(reportPath, report)
  console.log(`\n📄 Report generated: ${reportPath}`)
}

// Run the script
const dryRun = process.argv.includes('--dry-run') || !process.argv.includes('--execute')

console.log(`\n🚀 Starting baseline recalculation...`)
console.log(`Mode: ${dryRun ? 'DRY RUN (no database updates)' : 'LIVE UPDATE'}\n`)

recalculateAllBaselines(dryRun)
  .then(() => {
    console.log('\n✅ Baseline recalculation complete')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Fatal error:', error)
    process.exit(1)
  })
