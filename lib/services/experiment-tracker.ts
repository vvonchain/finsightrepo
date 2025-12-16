/**
 * ExperimentTracker - Log and analyze query runs for continuous learning
 * 
 * Tracks:
 * - Query execution history
 * - User feedback (approve/reject)
 * - LLM Judge scores
 * - Pattern success rates
 */

import Database from '@/lib/database';
import { SQLGenerationResult } from './sql-synthesis-orchestrator';
import { ExecutionResult } from './safe-query-executor';
import { streamText } from 'ai';
import { openrouter } from '@openrouter/ai-sdk-provider';

export interface QueryRunRecord {
  id?: number;
  sessionId: string;
  naturalLanguageQuery: string;
  generatedSql: string;
  generationStrategy: string;
  matchedPatternId?: number;
  confidence: number;
  executionSuccess: boolean;
  rowCount: number;
  executionTimeMs: number;
  userFeedback?: 'approved' | 'rejected' | 'pending';
  userFeedbackNotes?: string;
  judgeScore?: number;
  judgeReasoning?: string;
  warnings: string[];
  createdAt?: Date;
}

export interface PatternStats {
  patternId: number;
  patternName: string;
  totalUses: number;
  successRate: number;
  avgConfidence: number;
  avgJudgeScore: number | null;
  approvalRate: number;
  lastUsed: Date;
}

export interface JudgeResult {
  score: number;
  reasoning: string;
  suggestedImprovements: string[];
}

const JUDGE_MODEL = 'openai/gpt-4o-mini';

export class ExperimentTracker {
  
  /**
   * Log a query run to the database
   * Uses existing query_run_history schema with correct column names
   */
  static async logRun(
    sessionId: string,
    query: string,
    generationResult: SQLGenerationResult,
    executionResult: ExecutionResult
  ): Promise<number> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        INSERT INTO query_run_history (
          session_id,
          user_question,
          generated_sql,
          detected_intent,
          matched_pattern_id,
          pattern_match_score,
          execution_success,
          row_count,
          execution_time_ms,
          error_message,
          sql_validation_errors
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id
      `, [
        sessionId,
        query,
        generationResult.sql,
        generationResult.strategy,
        generationResult.basePattern?.id || null,
        generationResult.confidence,
        executionResult.success,
        executionResult.rowCount,
        executionResult.executionTimeMs,
        executionResult.error || null,
        generationResult.warnings || []
      ]);
      
      const runId = result.rows[0].id;
      console.log(`[ExperimentTracker] Logged run ${runId} for session ${sessionId}`);
      
      // Update pattern usage stats if a pattern was used
      if (generationResult.basePattern?.id) {
        await this.updatePatternStats(
          generationResult.basePattern.id,
          executionResult.success
        );
      }
      
      return runId;
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Update pattern usage statistics
   */
  private static async updatePatternStats(
    patternId: number,
    success: boolean
  ): Promise<void> {
    const client = await Database.getClient();
    
    try {
      if (success) {
        await client.query(`
          UPDATE query_patterns SET
            success_count = COALESCE(success_count, 0) + 1,
            last_used_at = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [patternId]);
      } else {
        await client.query(`
          UPDATE query_patterns SET
            failure_count = COALESCE(failure_count, 0) + 1,
            last_used_at = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [patternId]);
      }
    } finally {
      client.release();
    }
  }
  
  /**
   * Record user feedback on a query run
   */
  static async recordFeedback(
    runId: number,
    feedback: 'approved' | 'rejected',
    notes?: string
  ): Promise<void> {
    const client = await Database.getClient();
    
    try {
      const isApproved = feedback === 'approved';
      await client.query(`
        UPDATE query_run_history SET
          user_approved = $1,
          user_feedback = $2
        WHERE id = $3
      `, [isApproved, notes || null, runId]);
      
      // If approved and has a pattern, boost pattern score
      const runResult = await client.query(`
        SELECT matched_pattern_id, generated_sql, user_question
        FROM query_run_history
        WHERE id = $1
      `, [runId]);
      
      if (runResult.rows.length > 0 && feedback === 'approved') {
        const run = runResult.rows[0];
        
        if (run.matched_pattern_id) {
          // Boost the pattern's success count
          await client.query(`
            UPDATE query_patterns SET
              success_count = COALESCE(success_count, 0) + 1,
              updated_at = NOW()
            WHERE id = $1
          `, [run.matched_pattern_id]);
        }
        
        // Consider creating a new pattern from this successful query
        // (This would be handled by KnowledgeIngestion service)
      }
      
      console.log(`[ExperimentTracker] Recorded ${feedback} feedback for run ${runId}`);
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Run LLM Judge evaluation on a query run
   */
  static async evaluateWithJudge(
    runId: number,
    query: string,
    sql: string,
    data: Record<string, any>[]
  ): Promise<JudgeResult> {
    const client = await Database.getClient();
    
    try {
      // Build judge prompt
      const judgePrompt = `You are an expert SQL and data quality evaluator for a manufacturing procurement analytics system.

Evaluate the following SQL query and its results:

## Natural Language Question
"${query}"

## Generated SQL
\`\`\`sql
${sql}
\`\`\`

## Sample Results (first 5 rows)
\`\`\`json
${JSON.stringify(data.slice(0, 5), null, 2)}
\`\`\`

## Evaluation Criteria
1. **Correctness (0-40)**: Does the SQL correctly answer the question?
2. **Efficiency (0-20)**: Is the query well-optimized?
3. **Data Quality (0-20)**: Are the results meaningful and complete?
4. **Business Value (0-20)**: Do the results provide actionable insights?

## Response Format
Provide a JSON response with:
- score: Total score out of 100
- reasoning: Brief explanation of the score
- improvements: Array of suggested improvements (if any)

Example:
\`\`\`json
{
  "score": 85,
  "reasoning": "Query correctly answers the question with proper aggregation. Minor inefficiency in using * instead of specific columns.",
  "improvements": ["Specify only needed columns instead of SELECT *", "Add index hint for large tables"]
}
\`\`\``;
      
      const result = await streamText({
        model: openrouter(JUDGE_MODEL),
        prompt: judgePrompt,
        temperature: 0,
        maxOutputTokens: 500,
      });
      
      let response = '';
      for await (const chunk of result.textStream) {
        response += chunk;
      }
      
      // Parse the JSON response
      const jsonMatch = response.match(/```json\n?([\s\S]*?)\n?```/);
      let judgeResult: JudgeResult;
      
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          judgeResult = {
            score: parsed.score || 50,
            reasoning: parsed.reasoning || 'No reasoning provided',
            suggestedImprovements: parsed.improvements || []
          };
        } catch {
          judgeResult = {
            score: 50,
            reasoning: response,
            suggestedImprovements: []
          };
        }
      } else {
        judgeResult = {
          score: 50,
          reasoning: response,
          suggestedImprovements: []
        };
      }
      
      // Store the judge result
      await client.query(`
        UPDATE query_run_history SET
          judge_overall_score = $1,
          judge_reasoning = $2
        WHERE id = $3
      `, [judgeResult.score, judgeResult.reasoning, runId]);
      
      console.log(`[ExperimentTracker] Judge score for run ${runId}: ${judgeResult.score}`);
      
      return judgeResult;
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Get pattern usage statistics
   */
  static async getPatternStats(limit: number = 20): Promise<PatternStats[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          qp.id as pattern_id,
          qp.pattern_name,
          COALESCE(qp.success_count, 0) + COALESCE(qp.failure_count, 0) as total_uses,
          CASE 
            WHEN COALESCE(qp.success_count, 0) + COALESCE(qp.failure_count, 0) = 0 THEN 0
            ELSE ROUND(qp.success_count::numeric / (qp.success_count + COALESCE(qp.failure_count, 0))::numeric * 100, 2)
          END as success_rate,
          qp.avg_judge_score,
          qp.last_used_at,
          (
            SELECT ROUND(COUNT(*) FILTER (WHERE qrh.user_approved = true)::numeric / 
                   NULLIF(COUNT(*) FILTER (WHERE qrh.user_approved IS NOT NULL), 0)::numeric * 100, 2)
            FROM query_run_history qrh
            WHERE qrh.matched_pattern_id = qp.id
          ) as approval_rate,
          (
            SELECT ROUND(AVG(qrh.pattern_match_score) * 100, 2)
            FROM query_run_history qrh
            WHERE qrh.matched_pattern_id = qp.id
          ) as avg_confidence
        FROM query_patterns qp
        WHERE qp.status = 'active' OR qp.status IS NULL
        ORDER BY total_uses DESC
        LIMIT $1
      `, [limit]);
      
      return result.rows.map((row: any) => ({
        patternId: row.pattern_id,
        patternName: row.pattern_name,
        totalUses: parseInt(row.total_uses) || 0,
        successRate: parseFloat(row.success_rate) || 0,
        avgConfidence: parseFloat(row.avg_confidence) || 0,
        avgJudgeScore: row.avg_judge_score ? parseFloat(row.avg_judge_score) : null,
        approvalRate: parseFloat(row.approval_rate) || 0,
        lastUsed: row.last_used_at
      }));
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Get recent query runs for a session
   */
  static async getSessionRuns(sessionId: string, limit: number = 10): Promise<QueryRunRecord[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id, session_id, user_question, generated_sql,
          detected_intent, matched_pattern_id, pattern_match_score,
          execution_success, row_count, execution_time_ms,
          user_approved, user_feedback, judge_overall_score, judge_reasoning,
          sql_validation_errors, created_at
        FROM query_run_history
        WHERE session_id = $1
        ORDER BY created_at DESC
        LIMIT $2
      `, [sessionId, limit]);
      
      return result.rows.map((row: any) => ({
        id: row.id,
        sessionId: row.session_id,
        naturalLanguageQuery: row.user_question,
        generatedSql: row.generated_sql,
        generationStrategy: row.detected_intent,
        matchedPatternId: row.matched_pattern_id,
        confidence: parseFloat(row.pattern_match_score) || 0,
        executionSuccess: row.execution_success,
        rowCount: row.row_count,
        executionTimeMs: row.execution_time_ms,
        userFeedback: row.user_approved === true ? 'approved' : row.user_approved === false ? 'rejected' : 'pending',
        userFeedbackNotes: row.user_feedback,
        judgeScore: row.judge_overall_score ? parseFloat(row.judge_overall_score) : undefined,
        judgeReasoning: row.judge_reasoning,
        warnings: row.sql_validation_errors || [],
        createdAt: row.created_at
      }));
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Get queries pending review
   */
  static async getPendingReviews(limit: number = 50): Promise<QueryRunRecord[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id, session_id, user_question, generated_sql,
          detected_intent, matched_pattern_id, pattern_match_score,
          execution_success, row_count, execution_time_ms,
          user_approved, judge_overall_score, judge_reasoning,
          sql_validation_errors, created_at
        FROM query_run_history
        WHERE user_approved IS NULL
        ORDER BY created_at DESC
        LIMIT $1
      `, [limit]);
      
      return result.rows.map((row: any) => ({
        id: row.id,
        sessionId: row.session_id,
        naturalLanguageQuery: row.user_question,
        generatedSql: row.generated_sql,
        generationStrategy: row.detected_intent,
        matchedPatternId: row.matched_pattern_id,
        confidence: parseFloat(row.pattern_match_score) || 0,
        executionSuccess: row.execution_success,
        rowCount: row.row_count,
        executionTimeMs: row.execution_time_ms,
        userFeedback: 'pending',
        judgeScore: row.judge_overall_score ? parseFloat(row.judge_overall_score) : undefined,
        judgeReasoning: row.judge_reasoning,
        warnings: row.sql_validation_errors || [],
        createdAt: row.created_at
      }));
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Get aggregate statistics
   */
  static async getAggregateStats(): Promise<{
    totalRuns: number;
    successRate: number;
    avgConfidence: number;
    avgJudgeScore: number;
    approvalRate: number;
    templateHitRate: number;
  }> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          COUNT(*) as total_runs,
          ROUND(COUNT(*) FILTER (WHERE execution_success)::numeric / NULLIF(COUNT(*), 0)::numeric * 100, 2) as success_rate,
          ROUND(AVG(pattern_match_score) * 100, 2) as avg_confidence,
          ROUND(AVG(judge_overall_score), 2) as avg_judge_score,
          ROUND(COUNT(*) FILTER (WHERE user_approved = true)::numeric / 
                NULLIF(COUNT(*) FILTER (WHERE user_approved IS NOT NULL), 0)::numeric * 100, 2) as approval_rate,
          ROUND(COUNT(*) FILTER (WHERE detected_intent = 'template_adaptation')::numeric / 
                NULLIF(COUNT(*), 0)::numeric * 100, 2) as template_hit_rate
        FROM query_run_history
        WHERE created_at > NOW() - INTERVAL '30 days'
      `);
      
      const row = result.rows[0];
      
      return {
        totalRuns: parseInt(row.total_runs) || 0,
        successRate: parseFloat(row.success_rate) || 0,
        avgConfidence: parseFloat(row.avg_confidence) || 0,
        avgJudgeScore: parseFloat(row.avg_judge_score) || 0,
        approvalRate: parseFloat(row.approval_rate) || 0,
        templateHitRate: parseFloat(row.template_hit_rate) || 0
      };
      
    } finally {
      client.release();
    }
  }
}
