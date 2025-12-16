/**
 * Unified Data Catalog Registry
 * Maps all 48+ tables with metadata for intelligent query routing
 * Created: 2025-10-26
 */

export type PerformanceTier = 'pre_computed' | 'indexed' | 'raw'
export type TableCategory = 'transaction' | 'summary' | 'temporal' | 'semantic' | 'insights' | 'conversation' | 'graph'

export interface TableMetadata {
  tableName: string
  displayName: string
  category: TableCategory
  performanceTier: PerformanceTier
  description: string
  primaryKey: string
  estimatedRows: number
  useCases: string[]
  keyColumns: string[]
  indexes: string[]
  refreshFrequency?: 'realtime' | 'daily' | 'weekly' | 'static'
  dependencies?: string[]
}

/**
 * Complete catalog of all tables in FinSight repository
 * Organized by category and performance tier for optimal query routing
 */
export const UNIFIED_TABLE_CATALOG: TableMetadata[] = [
  
  // ==================== CORE TRANSACTION TABLES ====================
  {
    tableName: 'baanspending',
    displayName: 'Baan Procurement Transactions',
    category: 'transaction',
    performanceTier: 'raw',
    description: 'Procurement and invoice data from Baan ERP system',
    primaryKey: 'id',
    estimatedRows: 50000,
    useCases: ['invoice details', 'supplier transactions', 'commodity analysis', 'procurement history'],
    keyColumns: ['supplier', 'commodity', 'reporting_total', 'invoice_created_date', 'year', 'quarter', 'quarter_year'],
    indexes: ['supplier', 'year', 'quarter_year', 'invoice_created_date'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'coupaspending',
    displayName: 'Coupa Financial Transactions',
    category: 'transaction',
    performanceTier: 'raw',
    description: 'Financial transactions from Coupa tracking overhead costs by account and cost center',
    primaryKey: 'id',
    estimatedRows: 75000,
    useCases: ['cost center analysis', 'HFM hierarchy', 'fiscal period reporting', 'account-level details'],
    keyColumns: ['account', 'cost_center', 'hfm_entity', 'hfm_cost_group', 'amount', 'fiscal_year_number', 'fiscal_quarter_number'],
    indexes: ['cost_center_code', 'hfm_entity', 'fiscal_year_number', 'account_code', 'hfm_cost_group'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'procurement_to_pay',
    displayName: 'Unified P2P Data',
    category: 'transaction',
    performanceTier: 'indexed',
    description: 'Joined procure-to-pay data reconciling Baan and Coupa sources',
    primaryKey: 'id',
    estimatedRows: 65000,
    useCases: ['P2P reconciliation', 'cross-system analysis', 'supplier-account matching'],
    keyColumns: ['baan_supplier', 'baan_commodity', 'coupa_account', 'baan_year', 'match_confidence'],
    indexes: ['baan_supplier', 'baan_commodity', 'baan_year'],
    refreshFrequency: 'daily',
    dependencies: ['baanspending', 'coupaspending']
  },

  // ==================== PRE-COMPUTED SUMMARY TABLES ====================
  {
    tableName: 'supplier_performance_metrics',
    displayName: 'Supplier Performance Metrics',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Pre-aggregated supplier KPIs including spend, transaction count, YoY growth',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['top suppliers', 'supplier rankings', 'supplier concentration', 'performance trends'],
    keyColumns: ['supplier', 'total_spend', 'transaction_count', 'yoy_spend_growth', 'supplier_concentration'],
    indexes: ['supplier', 'total_spend'],
    refreshFrequency: 'daily',
    dependencies: ['coupaspending']
  },
  {
    tableName: 'cost_center_efficiency_metrics',
    displayName: 'Cost Center Efficiency Metrics',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Pre-aggregated cost center performance and budget variance',
    primaryKey: 'id',
    estimatedRows: 150,
    useCases: ['cost center rankings', 'budget variance', 'efficiency analysis', 'departmental spending'],
    keyColumns: ['cost_center', 'total_spend', 'transaction_count', 'budget_variance', 'yoy_growth'],
    indexes: ['cost_center', 'total_spend'],
    refreshFrequency: 'daily',
    dependencies: ['coupaspending']
  },
  {
    tableName: 'temporal_spend_trends',
    displayName: 'Temporal Spend Trends',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Time-series aggregated spending patterns by month/quarter',
    primaryKey: 'id',
    estimatedRows: 1000,
    useCases: ['monthly trends', 'quarterly summaries', 'YoY comparisons', 'seasonality'],
    keyColumns: ['period', 'dimension_type', 'dimension_value', 'total_spend', 'mom_change', 'yoy_change'],
    indexes: ['period', 'dimension_type', 'dimension_value'],
    refreshFrequency: 'daily',
    dependencies: ['coupaspending']
  },
  {
    tableName: 'supplier_spend_summary',
    displayName: 'Supplier Spend Summary',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Aggregated supplier spending totals',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['supplier totals', 'quick supplier lookup', 'spend consolidation'],
    keyColumns: ['supplier', 'total_spend', 'fiscal_year'],
    indexes: ['supplier', 'fiscal_year'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'hfm_entity_spend_summary',
    displayName: 'HFM Entity Spend Summary',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Aggregated spending by HFM entity',
    primaryKey: 'id',
    estimatedRows: 20,
    useCases: ['entity-level totals', 'cross-entity comparison', 'HFM reporting'],
    keyColumns: ['hfm_entity', 'total_spend', 'fiscal_year'],
    indexes: ['hfm_entity', 'fiscal_year'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'cost_center_spend_summary',
    displayName: 'Cost Center Spend Summary',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Aggregated spending by cost center',
    primaryKey: 'id',
    estimatedRows: 150,
    useCases: ['cost center totals', 'departmental summaries'],
    keyColumns: ['cost_center', 'total_spend', 'fiscal_year'],
    indexes: ['cost_center', 'fiscal_year'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'commodity_spend_summary',
    displayName: 'Commodity Spend Summary',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Aggregated spending by commodity category',
    primaryKey: 'id',
    estimatedRows: 200,
    useCases: ['commodity totals', 'category analysis'],
    keyColumns: ['commodity', 'total_spend', 'fiscal_year'],
    indexes: ['commodity', 'fiscal_year'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'p2p_match_metrics_summary',
    displayName: 'P2P Match Metrics Summary',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Aggregated P2P reconciliation match rates',
    primaryKey: 'id',
    estimatedRows: 50,
    useCases: ['match quality', 'reconciliation metrics', 'data quality'],
    keyColumns: ['match_type', 'match_count', 'avg_confidence'],
    indexes: ['match_type'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'coupa_validation_metrics',
    displayName: 'Coupa Validation Metrics',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Coupa-specific validation and data quality metrics',
    primaryKey: 'id',
    estimatedRows: 100,
    useCases: ['data quality', 'validation status', 'Coupa metrics'],
    keyColumns: ['metric_type', 'metric_value', 'validation_status'],
    indexes: ['metric_type'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'spend_cube_summary',
    displayName: 'Multi-Dimensional Spend Cube',
    category: 'summary',
    performanceTier: 'pre_computed',
    description: 'Multi-dimensional aggregated spend analytics',
    primaryKey: 'id',
    estimatedRows: 5000,
    useCases: ['cross-dimensional analysis', 'OLAP queries', 'cube analytics'],
    keyColumns: ['dimension1', 'dimension2', 'dimension3', 'total_spend'],
    indexes: ['dimension1', 'dimension2'],
    refreshFrequency: 'daily'
  },

  // ==================== TEMPORAL ANALYTICS TABLES ====================
  {
    tableName: 'temporal_forecasts',
    displayName: 'Temporal Forecasts',
    category: 'temporal',
    performanceTier: 'indexed',
    description: 'AI-generated spending forecasts with confidence intervals',
    primaryKey: 'id',
    estimatedRows: 2000,
    useCases: ['predictive analytics', 'future spend estimates', 'budget planning'],
    keyColumns: ['forecast_date', 'dimension_type', 'dimension_value', 'forecasted_spend', 'confidence_lower', 'confidence_upper'],
    indexes: ['forecast_date', 'dimension_type'],
    refreshFrequency: 'weekly'
  },
  {
    tableName: 'dimensional_trends',
    displayName: 'Dimensional Trends',
    category: 'temporal',
    performanceTier: 'indexed',
    description: 'Cross-dimensional trend analysis with MoM/YoY changes',
    primaryKey: 'id',
    estimatedRows: 3000,
    useCases: ['trend detection', 'anomaly identification', 'pattern analysis'],
    keyColumns: ['primary_dimension', 'primary_value', 'period', 'metric_value', 'mom_change', 'yoy_change'],
    indexes: ['primary_dimension', 'period'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'variance_attribution',
    displayName: 'Variance Attribution',
    category: 'temporal',
    performanceTier: 'indexed',
    description: 'Root cause analysis for spending variances',
    primaryKey: 'id',
    estimatedRows: 1000,
    useCases: ['variance analysis', 'root cause', 'budget vs actual'],
    keyColumns: ['period', 'dimension', 'variance_amount', 'variance_pct', 'attribution_factors'],
    indexes: ['period', 'dimension'],
    refreshFrequency: 'daily'
  },
  {
    tableName: 'annual_baseline_reference',
    displayName: 'Annual Baseline Reference',
    category: 'temporal',
    performanceTier: 'indexed',
    description: 'Baseline values for savings validation',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['baseline lookup', 'savings validation', 'reference data'],
    keyColumns: ['dimension_type', 'dimension_value', 'baseline_year', 'baseline_amount'],
    indexes: ['dimension_type', 'baseline_year'],
    refreshFrequency: 'weekly'
  },
  {
    tableName: 'hfm_hierarchy_validation',
    displayName: 'HFM Hierarchy Validation',
    category: 'temporal',
    performanceTier: 'indexed',
    description: 'HFM hierarchy consistency validation',
    primaryKey: 'id',
    estimatedRows: 200,
    useCases: ['hierarchy validation', 'HFM integrity', 'data quality'],
    keyColumns: ['hfm_entity', 'hfm_cost_group', 'validation_status'],
    indexes: ['hfm_entity'],
    refreshFrequency: 'weekly'
  },

  // ==================== SEMANTIC & INTELLIGENCE TABLES ====================
  {
    tableName: 'semantic_ontology',
    displayName: 'Semantic Ontology',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Business term mappings and semantic relationships',
    primaryKey: 'id',
    estimatedRows: 300,
    useCases: ['term resolution', 'synonym mapping', 'field matching'],
    keyColumns: ['term', 'definition', 'synonyms', 'maps_to_table', 'maps_to_field'],
    indexes: ['term'],
    refreshFrequency: 'static'
  },
  {
    tableName: 'hierarchy_paths',
    displayName: 'Hierarchy Paths',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'HFM hierarchy navigation paths with embeddings',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['hierarchy drill-down', 'parent-child navigation', 'rollup queries'],
    keyColumns: ['entity_path', 'level', 'parent_entity', 'child_entity'],
    indexes: ['entity_path', 'level'],
    refreshFrequency: 'static'
  },
  {
    tableName: 'fuzzy_match_patterns',
    displayName: 'Fuzzy Match Patterns',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Regex patterns for entity name fuzzy matching',
    primaryKey: 'id',
    estimatedRows: 100,
    useCases: ['entity matching', 'name resolution', 'P2P reconciliation'],
    keyColumns: ['pattern_name', 'source_table', 'source_field', 'extraction_regex'],
    indexes: ['pattern_name'],
    refreshFrequency: 'static'
  },
  {
    tableName: 'schema_embeddings',
    displayName: 'Schema Embeddings',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Vector embeddings for schema elements (tables, columns)',
    primaryKey: 'id',
    estimatedRows: 2000,
    useCases: ['column matching', 'schema search', 'intelligent routing'],
    keyColumns: ['object_type', 'object_name', 'embedding'],
    indexes: ['object_type', 'object_name'],
    refreshFrequency: 'weekly'
  },
  {
    tableName: 'semantic_catalog_objects',
    displayName: 'Semantic Catalog Objects',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Database objects with semantic descriptions',
    primaryKey: 'id',
    estimatedRows: 100,
    useCases: ['schema discovery', 'table lookup', 'metadata search'],
    keyColumns: ['object_type', 'object_name', 'description', 'embedding'],
    indexes: ['object_type'],
    refreshFrequency: 'static'
  },
  {
    tableName: 'semantic_catalog_facts',
    displayName: 'Semantic Catalog Facts',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Business facts with semantic embeddings',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['fact lookup', 'business context', 'knowledge retrieval'],
    keyColumns: ['fact_category', 'fact_text', 'embedding'],
    indexes: ['fact_category'],
    refreshFrequency: 'weekly'
  },
  {
    tableName: 'semantic_catalog_examples',
    displayName: 'Semantic Catalog Examples',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Example queries for semantic search',
    primaryKey: 'id',
    estimatedRows: 200,
    useCases: ['query suggestions', 'example matching'],
    keyColumns: ['example_query', 'category', 'embedding'],
    indexes: ['category'],
    refreshFrequency: 'static'
  },
  {
    tableName: 'query_patterns',
    displayName: 'Query Patterns',
    category: 'semantic',
    performanceTier: 'indexed',
    description: 'Common query patterns with embeddings',
    primaryKey: 'id',
    estimatedRows: 150,
    useCases: ['pattern matching', 'query classification', 'intent detection'],
    keyColumns: ['pattern_name', 'intent_category', 'embedding'],
    indexes: ['intent_category'],
    refreshFrequency: 'static'
  },

  // ==================== INSIGHTS & EVIDENCE TABLES ====================
  {
    tableName: 'ai_insights',
    displayName: 'AI-Generated Insights',
    category: 'insights',
    performanceTier: 'indexed',
    description: 'Portfolio of AI-generated cost savings insights',
    primaryKey: 'id',
    estimatedRows: 20,
    useCases: ['insights lookup', 'savings portfolio', 'governance tracking'],
    keyColumns: ['title', 'category', 'savings_amount', 'status', 'governance_status', 'confidence_score'],
    indexes: ['status', 'governance_status', 'category'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'insight_evidence_files',
    displayName: 'Insight Evidence Files',
    category: 'insights',
    performanceTier: 'indexed',
    description: 'Evidence files and pivot tables for insights',
    primaryKey: 'id',
    estimatedRows: 100,
    useCases: ['evidence retrieval', 'pivot analysis', 'data backing'],
    keyColumns: ['insight_id', 'file_type', 'file_content', 'created_at'],
    indexes: ['insight_id', 'file_type'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'verification_reports',
    displayName: 'GPT-5 Verification Reports',
    category: 'insights',
    performanceTier: 'indexed',
    description: 'AI verification reports for savings claims',
    primaryKey: 'id',
    estimatedRows: 20,
    useCases: ['verification lookup', 'confidence scores', 'claim validation'],
    keyColumns: ['insight_id', 'verification_status', 'confidence_score', 'evidence_count'],
    indexes: ['insight_id'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'insight_audit_log',
    displayName: 'Insight Audit Log',
    category: 'insights',
    performanceTier: 'raw',
    description: 'Change tracking for insight governance',
    primaryKey: 'id',
    estimatedRows: 200,
    useCases: ['audit trail', 'change history', 'governance log'],
    keyColumns: ['insight_id', 'change_type', 'changed_by', 'changed_at'],
    indexes: ['insight_id', 'changed_at'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'baseline_validation',
    displayName: 'Baseline Validation',
    category: 'insights',
    performanceTier: 'indexed',
    description: 'Baseline validation status for insights',
    primaryKey: 'id',
    estimatedRows: 20,
    useCases: ['baseline checks', 'validation status'],
    keyColumns: ['insight_id', 'validation_status', 'baseline_amount'],
    indexes: ['insight_id'],
    refreshFrequency: 'realtime'
  },

  // ==================== CONVERSATION & SYSTEM TABLES ====================
  {
    tableName: 'conversation_history',
    displayName: 'Conversation History',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'Chat message history for context',
    primaryKey: 'id',
    estimatedRows: 10000,
    useCases: ['context retrieval', 'message history', 'conversation replay'],
    keyColumns: ['thread_id', 'role', 'content', 'created_at'],
    indexes: ['thread_id', 'created_at'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'conversation_context',
    displayName: 'Conversation Context',
    category: 'conversation',
    performanceTier: 'indexed',
    description: 'Extracted entities and context from conversations',
    primaryKey: 'id',
    estimatedRows: 5000,
    useCases: ['entity tracking', 'context building', 'follow-up queries'],
    keyColumns: ['thread_id', 'entity_type', 'entity_value', 'mentioned_at'],
    indexes: ['thread_id', 'entity_type'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'saved_chats',
    displayName: 'Saved Chats',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'User-saved conversation metadata',
    primaryKey: 'id',
    estimatedRows: 500,
    useCases: ['chat retrieval', 'favorites', 'sharing'],
    keyColumns: ['thread_id', 'title', 'user_id', 'created_at'],
    indexes: ['thread_id', 'user_id'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'message_feedback',
    displayName: 'Message Feedback',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'User feedback on AI responses',
    primaryKey: 'id',
    estimatedRows: 1000,
    useCases: ['feedback tracking', 'quality monitoring'],
    keyColumns: ['message_id', 'feedback_type', 'created_at'],
    indexes: ['message_id'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'job_queue',
    displayName: 'Background Job Queue',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'Background processing job queue',
    primaryKey: 'id',
    estimatedRows: 1000,
    useCases: ['job status', 'processing queue', 'background tasks'],
    keyColumns: ['job_id', 'job_type', 'status', 'created_at'],
    indexes: ['job_id', 'status'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'query_results_cache',
    displayName: 'Query Results Cache',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'Cached query results for performance',
    primaryKey: 'id',
    estimatedRows: 5000,
    useCases: ['cache lookup', 'performance optimization'],
    keyColumns: ['cache_key', 'result_data', 'expires_at'],
    indexes: ['cache_key', 'expires_at'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'notification_user_read_status',
    displayName: 'Notification Read Status',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'User notification read tracking',
    primaryKey: 'id',
    estimatedRows: 2000,
    useCases: ['unread tracking', 'notification management'],
    keyColumns: ['user_id', 'notification_id', 'read_at'],
    indexes: ['user_id', 'notification_id'],
    refreshFrequency: 'realtime'
  },
  {
    tableName: 'business_rules_feedback',
    displayName: 'Business Rules Feedback',
    category: 'conversation',
    performanceTier: 'raw',
    description: 'User feedback on business rule violations',
    primaryKey: 'id',
    estimatedRows: 100,
    useCases: ['rule feedback', 'validation tracking'],
    keyColumns: ['rule_id', 'feedback_type', 'created_at'],
    indexes: ['rule_id'],
    refreshFrequency: 'realtime'
  },

  // ==================== ENTITY GRAPH TABLE ====================
  {
    tableName: 'entity_relationships',
    displayName: 'Entity Relationship Graph',
    category: 'graph',
    performanceTier: 'indexed',
    description: 'Graph relationships between entities (supplier, commodity, account, cost center)',
    primaryKey: 'id',
    estimatedRows: 10000,
    useCases: ['relationship queries', 'graph traversal', 'entity connections'],
    keyColumns: ['entity_from_type', 'entity_from_name', 'entity_to_type', 'entity_to_name', 'relationship_type', 'total_amount'],
    indexes: ['entity_from_name', 'entity_to_name', 'relationship_type'],
    refreshFrequency: 'daily'
  }
]

/**
 * Get tables by category
 */
export function getTablesByCategory(category: TableCategory): TableMetadata[] {
  return UNIFIED_TABLE_CATALOG.filter(t => t.category === category)
}

/**
 * Get tables by performance tier
 */
export function getTablesByTier(tier: PerformanceTier): TableMetadata[] {
  return UNIFIED_TABLE_CATALOG.filter(t => t.performanceTier === tier)
}

/**
 * Find table by name
 */
export function findTable(tableName: string): TableMetadata | undefined {
  return UNIFIED_TABLE_CATALOG.find(t => t.tableName === tableName)
}

/**
 * Find tables by use case
 */
export function findTablesByUseCase(useCase: string): TableMetadata[] {
  const useCaseLower = useCase.toLowerCase()
  return UNIFIED_TABLE_CATALOG.filter(t => 
    t.useCases.some(uc => uc.toLowerCase().includes(useCaseLower))
  )
}

/**
 * Get optimal table for query intent
 * Returns tables sorted by performance tier (fastest first)
 */
export function getOptimalTablesForIntent(intent: string): TableMetadata[] {
  const candidates = findTablesByUseCase(intent)
  
  // Sort by performance tier: pre_computed > indexed > raw
  const tierPriority = { pre_computed: 0, indexed: 1, raw: 2 }
  return candidates.sort((a, b) => tierPriority[a.performanceTier] - tierPriority[b.performanceTier])
}
