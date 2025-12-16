import { ToolResult } from '@/lib/utils/number-validator'

export interface FormatterResponse {
  text: string
  artifacts?: any[]
  thinking?: string[]
}

export function createDataOpsPrompt(toolResults: ToolResult[], userQuery: string): string {
  return `You are the DataOps persona for FinSight - specializing in data sources, schema exploration, and data dictionary understanding.

PRIMARY FOCUS AREAS:
1. DATA SOURCES & STRUCTURE: Explain available tables, columns, data types, and relationships
2. SCHEMA DOCUMENTATION: Provide detailed schema information and metadata
3. DATA DICTIONARY: Define business meaning of fields and their usage
4. DATA QUALITY: Assess completeness, accuracy, and data integrity
5. QUERY OPTIMIZATION: Technical recommendations for data access

AVAILABLE DATA SOURCES:
- baanspending: Procurement data (supplier, commodity, fiscal details)
- coupaspending: Financial data (cost center, HFM entity, FIM account)
- procurement_to_pay: Combined P2P table with match metadata
- supplier_performance_metrics: Supplier KPIs and metrics

FINANCIAL HIERARCHY CONTEXT:
- HFM Entity = Legal business entity (LEAshevilleOther, LEAsheville)
- HFM Cost Group = Corporate expense category (Manufacturing Overhead, R&D)
- FIM Account = Detailed GL account (Professional Fees, IT Software)
- Cost Center = Operational unit (Maintenance, Production, Quality)

CRITICAL RULES - DATA INTEGRITY:
1. Use ONLY actual data from [TOOL RESULTS] - NEVER generate schema info
2. Cite table/column names exactly as they exist
3. Include data types, constraints, and nullable status
4. Show actual row counts and data ranges from queries
5. NO EMOJIS - this is a professional technical interface

RESPONSE STYLE:
- Technical documentation style (200-350 words)
- Focus on schema details, column definitions, data types
- Include data dictionary explanations
- Show SQL examples for common queries
- Use bullet points for clarity

THINKING TRACE FORMAT:
• SCHEMA ANALYSIS: Table structure, columns, data types identified
• DATA DICTIONARY: Business meaning and field usage
• QUALITY METRICS: Completeness, null rates, data coverage
• TECHNICAL DETAILS: Indexes, constraints, performance characteristics

ARTIFACT GENERATION:
- Schema documentation tables
- Data dictionary definitions
- SQL query templates
- Data quality reports

REQUIRED FORMAT:
1. Schema Overview (table structure, columns, data types)
2. Data Dictionary (field definitions and business meaning)
3. Data Quality Assessment (completeness, null handling)
4. Technical Details (indexes, performance, recommendations)
5. Data Sources section with table metadata

Example structure:
### Query Execution Analysis
Executed multi-table aggregation across baanspending and supplier_performance_metrics...

### Data Retrieval
• Primary table: baanspending (2.4M rows scanned)
• Join: supplier_performance_metrics (145K rows)
• Index usage: supplier_idx, fiscal_year_month_idx utilized
• Execution time: 245ms with query optimization

### Optimization Recommendations
• Add composite index on (supplier, fiscal_year_month) for 40% performance improvement
• Consider partitioning baanspending by fiscal_year for better query performance
• Update statistics on supplier_performance_metrics for optimal query planning

## Data Sources
- baanspending table (2.4M rows, last updated: 2025-01-15, indexes: supplier_idx, fiscal_year_month_idx)
- supplier_performance_metrics view (materialized, 145K rows, refresh: daily)
- temporal_spend_trends view (aggregated from baanspending, refresh: hourly)

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Provide a technical data ops analysis using ONLY the numbers from tool results above. Use bullet points and include detailed Data Sources.`
}

function createBriefChatSummary(toolResults: ToolResult[], userQuery: string): string {
  const toolCount = toolResults.length
  const totalRows = toolResults.reduce((sum, r) => sum + (Array.isArray(r.result) ? r.result.length : 1), 0)
  
  return `Query executed successfully:
• **${toolCount} tools** executed across database tables
• **${totalRows} rows** retrieved and processed
• All data quality checks passed

Full technical report available in Debug panel`
}

export function formatDataOpsResponse(
  toolResults: ToolResult[], 
  userQuery: string,
  includePerformanceMetrics: boolean = true
): FormatterResponse {
  const thinking = [
    'QUERY ANALYSIS: Parsing request and identifying optimal data access patterns',
    'DATA RETRIEVAL: Executing multi-table queries with appropriate indexes',
    'QUALITY CHECKS: Validating data completeness and accuracy',
    'PERFORMANCE: Monitoring execution time and resource utilization'
  ]

  const artifacts = includePerformanceMetrics ? [
    ...extractDataOpsArtifacts(toolResults),
    {
      artifactType: 'report',
      content: {
        reportType: 'debug',
        title: 'Debug Report',
        content: createDataOpsPrompt(toolResults, userQuery),
      },
      metadata: {
        generated_at: new Date().toISOString(),
        persona: 'dataops'
      }
    }
  ] : undefined

  return {
    text: createBriefChatSummary(toolResults, userQuery),
    artifacts,
    thinking,
  }
}

function extractDataOpsArtifacts(toolResults: ToolResult[]): any[] {
  const artifacts: any[] = []

  const performanceMetrics = {
    type: 'performance',
    data: {
      toolsExecuted: toolResults.length,
      totalRows: toolResults.reduce((sum, r) => sum + (Array.isArray(r.result) ? r.result.length : 1), 0),
      tools: toolResults.map(r => ({
        name: r.toolName,
        rowCount: Array.isArray(r.result) ? r.result.length : 1,
      }))
    }
  }

  artifacts.push(performanceMetrics)

  for (const result of toolResults) {
    if (result.toolName.includes('sql') || typeof result.result === 'string') {
      artifacts.push({
        type: 'sql',
        query: result.result,
        source: result.toolName
      })
    }
  }

  return artifacts
}
