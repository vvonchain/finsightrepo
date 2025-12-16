import Database from '@/lib/database';

export interface DeletionResult {
  total: number;
  deleted: number;
  failed: number;
  results: {
    insightId: number;
    success: boolean;
    error?: string;
  }[];
}

export interface DeletionCandidate {
  id: number;
  title: string;
  category: string;
  quality_score: number | null;
  confidence_score: number | null;
  savings_amount: number | null;
  created_at: string;
  reason: string;
}

export class InsightDeletionService {
  /**
   * Batch delete insights by IDs
   */
  static async batchDelete(insightIds: number[]): Promise<DeletionResult> {
    const client = await Database.getClient();
    
    const results: DeletionResult = {
      total: insightIds.length,
      deleted: 0,
      failed: 0,
      results: []
    };

    try {
      await client.query('BEGIN');

      for (const insightId of insightIds) {
        try {
          // Delete associated evidence files first
          await client.query(
            'DELETE FROM insight_evidence WHERE insight_id = $1',
            [insightId]
          );

          // Delete the insight
          const result = await client.query(
            'DELETE FROM ai_insights WHERE id = $1',
            [insightId]
          );

          if (result.rowCount && result.rowCount > 0) {
            results.deleted++;
            results.results.push({
              insightId,
              success: true
            });
            console.log(`✅ Deleted insight #${insightId}`);
          } else {
            results.failed++;
            results.results.push({
              insightId,
              success: false,
              error: 'Insight not found'
            });
          }
        } catch (error) {
          console.error(`Failed to delete insight #${insightId}:`, error);
          results.failed++;
          results.results.push({
            insightId,
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return results;
  }

  /**
   * Get insights that are candidates for deletion
   * (low quality, low confidence, or duplicates)
   */
  static async getDeletionCandidates(): Promise<DeletionCandidate[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT 
          id, 
          title, 
          category,
          quality_score,
          confidence_score,
          savings_amount,
          created_at,
          CASE
            WHEN quality_score < 50 THEN 'Low quality score (< 50)'
            WHEN confidence_score < 50 THEN 'Low confidence score (< 50)'
            WHEN savings_amount IS NULL OR savings_amount = 0 THEN 'No savings amount'
            ELSE 'Other issues'
          END as reason
         FROM ai_insights 
         WHERE 
           quality_score < 50 OR 
           confidence_score < 50 OR 
           savings_amount IS NULL OR 
           savings_amount = 0
         ORDER BY quality_score ASC NULLS FIRST, confidence_score ASC NULLS FIRST`
      );

      return result.rows as DeletionCandidate[];
      
    } finally {
      client.release();
    }
  }

  /**
   * Delete a single insight
   */
  static async deleteSingleInsight(insightId: number): Promise<{
    success: boolean;
    error?: string;
  }> {
    const result = await this.batchDelete([insightId]);
    
    if (result.deleted === 1) {
      return { success: true };
    } else {
      return {
        success: false,
        error: result.results[0]?.error || 'Failed to delete insight'
      };
    }
  }
}
