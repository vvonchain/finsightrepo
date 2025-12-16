/**
 * Pipeline Types - Zod Schemas for Streamlined Agent Architecture
 * 
 * Type-safe definitions for the 3-stage pipeline:
 * 1. Context Ingestion → QueryDescriptor
 * 2. Intent Grounding → ExecutionPlan
 * 3. Execution & Formatting → QueryResult
 */

import { z } from 'zod';

// ==================== STAGE 1: CONTEXT INGESTION ====================

export const EntitySchema = z.object({
  year: z.number().optional(),
  years: z.array(z.number()).optional(), // For multi-year queries (default: [2023, 2024])
  quarter: z.string().optional(),
  month: z.number().optional(),
  costGroup: z.string().optional(),
  commodity: z.string().optional(),
  supplier: z.string().optional(),
  entity: z.string().optional(),
  costCenter: z.string().optional(),
  fimAccount: z.string().optional(),
  account: z.string().optional(),
  limit: z.number().default(10),
});

export const QueryDescriptorSchema = z.object({
  originalQuery: z.string(),
  normalizedQuery: z.string(),
  entities: EntitySchema,
  conversationContext: z.string().optional(),
  activeInsightId: z.number().optional(),
  timestamp: z.number().default(() => Date.now()),
});

export type QueryDescriptor = z.infer<typeof QueryDescriptorSchema>;
export type ExtractedEntities = z.infer<typeof EntitySchema>;

// ==================== METADATA TABLE FILTERING ====================

export const QueryDomainSchema = z.enum([
  'spend_analysis',    // Top suppliers, commodity spend, rankings
  'temporal',          // Monthly, quarterly, YoY trends
  'insights',          // AI-generated savings opportunities
  'hierarchy',         // Cost group, entity, cost center breakdowns
  'variance',          // YoY, QoQ comparisons
  'operational',       // Transaction details, supplier details
]);

export const TableMetadataSchema = z.object({
  tableName: z.string(),
  description: z.string(),
  keywords: z.array(z.string()),
  queryDomains: z.array(QueryDomainSchema),
  columnCount: z.number(),
  rowEstimate: z.number(),
  avgQueryTimeMs: z.number().optional(),
  isPrimaryFact: z.boolean().default(false),
  priority: z.number().default(5), // 1-10, higher = prefer this table
});

export type TableMetadata = z.infer<typeof TableMetadataSchema>;
export type QueryDomain = z.infer<typeof QueryDomainSchema>;

// ==================== GRAPH-BASED TABLE ROUTING ====================

export const CardinalitySchema = z.enum(['one-to-one', 'one-to-many', 'many-to-one', 'many-to-many']);

export const JoinEdgeSchema = z.object({
  sourceTable: z.string(),
  targetTable: z.string(),
  sourceColumn: z.string(),
  targetColumn: z.string(),
  cardinality: CardinalitySchema,
  joinCost: z.number().default(1), // Lower = faster/preferred join
  joinType: z.enum(['INNER', 'LEFT', 'RIGHT']).default('LEFT'),
});

export const JoinPathSchema = z.object({
  tables: z.array(z.string()),
  edges: z.array(JoinEdgeSchema),
  totalCost: z.number(),
  sqlJoinClause: z.string(),
});

export type JoinEdge = z.infer<typeof JoinEdgeSchema>;
export type JoinPath = z.infer<typeof JoinPathSchema>;

// ==================== STAGE 2: INTENT GROUNDING ====================

export const StrategySchema = z.enum([
  'PATTERN_SQL',        // Direct pattern match with SQL template
  'SPEND_AGGREGATION',  // Dynamic spend aggregations/rankings
  'TEMPORAL_VARIANCE',  // Time-series and variance analysis
  'INSIGHT_CATALOG',    // AI insights lookup
  'ORDER_LIST',         // Direct spend order listing from coupa_directspend
]);

// Base fields shared by all execution plans
const ExecutionPlanBaseSchema = z.object({
  strategy: StrategySchema,
  patternId: z.string().optional(),
  
  // Filtered tables from metadata classifier - required
  candidateTables: z.array(z.string()).min(1, 'At least one candidate table required'),
  primaryTable: z.string().min(1, 'Primary table required'),
  
  // Join path from graph router
  joinPath: JoinPathSchema.optional(),
  
  // Confidence and reasoning
  confidence: z.number().min(0).max(1),
  reasoning: z.string(), // Chain-of-thought explanation
  
  // Performance hints
  estimatedRows: z.number().optional(),
  estimatedTimeMs: z.number().optional(),
});

// Static plan: SQL is pre-generated (pattern match, direct templates)
const StaticExecutionPlanSchema = ExecutionPlanBaseSchema.extend({
  planType: z.literal('static'),
  sql: z.string().min(1, 'SQL required for static plans'),
  params: z.array(z.any()),
});

// Dynamic plan: SQL generated at execution time (complex aggregations, semantic queries)
const DynamicExecutionPlanSchema = ExecutionPlanBaseSchema.extend({
  planType: z.literal('dynamic'),
  sqlTemplate: z.string().optional(), // Optional template hint
  executionHints: z.object({
    aggregationType: z.enum(['sum', 'avg', 'count', 'ranking']).optional(),
    groupByFields: z.array(z.string()).optional(),
    filterConditions: z.record(z.any()).optional(),
  }).optional(),
});

export const ExecutionPlanSchema = z.discriminatedUnion('planType', [
  StaticExecutionPlanSchema,
  DynamicExecutionPlanSchema,
]);

export type ExecutionPlan = z.infer<typeof ExecutionPlanSchema>;
export type StaticExecutionPlan = z.infer<typeof StaticExecutionPlanSchema>;
export type DynamicExecutionPlan = z.infer<typeof DynamicExecutionPlanSchema>;
export type Strategy = z.infer<typeof StrategySchema>;

// ==================== STAGE 3: EXECUTION & FORMATTING ====================

export const HierarchyContextSchema = z.object({
  entities: z.array(z.string()).optional(),
  costGroups: z.array(z.string()).optional(),
  costCenters: z.array(z.string()).optional(),
  entityCount: z.number().optional(),
  costCenterCount: z.number().optional(),
  supplierCount: z.number().optional(),
  commodityCount: z.number().optional(),
  totalSpend: z.number().optional(),
  scopeSummary: z.string().optional(),
});

export const TemporalBreakdownSchema = z.object({
  periodType: z.enum(['monthly', 'quarterly', 'yearly']).optional(),
  periods: z.array(z.object({
    period: z.string(),
    amount: z.number(),
    transactionCount: z.number().optional(),
    variance: z.number().optional(),
    variancePercent: z.number().optional(),
    trend: z.enum(['up', 'down', 'stable']).optional(),
  })).optional(),
  yoyVariance: z.number().optional(),
  yoyVariancePercent: z.number().optional(),
  seasonalityNotes: z.string().optional(),
});

export const ResponseTypeSchema = z.enum([
  'aggregation',
  'time_series', 
  'entity_list',
  'supplier_ranking',
  'commodity_breakdown',
  'insights_list',
  'generic',
]);

export const SqlEvidenceSchema = z.object({
  sql: z.string(),
  params: z.array(z.any()).optional(),
  formattedSql: z.string().optional(),
  executionTimeMs: z.number().optional(),
  rowsReturned: z.number().optional(),
  tablesTouched: z.array(z.string()).optional(),
});

export const QueryResultSchema = z.object({
  data: z.array(z.record(z.any())),
  metadata: z.object({
    rowCount: z.number(),
    executionTimeMs: z.number(),
    strategy: StrategySchema,
    patternId: z.string().optional(),
    tablesTouched: z.array(z.string()),
  }),
  formattedResponse: z.string(),
  responseType: ResponseTypeSchema,
  hierarchyContext: HierarchyContextSchema.optional(),
  temporalBreakdown: TemporalBreakdownSchema.optional(),
  sqlEvidence: SqlEvidenceSchema.optional(),
  rawTransactions: z.array(z.record(z.any())).optional(),
  rawTransactionsSql: z.string().optional(),
  confidence: z.number(),
  reasoning: z.string(),
});

export type SqlEvidence = z.infer<typeof SqlEvidenceSchema>;

export type QueryResult = z.infer<typeof QueryResultSchema>;
export type ResponseType = z.infer<typeof ResponseTypeSchema>;
export type HierarchyContext = z.infer<typeof HierarchyContextSchema>;
export type TemporalBreakdown = z.infer<typeof TemporalBreakdownSchema>;

// ==================== PIPELINE STAGE TRACKING ====================

export const PipelineStageSchema = z.object({
  stageName: z.enum(['CONTEXT_INGESTION', 'INTENT_GROUNDING', 'EXECUTION']),
  status: z.enum(['pending', 'processing', 'completed', 'failed']),
  startTime: z.number(),
  endTime: z.number().optional(),
  durationMs: z.number().optional(),
  input: z.any().optional(),
  output: z.any().optional(),
  error: z.string().optional(),
});

export const PipelineExecutionSchema = z.object({
  pipelineId: z.string(),
  stages: z.array(PipelineStageSchema),
  totalDurationMs: z.number().optional(),
  success: z.boolean(),
  finalResult: QueryResultSchema.optional(),
});

export type PipelineStage = z.infer<typeof PipelineStageSchema>;
export type PipelineExecution = z.infer<typeof PipelineExecutionSchema>;

// ==================== UTILITY TYPES ====================

export interface TableClassificationResult {
  tables: TableMetadata[];
  primaryTable: string;
  domain: QueryDomain;
  confidence: number;
  reasoning: string;
}

export interface GraphRoutingResult {
  joinPath: JoinPath | null;
  requiredTables: string[];
  optionalTables: string[];
  reasoning: string;
}

// ==================== SESSION STATE & CONTEXT MANAGEMENT ====================

export const ResolvedEntitySchema = z.object({
  value: z.string(),
  confidence: z.number().min(0).max(1),
  matchType: z.enum(['exact', 'fuzzy', 'inferred']).default('exact'),
  resolvedAt: z.number().default(() => Date.now()),
});

export const QueryContextSchema = z.object({
  sql: z.string(),
  table: z.string(),
  filters: z.record(z.any()),
  keyMetrics: z.array(z.object({
    label: z.string(),
    value: z.number(),
  })),
  topResults: z.array(z.any()).max(5),
  executedAt: z.number().default(() => Date.now()),
});

export const ActiveInsightContextSchema = z.object({
  id: z.number(),
  title: z.string(),
  category: z.string(),
  commodities: z.array(z.string()).optional(),
  suppliers: z.array(z.string()).optional(),
});

export const SessionStateSchema = z.object({
  threadId: z.string(),
  userId: z.string().optional(),
  
  // Memory tiers
  recentTurns: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
    timestamp: z.number(),
  })).default([]),
  episodicSummaries: z.array(z.string()).default([]),
  
  // Resolved entities cache (keyed by raw input)
  resolvedEntities: z.object({
    suppliers: z.record(ResolvedEntitySchema).default({}),
    commodities: z.record(ResolvedEntitySchema).default({}),
    entities: z.record(ResolvedEntitySchema).default({}),
    costGroups: z.record(ResolvedEntitySchema).default({}),
    costCenters: z.record(ResolvedEntitySchema).default({}),
  }).default({}),
  
  // Last query context for follow-ups
  lastQueryContext: QueryContextSchema.nullable().default(null),
  
  // Active insight context
  activeInsight: ActiveInsightContextSchema.nullable().default(null),
  
  // Session-wide default filters
  defaultFilters: z.object({
    years: z.array(z.number()).default([2023, 2024]),
    entity: z.string().optional(),
    costGroup: z.string().optional(),
  }).default({}),
  
  // Token budget tracking (per-model usage)
  tokenUsage: z.record(z.string(), z.object({
    input: z.number().default(0),
    output: z.number().default(0),
    queries: z.number().default(0),
  })).default({}),
  
  // Timestamps
  createdAt: z.number().default(() => Date.now()),
  updatedAt: z.number().default(() => Date.now()),
});

export type ResolvedEntity = z.infer<typeof ResolvedEntitySchema>;
export type QueryContext = z.infer<typeof QueryContextSchema>;
export type ActiveInsightContext = z.infer<typeof ActiveInsightContextSchema>;
export type SessionState = z.infer<typeof SessionStateSchema>;
