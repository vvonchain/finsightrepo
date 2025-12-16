export type ConfidenceLevel = 'low' | 'medium' | 'high'
export type InsightCategory = 'Suppliers' | 'Spending' | 'Efficiency' | 'Risk' | string
export type MetricType = 'Aggregation' | 'Temporal' | 'Efficiency' | 'Risk'

export type GovernanceStatus = 'draft' | 'under_review' | 'approved' | 'archived' | 'flagged'
export type ActionStatus = 'pending' | 'in_progress' | 'completed' | 'overdue'
export type ActionPriority = 'high' | 'medium' | 'low'
export type FeedbackType = 'approval' | 'concern' | 'question'
export type ChangeType = 'status' | 'data' | 'action' | 'feedback'

export interface Evidence {
  sql: string
  dataPoints: Array<Record<string, any>>
  chartData?: {
    type: 'bar' | 'line' | 'pie' | 'table'
    data: any[]
    labels?: string[]
    metadata?: Record<string, any>
  }
  // Multi-source evidence metadata
  multiSource?: MultiSourceEvidenceMetadata
}

export interface MultiSourceEvidenceMetadata {
  sourceCoverage: number // 0-100% - how many of 6 tables have data
  totalRowCount: number
  meetsMinimumThreshold: boolean // All transaction tables have ≥10K rows
  tableBreakdown: {
    baanspending: TableMetadata
    coupaspending: TableMetadata
    procurement_to_pay: TableMetadata
    supplier_performance_metrics: TableMetadata
    cost_center_efficiency_metrics: TableMetadata
    temporal_spend_trends: TableMetadata
  }
  qualityScore: number // 0-100
  validationStatus: 'valid' | 'invalid' | 'warning'
  conflicts?: string[] // List of data conflicts found
  timestamp: string
}

export interface TableMetadata {
  rowCount: number
  meetsMinimum: boolean
  aggregationType: 'transaction' | 'aggregated'
  sampleData?: any[]
}

export interface ActionItem {
  id: string
  description: string
  owner: string
  dueDate: string
  status: ActionStatus
  priority: ActionPriority
  estimatedImpact?: string
  completedAt?: string
  progressPercent: number
}

export interface FeedbackItem {
  user: string
  role: string
  comment: string
  rating: number
  timestamp: string
  type: FeedbackType
}

export interface ChangeLogItem {
  timestamp: string
  changeType: ChangeType
  description: string
  changedBy: string
  oldValue?: any
  newValue?: any
}

export interface GovernanceData {
  governanceStatus: GovernanceStatus
  assignedTo?: string
  reviewedBy?: string
  reviewedAt?: string
  priority?: ActionPriority
  actions?: ActionItem[]
  feedback?: FeedbackItem[]
  changeLog?: ChangeLogItem[]
}

export type InsightPriority = 'high' | 'medium' | 'low'

export interface Insight {
  id: string
  category: InsightCategory
  title: string
  summary?: string
  description?: string
  keyFindings?: string[]
  recommendations?: string[]
  confidence: ConfidenceLevel
  priority?: InsightPriority
  impact?: string
  evidence?: Evidence
  // Database fields from ai_insights table
  evidence_sql?: string
  evidence_summary?: string
  source_data?: any
  savings_amount?: number | string
  savings_lower_bound?: number
  savings_upper_bound?: number
  savings_percentage?: number | string
  savings_rate_min?: number
  savings_rate_max?: number
  annualized_baseline?: number | string
  methodology_range?: string
  calculation_methodology?: any
  governance?: GovernanceData
  governance_status?: GovernanceStatus
  review_status?: GovernanceStatus
  hfm_entity?: string
  hfm_cost_groups?: string[] | string | null
  hfm_entities?: string[] | EntityBreakdown[]
  is_cross_functional?: boolean
  time_period_years?: number[]
  use_average_baseline?: boolean
  baseline_time_period?: string
  filter_metadata?: {
    suppliers?: string[]
    commodities?: string[]
    accounts?: string[]
    cost_centers?: string[]
    description_patterns?: any
  }
  baseline_source?: string
  filtered_transaction_count?: number
  baseline_calculation_date?: string
  assigned_to?: string
  assigned_status?: string
  artifact_id?: string
  quality_score?: number
  quality_issues?: any
  quality_validated_at?: string
  display_order?: number
  created_at?: string
  generation_method?: string
  batch_id?: string
  deep_dive_json?: any
  deep_dive_generated_at?: string
  validation_pivots_json?: any
  evidence_truncated?: boolean
  total_records_available?: number
  evidence_record_limit?: number
}

export interface EntityBreakdown {
  entity: string
  cost_group: string
  records: number
  spend: number
  percentage: number
}

export interface EnhancedInsight extends Insight {
  hfmEntity: string
  hfmCostGroup: string[]
  costCenter: string
  commodity: string
  supplier: string
  commodities?: string[]
  suppliers?: string[]
  temporalPeriod: string
  metricType: string
  entity_breakdown?: EntityBreakdown[]
  is_multi_entity?: boolean
}
