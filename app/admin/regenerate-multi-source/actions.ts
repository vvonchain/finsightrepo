'use server'

import { Database } from '@/lib/database'
import { EvidenceGenerator } from '@/lib/services/evidence-generator'

export interface RegenerationResult {
  insightId: number
  title: string
  success: boolean
  filesGenerated: number
  evidenceTypes: string[]
  error?: string
}

export async function regenerateMultiSourceEvidence(
  insightIds: number[]
): Promise<RegenerationResult[]> {
  const generator = new EvidenceGenerator()
  const results: RegenerationResult[] = []

  for (const insightId of insightIds) {
    try {
      console.log(`[RegenerateMultiSource] Processing Insight #${insightId}...`)
      
      // Get insight title
      const insightResult = await Database.query(
        'SELECT title, evidence_filter_criteria FROM ai_insights WHERE id = $1',
        [insightId]
      )
      
      if (insightResult.rows.length === 0) {
        results.push({
          insightId,
          title: `Insight ${insightId}`,
          success: false,
          filesGenerated: 0,
          evidenceTypes: [],
          error: 'Insight not found'
        })
        continue
      }
      
      const insight = insightResult.rows[0]
      console.log(`   Title: ${insight.title}`)
      console.log(`   Filters:`, insight.evidence_filter_criteria)
      
      // Delete old evidence files
      await Database.query(
        'DELETE FROM insight_evidence_files WHERE insight_id = $1',
        [insightId]
      )
      console.log(`   ✓ Deleted old evidence files`)
      
      // Generate new evidence files using updated EvidenceGenerator
      const evidenceResult = await generator.generateEvidenceForInsight(insightId)
      
      // Extract unique evidence types from generated files
      const evidenceTypes = Array.from(
        new Set(evidenceResult.files.map(f => f.evidence_type))
      ).filter(type => ['baanspending', 'coupaspending', 'procurement_to_pay'].includes(type))
      
      console.log(`   ✓ Generated ${evidenceResult.files.length} files from ${evidenceTypes.length} sources:`, evidenceTypes)
      
      results.push({
        insightId,
        title: insight.title,
        success: true,
        filesGenerated: evidenceResult.files.length,
        evidenceTypes,
        error: undefined
      })
      
    } catch (error: any) {
      console.error(`[RegenerateMultiSource] Error processing insight #${insightId}:`, error)
      results.push({
        insightId,
        title: `Insight ${insightId}`,
        success: false,
        filesGenerated: 0,
        evidenceTypes: [],
        error: error.message
      })
    }
  }

  return results
}
