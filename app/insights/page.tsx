import { InsightsPageClient } from './InsightsPageClient'
import { Database } from '@/lib/database'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// Convert numeric confidence (0-1) to ConfidenceLevel enum
function normalizeConfidence(confidence: any): 'low' | 'medium' | 'high' {
  if (confidence === 'high' || confidence === 'medium' || confidence === 'low') {
    return confidence
  }
  
  const numConfidence = typeof confidence === 'string' ? parseFloat(confidence) : confidence
  if (numConfidence >= 0.75) return 'high'
  if (numConfidence >= 0.5) return 'medium'
  return 'low'
}

// Transform database row to match frontend Insight type
function transformInsight(row: any) {
  return {
    ...row,
    confidence: normalizeConfidence(row.confidence),
    priority: row.priority || 'medium',
    hfm_entity: row.hfm_entity || 'Not Specified',
    assigned_to: row.assigned_to || null,
    review_status: row.review_status || 'draft',
    governance_status: row.governance_status || 'draft',
    source_data: typeof row.source_data === 'string' ? JSON.parse(row.source_data) : row.source_data,
    evidence_data_json: typeof row.evidence_data_json === 'string' ? JSON.parse(row.evidence_data_json) : row.evidence_data_json
  }
}

async function getInsights() {
  try {
    const query = 'SELECT * FROM ai_insights ORDER BY id DESC'
    const result = await Database.query(query)
    return result.rows.map(transformInsight)
  } catch (error) {
    console.error('Error fetching insights:', error)
    return []
  }
}

export default async function InsightsPage() {
  const insights = await getInsights()
  return <InsightsPageClient insights={insights} />
}
