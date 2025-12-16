import Database from '@/lib/database';
import { InsightRecalculator } from './insight-recalculator';
// TODO: Consolidation - ExecutiveSummaryRegenerator service removed

export interface RevisionResult {
  total: number;
  revised: number;
  failed: number;
  results: {
    insightId: number;
    title: string;
    success: boolean;
    changes?: string[];
    error?: string;
  }[];
}

export class InsightRevisionService {
  /**
   * Revise all insights that need correction (have validation issues)
   */
  static async reviseAllNeedingCorrection(): Promise<RevisionResult> {
    const client = await Database.getClient();
    
    try {
      // Find insights with quality issues or low confidence scores
      const result = await client.query(
        `SELECT id, title, quality_score, quality_issues 
         FROM ai_insights 
         WHERE quality_score < 75 OR quality_issues IS NOT NULL
         ORDER BY id`
      );

      const insightIds = result.rows.map(row => row.id);
      
      if (insightIds.length === 0) {
        return {
          total: 0,
          revised: 0,
          failed: 0,
          results: []
        };
      }

      return await this.batchReviseInsights(insightIds);
      
    } finally {
      client.release();
    }
  }

  /**
   * Batch revise specific insights by ID
   */
  static async batchReviseInsights(insightIds: number[]): Promise<RevisionResult> {
    const results: RevisionResult = {
      total: insightIds.length,
      revised: 0,
      failed: 0,
      results: []
    };

    for (const insightId of insightIds) {
      try {
        console.log(`Revising insight #${insightId}...`);
        
        // Recalculate baseline and savings
        const recalcResult = await InsightRecalculator.recalculateInsightBaseline(insightId);
        
        // TODO: Consolidation - service removed
        // const summaryResult = await ExecutiveSummaryRegenerator.regenerateExecutiveSummary(insightId);
        
        results.revised++;
        results.results.push({
          insightId,
          title: recalcResult.title,
          success: true,
          changes: [
            ...recalcResult.changes,
            'Executive summary regeneration skipped (service removed)'
          ]
        });
        
      } catch (error) {
        console.error(`Failed to revise insight #${insightId}:`, error);
        results.failed++;
        results.results.push({
          insightId,
          title: `Insight #${insightId}`,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return results;
  }

  /**
   * Revise a single insight
   */
  static async reviseSingleInsight(insightId: number): Promise<{
    success: boolean;
    changes: string[];
    error?: string;
  }> {
    try {
      const recalcResult = await InsightRecalculator.recalculateInsightBaseline(insightId);
      // TODO: Consolidation - service removed
      // const summaryResult = await ExecutiveSummaryRegenerator.regenerateExecutiveSummary(insightId);
      
      return {
        success: true,
        changes: [
          ...recalcResult.changes,
          'Executive summary regeneration skipped (service removed)'
        ]
      };
    } catch (error) {
      return {
        success: false,
        changes: [],
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}
