/**
 * API endpoint for SQL synthesis using the Knowledge Graph
 */

import { NextRequest, NextResponse } from 'next/server';
import { SQLSynthesisOrchestrator } from '@/lib/services/sql-synthesis-orchestrator';
import { SafeQueryExecutor } from '@/lib/services/safe-query-executor';
import { ExperimentTracker } from '@/lib/services/experiment-tracker';
import { ContextToolkit } from '@/lib/services/context-toolkit';
import { nanoid } from 'nanoid';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { query, sessionId = nanoid(), executeQuery = true, runJudge = false } = body;
    
    if (!query || typeof query !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Query is required' },
        { status: 400 }
      );
    }
    
    console.log(`[API] Synthesizing SQL for: "${query.substring(0, 50)}..."`);
    
    // Step 1: Synthesize SQL
    const generationResult = await SQLSynthesisOrchestrator.synthesize(query);
    
    if (!generationResult.sql) {
      return NextResponse.json({
        success: false,
        error: 'Failed to generate SQL',
        warnings: generationResult.warnings,
        explanation: generationResult.explanation
      });
    }
    
    // Step 2: Execute if requested
    let executionResult = null;
    let runId = null;
    
    if (executeQuery) {
      executionResult = await SafeQueryExecutor.execute(generationResult);
      
      // Log the run
      runId = await ExperimentTracker.logRun(
        sessionId,
        query,
        generationResult,
        executionResult
      );
      
      // Run judge evaluation if requested and execution was successful
      let judgeResult = null;
      if (runJudge && executionResult.success && executionResult.data.length > 0) {
        judgeResult = await ExperimentTracker.evaluateWithJudge(
          runId,
          query,
          generationResult.sql,
          executionResult.data
        );
      }
      
      return NextResponse.json({
        success: true,
        sessionId,
        runId,
        generation: {
          sql: generationResult.sql,
          strategy: generationResult.strategy,
          confidence: generationResult.confidence,
          explanation: generationResult.explanation,
          basePattern: generationResult.basePattern ? {
            id: generationResult.basePattern.id,
            name: generationResult.basePattern.patternName,
            similarity: generationResult.basePattern.similarity
          } : null,
          parameters: generationResult.parameters,
          warnings: generationResult.warnings
        },
        execution: {
          success: executionResult.success,
          data: executionResult.data,
          rowCount: executionResult.rowCount,
          executionTimeMs: executionResult.executionTimeMs,
          truncated: executionResult.truncated,
          error: executionResult.error,
          warnings: executionResult.warnings
        },
        judge: judgeResult
      });
    }
    
    // Return just the generation result
    return NextResponse.json({
      success: true,
      sessionId,
      generation: {
        sql: generationResult.sql,
        strategy: generationResult.strategy,
        confidence: generationResult.confidence,
        explanation: generationResult.explanation,
        basePattern: generationResult.basePattern ? {
          id: generationResult.basePattern.id,
          name: generationResult.basePattern.patternName,
          similarity: generationResult.basePattern.similarity
        } : null,
        parameters: generationResult.parameters,
        warnings: generationResult.warnings
      }
    });
    
  } catch (error: any) {
    console.error('[API] Synthesis error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'SQL Synthesis API',
    endpoints: {
      'POST /': 'Synthesize SQL from natural language',
      'POST /feedback': 'Submit feedback on a query run'
    },
    parameters: {
      query: 'Natural language query (required)',
      sessionId: 'Session ID for tracking (optional)',
      executeQuery: 'Whether to execute the generated SQL (default: true)',
      runJudge: 'Whether to run LLM judge evaluation (default: false)'
    }
  });
}
