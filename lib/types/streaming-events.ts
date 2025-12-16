export interface ThinkingEvent {
  type: 'thinking'
  step: string
  phase: 'ANALYSIS' | 'RETRIEVAL' | 'VERIFICATION' | 'GENERATION' | 'REASONING'
  content: string
  reasoning?: string
  data?: any
}

export interface TextEvent {
  type: 'text'
  content: string
}

export interface ToolCallEvent {
  type: 'tool_call'
  toolName: string
  input: any
  status: 'started' | 'completed' | 'failed'
  output?: any
  error?: string
}

export interface ReportArtifact {
  reportType: 'pro' | 'quick' | 'debug'
  title: string
  content: string
  sections?: {
    id: string
    title: string
    content: string
    icon?: string
  }[]
  kpis?: {
    label: string
    value: string
    trend?: 'up' | 'down' | 'neutral'
    change?: string
  }[]
}

export interface SummaryArtifact {
  content: string
  persona: 'quick' | 'pro'
}

export interface EvidenceArtifact {
  columns: TableColumn[]
  data: any[]
  query?: string
  filters?: Record<string, any>
}

export interface SuggestedQuestionsArtifact {
  questions: string[]
  category?: 'strategic' | 'analytical'
  title: string
}

export interface FollowupRecommendationsArtifact {
  queries: Array<{
    query: string
    rationale: string
    category: string
  }>
  mode: 'pro' | 'insight'
  executionTime?: number
}

export interface SqlEvidenceArtifact {
  sql: string
  params?: any[]
  formattedSql?: string
  executionTimeMs?: number
  rowsReturned?: number
  tablesTouched?: string[]
}

export interface MultiTableArtifact {
  tables: Array<{
    id: string
    label: string
    description?: string
    table: string
    data: Record<string, any>[]
    columns?: string[]
    totalCount?: number
    query?: string
  }>
  title?: string
  compact?: boolean
  maxRows?: number
}

export interface ArtifactEvent {
  type: 'artifact'
  artifactType: 'sql' | 'chart' | 'table' | 'report' | 'summary' | 'evidence' | 'suggested_questions' | 'sql_evidence' | 'followup_recommendations' | 'multi_table'
  content: SqlArtifact | ChartArtifact | TableArtifact | ReportArtifact | SummaryArtifact | EvidenceArtifact | SuggestedQuestionsArtifact | SqlEvidenceArtifact | FollowupRecommendationsArtifact | MultiTableArtifact
  metadata?: {
    generated_at: string
    confidence?: number
    title?: string
    persona?: string
  }
}

export interface CitationEvent {
  type: 'citation'
  number?: number
  source: string
  recordId: number
  field: string
  value: any
  relevanceScore: number
  confidenceScore?: number
}

export interface FinalEvent {
  type: 'final'
  answer: string
  confidence: number
  executionTime: number
  usedStrategy?: string
  runId?: number
  generatedSql?: string
}

export interface DataEvent {
  type: 'data'
  recordCount: number
  dataSource: string
  preview?: any[]
  queryAnalysis?: any
  retrievedData?: any[]
  rawTransactions?: any[]
  rawTransactionsSql?: string
}

export interface FollowUpQuestionsEvent {
  type: 'followup_questions'
  questions: string[]
  category: 'strategic' | 'analytical'
}

export interface ArtifactMetadataEvent {
  type: 'artifact_metadata'
  artifactId: string
  conversationId: string
}

export interface ThinkingSummaryEvent {
  type: 'thinking_summary'
  bullets: string[]
  totalRecords?: number
  confidence?: number
  executionTime?: number
  persona: 'quick' | 'pro'
}

export interface SwitchModeEvent {
  type: 'switch_mode'
  targetMode: 'pro' | 'quick' | 'insight'
  message: string
}

export type StreamChunk = 
  | ThinkingEvent
  | TextEvent
  | ToolCallEvent 
  | ArtifactEvent 
  | CitationEvent 
  | FinalEvent
  | DataEvent
  | FollowUpQuestionsEvent
  | ArtifactMetadataEvent
  | ThinkingSummaryEvent
  | SwitchModeEvent

export interface SqlArtifact {
  query: string
  database?: string
  syntaxHighlight?: {
    language: 'sql'
    theme: 'github' | 'monokai'
  }
  executionPlan?: string
  executedAt?: string
  recordCount?: number
}

export interface ChartArtifact {
  chartType: 'bar' | 'line' | 'pie' | 'area' | 'scatter'
  data: any[]
  config: {
    xAxis?: string
    yAxis?: string
    dataKey: string
    nameKey?: string
    colors?: string[]
    title?: string
    subtitle?: string
  }
  rechartsConfig?: any
}

export interface TableArtifact {
  columns: TableColumn[]
  data: any[]
  pagination?: {
    page: number
    pageSize: number
    total: number
  }
  sorting?: {
    column: string
    direction: 'asc' | 'desc'
  }
}

export interface TableColumn {
  id: string
  header: string
  accessor: string
  type?: 'string' | 'number' | 'date' | 'currency'
  format?: string
  sortable?: boolean
  filterable?: boolean
}

export function formatThinkingChunk(
  step: string,
  phase: 'ANALYSIS' | 'RETRIEVAL' | 'VERIFICATION' | 'GENERATION' | 'REASONING',
  content: string,
  reasoning?: string,
  data?: any
): string {
  const event: ThinkingEvent = {
    type: 'thinking',
    step,
    phase,
    content,
    reasoning,
    data
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatToolCallChunk(
  toolName: string,
  status: 'started' | 'completed' | 'failed',
  input: any,
  output?: any,
  error?: string
): string {
  const event: ToolCallEvent = {
    type: 'tool_call',
    toolName,
    input,
    status,
    output,
    error
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatArtifactChunk(
  artifactType: 'sql' | 'chart' | 'table' | 'evidence' | 'suggested_questions',
  content: SqlArtifact | ChartArtifact | TableArtifact | EvidenceArtifact | SuggestedQuestionsArtifact,
  confidence?: number
): string {
  const event: ArtifactEvent = {
    type: 'artifact',
    artifactType,
    content,
    metadata: {
      generated_at: new Date().toISOString(),
      confidence
    }
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatEvidenceArtifactChunk(
  data: any[],
  columns: TableColumn[],
  query?: string,
  filters?: Record<string, any>,
  confidence?: number
): string {
  const evidenceContent: EvidenceArtifact = {
    columns,
    data,
    query,
    filters
  }
  
  return formatArtifactChunk('evidence', evidenceContent, confidence)
}

export function formatCitationChunk(
  source: string,
  recordId: number,
  field: string,
  value: any,
  relevanceScore: number,
  confidenceScore?: number,
  number?: number
): string {
  const event: CitationEvent = {
    type: 'citation',
    number,
    source,
    recordId,
    field,
    value,
    relevanceScore,
    confidenceScore
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatDataChunk(
  recordCount: number,
  dataSource: string,
  preview?: any[],
  queryAnalysis?: any,
  retrievedData?: any[],
  rawTransactions?: any[],
  rawTransactionsSql?: string
): string {
  const event: DataEvent = {
    type: 'data',
    recordCount,
    dataSource,
    preview,
    queryAnalysis,
    retrievedData,
    rawTransactions,
    rawTransactionsSql
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatFinalChunk(
  answer: string,
  confidence: number,
  executionTime: number,
  usedStrategy?: string,
  runId?: number,
  generatedSql?: string
): string {
  const event: FinalEvent = {
    type: 'final',
    answer,
    confidence,
    executionTime,
    usedStrategy,
    runId,
    generatedSql
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatFollowUpQuestionsChunk(
  questions: string[],
  category: 'strategic' | 'analytical'
): string {
  const event: FollowUpQuestionsEvent = {
    type: 'followup_questions',
    questions,
    category
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatSuggestedQuestionsArtifact(
  questions: string[],
  category?: 'strategic' | 'analytical',
  title: string = 'Suggested Questions'
): string {
  const content: SuggestedQuestionsArtifact = {
    questions,
    category,
    title
  }
  
  return formatArtifactChunk('suggested_questions', content)
}

export function formatThinkingSummaryChunk(
  bullets: string[],
  persona: 'quick' | 'pro',
  totalRecords?: number,
  confidence?: number,
  executionTime?: number
): string {
  const event: ThinkingSummaryEvent = {
    type: 'thinking_summary',
    bullets,
    totalRecords,
    confidence,
    executionTime,
    persona
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatSqlEvidenceArtifact(
  sql: string,
  executionTimeMs?: number,
  rowsReturned?: number,
  tablesTouched?: string[],
  params?: any[]
): string {
  const content: SqlEvidenceArtifact = {
    sql,
    formattedSql: sql,
    executionTimeMs,
    rowsReturned,
    tablesTouched,
    params
  }
  
  const event: ArtifactEvent = {
    type: 'artifact',
    artifactType: 'sql_evidence',
    content,
    metadata: {
      generated_at: new Date().toISOString(),
      persona: 'pro'
    }
  }
  return `data: ${JSON.stringify(event)}\n\n`
}

export function formatFollowupRecommendationsArtifact(
  queries: Array<{ query: string; rationale: string; category: string }>,
  mode: 'pro' | 'insight',
  executionTime?: number
): string {
  const content: FollowupRecommendationsArtifact = {
    queries,
    mode,
    executionTime
  }
  
  const event: ArtifactEvent = {
    type: 'artifact',
    artifactType: 'followup_recommendations',
    content,
    metadata: {
      generated_at: new Date().toISOString(),
      persona: mode
    }
  }
  return `data: ${JSON.stringify(event)}\n\n`
}
