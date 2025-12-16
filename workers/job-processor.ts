/**
 * Replit Native Background Job Worker
 * 
 * Always-on worker process that continuously polls the job queue and processes jobs.
 * Designed to run as a Reserved VM Deployment on Replit.
 * 
 * Features:
 * - Continuous job polling with configurable interval
 * - Automatic retry with exponential backoff
 * - Stale job recovery
 * - Graceful shutdown handling
 * - Support for multiple job types
 */

import { JobQueueService } from '../lib/services/job-queue';
// TODO: Consolidation - MastraOrchestrator service removed
import { SummaryValidator } from '../lib/utils/summary-validator';
import Database from '../lib/database';

const WORKER_ID = `worker-${process.pid}-${Date.now()}`;
const POLL_INTERVAL = 2000; // 2 seconds
const STALE_JOB_CHECK_INTERVAL = 60000; // 1 minute
const CLEANUP_INTERVAL = 24 * 60 * 60 * 1000; // 24 hours

let isShuttingDown = false;

/**
 * Process a single insight generation job
 */
async function processSingleInsight(payload: any): Promise<any> {
  const { category, query, quality_threshold = 0.7, timeframe, batchId } = payload;
  
  console.log(`[Worker ${WORKER_ID}] Processing single insight: ${query}`);
  
  // TODO: Consolidation - service removed
  // const orchestrator = new MastraOrchestrator();
  // const dataResult = await orchestrator.executeQuery(query);
  
  // Temporary stub
  const dataResult = { retrievedData: [], confidence: 0 };
  
  if (!dataResult.retrievedData || dataResult.retrievedData.length === 0) {
    return {
      success: false,
      error: 'No data retrieved',
      confidence: 0
    };
  }
  
  // Calculate total spend for validation
  const calculatedTotal = dataResult.retrievedData.reduce((sum: number, r: any) => {
    return sum + (Number(r.reporting_total || r.total_spend || 0));
  }, 0);
  
  // Validate data (simplified - expand based on query type)
  let validation = { isValid: true, message: 'Validation passed' };
  const queryLower = query.toLowerCase();
  
  // Check for specific entities to validate
  if (queryLower.includes('ilensys')) {
    const validationResult = await SummaryValidator.validateSupplierSpend('ILENSYS', calculatedTotal);
    validation = { isValid: validationResult.isValid, message: validationResult.message || '' };
  } else if (queryLower.includes('fastenal')) {
    const validationResult = await SummaryValidator.validateSupplierSpend('FASTENAL', calculatedTotal);
    validation = { isValid: validationResult.isValid, message: validationResult.message || '' };
  }
  
  // Calculate confidence
  const dataVolumeScore = dataResult.retrievedData.length >= 10 ? 0.4 : 0.2;
  const validationScore = validation.isValid ? 0.4 : 0.1;
  const queryConfidenceScore = dataResult.confidence || 0.2;
  const confidence = dataVolumeScore + validationScore + queryConfidenceScore;
  
  // Quality check
  if (confidence < quality_threshold) {
    return {
      success: false,
      error: `Confidence ${confidence.toFixed(2)} below threshold ${quality_threshold}`,
      confidence
    };
  }
  
  // Store insight in ai_insights table
  const client = await Database.getClient();
  try {
    const result = await client.query(`
      INSERT INTO ai_insights (
        title, 
        description, 
        category, 
        confidence,
        generation_method,
        batch_id,
        source_data,
        created_at
      ) VALUES ($1, $2, $3, $4, 'background_job', $5, $6, NOW())
      RETURNING id
    `, [
      `Insight from: ${query.substring(0, 100)}`,
      dataResult.answer || 'Generated insight',
      category,
      confidence,
      batchId || null,
      JSON.stringify(dataResult.retrievedData)
    ]);
    
    const insightId = result.rows[0].id;
    
    return {
      success: true,
      insightId,
      confidence,
      recordCount: dataResult.retrievedData.length,
      validation
    };
  } finally {
    client.release();
  }
}

/**
 * Process batch insights generation job
 */
async function processBatchInsights(payload: any): Promise<any> {
  const { batchId, queries, category, quality_threshold, timeframe } = payload;
  
  console.log(`[Worker ${WORKER_ID}] Processing batch: ${batchId} (${queries.length} queries)`);
  
  const results = [];
  
  for (const query of queries) {
    try {
      const result = await processSingleInsight({
        category,
        query,
        quality_threshold,
        timeframe,
        batchId
      });
      
      results.push({
        query,
        ...result
      });
    } catch (error: any) {
      results.push({
        query,
        success: false,
        error: error.message
      });
    }
  }
  
  const successCount = results.filter(r => r.success).length;
  const failedCount = results.length - successCount;
  
  // Update batch job status
  await Database.query(`
    UPDATE insight_generation_jobs
    SET generated_insights = $1,
        failed_insights = $2,
        status = 'completed',
        completed_at = NOW()
    WHERE id = $3
  `, [successCount, failedCount, batchId]);
  
  return {
    batchId,
    totalProcessed: results.length,
    successCount,
    failedCount,
    results
  };
}

/**
 * Process executive query job
 */
async function processExecutiveQuery(payload: any): Promise<any> {
  const { queryId, query, persona, conversationId } = payload;
  
  console.log(`[Worker ${WORKER_ID}] Processing executive query: ${query}`);
  
  // TODO: Consolidation - service removed
  // const orchestrator = new MastraOrchestrator();
  // const response = await orchestrator.executeQuery(query, conversationId);
  
  // Temporary stub
  const response = { executionTime: 0 };
  
  return {
    queryId,
    response,
    executionTime: response.executionTime || 0
  };
}

/**
 * Main job processing function
 */
async function processJob(job: any): Promise<void> {
  const startTime = Date.now();
  
  try {
    console.log(`[Worker ${WORKER_ID}] Processing job: ${job.job_id} (type: ${job.job_type})`);
    
    let result;
    
    switch (job.job_type) {
      case 'single_insight':
        result = await processSingleInsight(job.payload);
        break;
        
      case 'batch_insights':
        result = await processBatchInsights(job.payload);
        break;
        
      case 'executive_query':
        result = await processExecutiveQuery(job.payload);
        break;
        
      default:
        throw new Error(`Unknown job type: ${job.job_type}`);
    }
    
    const duration = Date.now() - startTime;
    await JobQueueService.complete(job.job_id, result, duration);
    
    console.log(`[Worker ${WORKER_ID}] ✅ Completed job: ${job.job_id} in ${duration}ms`);
    
  } catch (error: any) {
    const duration = Date.now() - startTime;
    console.error(`[Worker ${WORKER_ID}] ❌ Job failed: ${job.job_id}`, error);
    
    const failResult = await JobQueueService.fail(job.job_id, error.message);
    
    if (failResult.status === 'retrying') {
      console.log(`[Worker ${WORKER_ID}] 🔄 Job will retry (attempt ${failResult.attempts}/${failResult.max_attempts})`);
    } else {
      console.log(`[Worker ${WORKER_ID}] 💀 Job permanently failed after ${failResult.attempts} attempts`);
    }
  }
}

/**
 * Main worker loop - continuously polls for jobs
 */
async function workerLoop(): Promise<void> {
  console.log(`\n🚀 Starting Background Job Worker`);
  console.log(`Worker ID: ${WORKER_ID}`);
  console.log(`Poll Interval: ${POLL_INTERVAL}ms`);
  console.log(`Stale Job Check: Every ${STALE_JOB_CHECK_INTERVAL}ms`);
  console.log(`Cleanup: Every ${CLEANUP_INTERVAL}ms (${CLEANUP_INTERVAL / (60 * 60 * 1000)}h)`);
  console.log('=' .repeat(70));
  
  let lastStaleCheck = Date.now();
  let lastCleanup = Date.now();
  
  while (!isShuttingDown) {
    try {
      // Periodically unlock stale jobs
      if (Date.now() - lastStaleCheck >= STALE_JOB_CHECK_INTERVAL) {
        await JobQueueService.unlockStaleJobs();
        lastStaleCheck = Date.now();
      }
      
      // Periodically cleanup old completed jobs (7-day retention)
      if (Date.now() - lastCleanup >= CLEANUP_INTERVAL) {
        const deletedCount = await JobQueueService.cleanup(7);
        if (deletedCount > 0) {
          console.log(`[Worker ${WORKER_ID}] 🧹 Cleaned up ${deletedCount} old jobs`);
        }
        lastCleanup = Date.now();
      }
      
      // Get next job
      const job = await JobQueueService.dequeue(WORKER_ID);
      
      if (job) {
        // Process job
        await processJob(job);
      } else {
        // No jobs available, wait before polling again
        await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
      }
      
    } catch (error) {
      console.error(`[Worker ${WORKER_ID}] ⚠️  Worker loop error:`, error);
      // Continue running despite errors, wait before retrying
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL));
    }
  }
  
  console.log(`[Worker ${WORKER_ID}] 👋 Worker loop stopped`);
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  
  isShuttingDown = true;
  console.log(`\n[Worker ${WORKER_ID}] Received ${signal}, shutting down gracefully...`);
  
  // Give time for current job to complete
  await new Promise(resolve => setTimeout(resolve, 5000));
  
  // Close database connections
  await Database.close();
  
  console.log(`[Worker ${WORKER_ID}] ✅ Shutdown complete`);
  process.exit(0);
}

// Register shutdown handlers
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  console.error('[Worker] Uncaught Exception:', error);
  shutdown('uncaughtException');
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Worker] Unhandled Rejection at:', promise, 'reason:', reason);
  shutdown('unhandledRejection');
});

// Start the worker
console.log('🔧 Initializing Background Job Worker...');
workerLoop().catch((error) => {
  console.error('[Worker] Fatal error in worker loop:', error);
  process.exit(1);
});
