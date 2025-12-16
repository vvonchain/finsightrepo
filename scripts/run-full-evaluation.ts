/**
 * Full V2 Evaluation Pipeline
 * 
 * Runs complete evaluation:
 * 1. Execute 50 queries against API
 * 2. Score responses with LLM judge
 * 3. Generate markdown report
 */

import { runEvaluation } from './run-v2-evaluation'
import { judgeEvaluationRun } from './llm-judge'
import { generateReport } from './generate-eval-report'
import { DatabaseClient as Database } from './lib/database-client'

async function runFullEvaluation() {
  console.log('╔═══════════════════════════════════════════════════════════════╗')
  console.log('║         FinSight AI - V2 Performance Evaluation Suite        ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  
  try {
    // Step 1: Run all queries
    console.log('📊 STEP 1: Running 50 evaluation queries...\n')
    await runEvaluation()
    
    // Get the latest run ID
    const runResult = await Database.query(`
      SELECT id FROM eval_runs ORDER BY created_at DESC LIMIT 1
    `)
    
    if (runResult.rows.length === 0) {
      throw new Error('No evaluation run found')
    }
    
    const runId = runResult.rows[0].id
    console.log(`\n✅ Step 1 complete! Run ID: ${runId}\n`)
    
    // Step 2: Score with LLM judge
    console.log('🤖 STEP 2: Scoring responses with LLM judge...\n')
    await judgeEvaluationRun(runId)
    console.log('\n✅ Step 2 complete!\n')
    
    // Step 3: Generate report
    console.log('📝 STEP 3: Generating comprehensive report...\n')
    const reportFile = await generateReport(runId)
    console.log(`\n✅ Step 3 complete!\n`)
    
    // Final summary
    const summaryResult = await Database.query(`
      SELECT 
        total_queries,
        successful_queries,
        failed_queries,
        avg_response_time_ms,
        avg_quality_score
      FROM eval_runs WHERE id = $1
    `, [runId])
    
    const summary = summaryResult.rows[0]
    const successRate = ((summary.successful_queries / summary.total_queries) * 100).toFixed(1)
    
    console.log('╔═══════════════════════════════════════════════════════════════╗')
    console.log('║                    EVALUATION COMPLETE                        ║')
    console.log('╚═══════════════════════════════════════════════════════════════╝\n')
    console.log(`📊 Success Rate:      ${successRate}% (${summary.successful_queries}/${summary.total_queries})`)
    console.log(`⚡ Avg Response Time: ${summary.avg_response_time_ms.toFixed(0)}ms`)
    console.log(`🎯 Avg Quality Score: ${summary.avg_quality_score.toFixed(1)}/100`)
    console.log(`\n📄 Report saved: ${reportFile}`)
    console.log(`\nRun ID: ${runId} (for future reference)\n`)
    
  } catch (error: any) {
    console.error('\n❌ Evaluation failed:', error.message)
    throw error
  }
}

// Execute if run directly
if (require.main === module) {
  runFullEvaluation()
    .then(() => {
      console.log('✅ All done!')
      process.exit(0)
    })
    .catch((error) => {
      console.error('❌ Fatal error:', error)
      process.exit(1)
    })
}

export { runFullEvaluation }
