import { Sidebar } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/ui/data-table'
import { 
  ArrowLeft, 
  Download,
  Target,
  Lightbulb,
  TrendingUp,
  Search,
  Database as DatabaseIcon,
  FileText,
  CheckCircle2,
  ArrowRight,
  User,
  Building2,
  Shield,
  AlertCircle
} from 'lucide-react'
import Link from 'next/link'
import { Insight, EnhancedInsight } from '@/lib/types/insights'
import { CategoryBadge } from '@/components/insights/CategoryBadge'
import { ConfidenceBadge } from '@/components/insights/ConfidenceBadge'
import { GovernanceStatusBadge } from '@/components/insights/GovernanceStatusBadge'
import { ColumnDef } from '@tanstack/react-table'
import { ContentQualityService } from '@/lib/services/content-quality-service'
import { InsightPageClient } from './page-client'
import { requireUser } from '@/lib/auth'
import { Database } from '@/lib/database'
import { BaselineCalculator } from '@/lib/services/baseline-calculator'

export const dynamic = 'force-dynamic';

function extractMetadata(insight: Insight): EnhancedInsight {
  const dataPoints = insight.evidence?.dataPoints || (insight.source_data ? [insight.source_data] : []) || []
  const sql = insight.evidence?.sql || insight.evidence_sql || ''
  
  let hfmEntity = ''
  let hfmCostGroup = ''
  let costCenter = ''
  let commodity = ''
  let supplier = ''
  let temporalPeriod = ''
  let metricType: 'Aggregation' | 'Temporal' | 'Efficiency' | 'Risk' = 'Aggregation'

  if (dataPoints.length > 0) {
    const firstPoint = dataPoints[0]
    hfmEntity = firstPoint.hfm_entity || firstPoint.HFM_ENTITY || ''
    hfmCostGroup = firstPoint.hfm_cost_group || firstPoint.HFM_COST_GROUP || ''
    costCenter = firstPoint.cost_center || firstPoint.COST_CENTER || ''
    commodity = firstPoint.commodity || firstPoint.COMMODITY || ''
    supplier = firstPoint.supplier || firstPoint.SUPPLIER || firstPoint.top_supplier || ''
    temporalPeriod = firstPoint.fiscal_year_month || firstPoint.FISCAL_YEAR_MONTH || firstPoint.period || ''
  }

  if (sql.includes('supplier_performance_metrics')) {
    metricType = 'Aggregation'
  } else if (sql.includes('temporal_spend_trends')) {
    metricType = 'Temporal'
  } else if (sql.includes('cost_center_efficiency_metrics')) {
    metricType = 'Efficiency'
  } else if (insight.category === 'Risk' || insight.category === 'risk_indicators') {
    metricType = 'Risk'
  }

  return {
    ...insight,
    hfmEntity,
    hfmCostGroup,
    costCenter,
    commodity,
    supplier,
    temporalPeriod,
    metricType,
  }
}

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

async function getInsight(id: string): Promise<Insight | null> {
  await requireUser()
  
  try {
    const result = await Database.query(
      'SELECT * FROM ai_insights WHERE id = $1',
      [parseInt(id)]
    )
    
    if (result.rows.length === 0) {
      return null
    }
    
    const insight = result.rows[0]
    
    // Generate baseline traceability report using BaselineCalculator
    let baselineTraceability = null
    try {
      // Extract insight context for validation matching
      const insightContext = {
        commodity: insight.commodity || null,
        supplier: insight.supplier || null,
        entity: insight.hfm_entity || null,
        costGroup: insight.hfm_cost_group || null,
        account: insight.fim_account || null
      }
      
      // Generate traceability report
      baselineTraceability = await BaselineCalculator.generateTraceabilityReport(
        insight.evidence_data_json,
        insightContext
      )
    } catch (error) {
      console.error('Error generating baseline traceability:', error)
      // Continue without traceability report if it fails
    }
    
    return {
      ...transformInsight(insight),
      baseline_traceability: baselineTraceability
    }
  } catch (error) {
    console.error('Error fetching insight:', error)
    return null
  }
}

export default async function InsightDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const insight = await getInsight(id)
  
  if (!insight) {
    return (
      <Sidebar>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold mb-2">Insight Not Found</h1>
            <p className="text-slate-600 mb-4">The insight you're looking for doesn't exist.</p>
            <Link href="/insights">
              <Button>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Insights
              </Button>
            </Link>
          </div>
        </div>
      </Sidebar>
    )
  }

  const enrichedInsight = extractMetadata(insight)
  
  return <InsightPageClient insight={enrichedInsight} />
}
