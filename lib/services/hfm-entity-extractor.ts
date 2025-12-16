import { Database } from '../database'

export interface HFMEntityData {
  hfm_entity: string | null
  hfm_cost_groups: string[]
}

export class HFMEntityExtractor {
  
  static async extractFromFilterCriteria(filterCriteria: any): Promise<HFMEntityData> {
    if (!filterCriteria) {
      return { hfm_entity: null, hfm_cost_groups: [] }
    }

    const costGroups: string[] = []
    let entity: string | null = null

    if (filterCriteria.hfm_cost_groups && Array.isArray(filterCriteria.hfm_cost_groups)) {
      costGroups.push(...filterCriteria.hfm_cost_groups)
    } else if (filterCriteria.hfm_cost_group) {
      costGroups.push(filterCriteria.hfm_cost_group)
    } else if (filterCriteria.category) {
      costGroups.push(filterCriteria.category)
    }

    if (filterCriteria.hfm_entity) {
      entity = filterCriteria.hfm_entity
    } else if (costGroups.length > 0) {
      entity = await this.inferEntityFromCostGroups(costGroups)
    }

    return {
      hfm_entity: entity,
      hfm_cost_groups: [...new Set(costGroups)]
    }
  }

  private static async inferEntityFromCostGroups(costGroups: string[]): Promise<string | null> {
    try {
      const result = await Database.query(`
        SELECT hfm_entity, COUNT(*) as count
        FROM coupaspending
        WHERE hfm_cost_group = ANY($1::text[])
        GROUP BY hfm_entity
        ORDER BY count DESC
        LIMIT 1
      `, [costGroups])

      if (result.rows.length > 0) {
        return result.rows[0].hfm_entity
      }
    } catch (error) {
      console.error('[HFMEntityExtractor] Failed to infer entity:', error)
    }

    return null
  }

  static async populateAllInsights(): Promise<{ updated: number; errors: number }> {
    console.log('[HFMEntityExtractor] Starting bulk population of HFM entity data...')
    
    const insights = await Database.query(`
      SELECT id, evidence_filter_criteria
      FROM ai_insights
      WHERE evidence_filter_criteria IS NOT NULL
      ORDER BY id
    `)

    let updated = 0
    let errors = 0

    for (const insight of insights.rows) {
      try {
        const entityData = await this.extractFromFilterCriteria(insight.evidence_filter_criteria)
        
        await Database.query(`
          UPDATE ai_insights
          SET 
            hfm_entity = $1,
            hfm_cost_groups = $2,
            updated_at = NOW()
          WHERE id = $3
        `, [entityData.hfm_entity, entityData.hfm_cost_groups, insight.id])

        updated++
        console.log(`  ✓ Insight #${insight.id}: entity=${entityData.hfm_entity}, cost_groups=${entityData.hfm_cost_groups.join(', ')}`)
      } catch (error) {
        errors++
        console.error(`  ✗ Insight #${insight.id}: ${error}`)
      }
    }

    console.log(`[HFMEntityExtractor] Complete: ${updated} updated, ${errors} errors`)
    return { updated, errors }
  }

  static formatEntityDisplay(entity: string | null): string {
    if (!entity) return '-'
    return entity
  }

  static formatCostGroupsDisplay(costGroups: string[] | null): string {
    if (!costGroups || costGroups.length === 0) return '-'
    if (costGroups.length === 1) return costGroups[0]
    return `Multiple (${costGroups.length})`
  }

  static getCostGroupsList(costGroups: string[] | null): string {
    if (!costGroups || costGroups.length === 0) return 'None'
    return costGroups.join(', ')
  }
}
