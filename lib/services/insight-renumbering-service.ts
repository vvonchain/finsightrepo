import Database from '@/lib/database';

export interface RenumberingResult {
  success: boolean;
  totalInsights: number;
  renumbered: number;
  mapping: Array<{ oldId: number; newId: number }>;
  errors?: string[];
}

export interface IdMapping {
  oldId: number;
  newId: number;
  title: string;
  category: string;
}

export interface Top10Insight {
  id: number;
  title: string;
  category: string;
  savings_amount: number | null;
  quality_score: number | null;
}

export class InsightRenumberingService {
  /**
   * Execute renumbering of insights to sequential IDs starting from 1
   * This is useful for cleaning up gaps in IDs after deletions
   */
  static async executeRenumbering(): Promise<RenumberingResult> {
    const client = await Database.getClient();
    
    try {
      await client.query('BEGIN');

      // Get all insights ordered by current ID
      const result = await client.query(
        `SELECT id, title, category 
         FROM ai_insights 
         ORDER BY id`
      );

      const insights = result.rows;
      const mapping: Array<{ oldId: number; newId: number }> = [];
      const errors: string[] = [];

      // Create temporary table for renumbering
      await client.query(`
        CREATE TEMP TABLE insight_id_mapping (
          old_id INTEGER PRIMARY KEY,
          new_id INTEGER NOT NULL
        )
      `);

      // Generate mapping
      for (let i = 0; i < insights.length; i++) {
        const oldId = insights[i].id;
        const newId = i + 1;
        
        if (oldId !== newId) {
          mapping.push({ oldId, newId });
          await client.query(
            'INSERT INTO insight_id_mapping (old_id, new_id) VALUES ($1, $2)',
            [oldId, newId]
          );
        }
      }

      if (mapping.length > 0) {
        // Update evidence table references first
        await client.query(`
          UPDATE insight_evidence e
          SET insight_id = m.new_id
          FROM insight_id_mapping m
          WHERE e.insight_id = m.old_id
        `);

        // Update insights table with a workaround for ID conflicts
        // Move all to negative IDs first, then to new IDs
        await client.query(`
          UPDATE ai_insights i
          SET id = -(m.new_id)
          FROM insight_id_mapping m
          WHERE i.id = m.old_id
        `);

        await client.query(`
          UPDATE ai_insights
          SET id = -id
          WHERE id < 0
        `);

        // Reset sequence
        const maxId = insights.length;
        await client.query(
          `SELECT setval('ai_insights_id_seq', $1, true)`,
          [maxId]
        );
      }

      await client.query('COMMIT');

      return {
        success: true,
        totalInsights: insights.length,
        renumbered: mapping.length,
        mapping
      };

    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Renumbering failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Generate ID mapping without executing renumbering
   * Useful for preview before executing
   */
  static async generateIdMapping(): Promise<IdMapping[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, title, category 
         FROM ai_insights 
         ORDER BY id`
      );

      const mapping: IdMapping[] = [];
      
      for (let i = 0; i < result.rows.length; i++) {
        const oldId = result.rows[i].id;
        const newId = i + 1;
        
        if (oldId !== newId) {
          mapping.push({
            oldId,
            newId,
            title: result.rows[i].title,
            category: result.rows[i].category
          });
        }
      }

      return mapping;
      
    } finally {
      client.release();
    }
  }

  /**
   * Get top 10 insights by quality score and savings
   */
  static async getTop10(): Promise<Top10Insight[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT id, title, category, savings_amount, quality_score
         FROM ai_insights 
         ORDER BY 
           COALESCE(quality_score, 0) DESC, 
           COALESCE(savings_amount, 0) DESC
         LIMIT 10`
      );

      return result.rows as Top10Insight[];
      
    } finally {
      client.release();
    }
  }
}
