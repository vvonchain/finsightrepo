/**
 * API endpoint for Knowledge Graph ingestion
 * 
 * POST: Trigger ingestion job (analyzes successful runs, extracts patterns)
 * GET: Return ingestion job status and last run timestamp
 */

import { NextResponse } from 'next/server';
import { KnowledgeIngestion } from '@/lib/services/knowledge-ingestion';

export async function POST() {
  try {
    console.log('[API] Starting Knowledge Graph ingestion...');
    
    const status = KnowledgeIngestion.getStatus();
    if (status.isRunning) {
      return NextResponse.json({
        success: false,
        error: 'Ingestion job is already running',
        runId: status.lastRunId
      }, { status: 409 });
    }
    
    const result = await KnowledgeIngestion.runIngestion();
    
    return NextResponse.json({
      success: result.success,
      message: result.success 
        ? 'Knowledge Graph ingestion completed successfully' 
        : 'Ingestion completed with errors',
      runId: result.runId,
      startedAt: result.startedAt.toISOString(),
      completedAt: result.completedAt.toISOString(),
      durationMs: result.completedAt.getTime() - result.startedAt.getTime(),
      stats: {
        runs_analyzed: result.stats.runsAnalyzed,
        clusters_found: result.stats.clustersFound,
        patterns_created: result.stats.patternsCreated,
        patterns_updated: result.stats.patternsUpdated,
        metrics_added: result.stats.metricsAdded,
        join_paths_added: result.stats.joinPathsAdded
      },
      errors: result.errors.length > 0 ? result.errors : undefined
    });
    
  } catch (error: any) {
    console.error('[API] Ingestion error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message 
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const status = KnowledgeIngestion.getStatus();
    
    return NextResponse.json({
      success: true,
      status: {
        is_running: status.isRunning,
        last_run_id: status.lastRunId,
        last_run_at: status.lastRunAt?.toISOString() || null,
        last_run_success: status.lastRunSuccess,
        last_run_stats: status.lastRunStats ? {
          runs_analyzed: status.lastRunStats.runsAnalyzed,
          clusters_found: status.lastRunStats.clustersFound,
          patterns_created: status.lastRunStats.patternsCreated,
          patterns_updated: status.lastRunStats.patternsUpdated,
          metrics_added: status.lastRunStats.metricsAdded,
          join_paths_added: status.lastRunStats.joinPathsAdded
        } : null
      }
    });
    
  } catch (error: any) {
    console.error('[API] Status check error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message 
      },
      { status: 500 }
    );
  }
}
