import { ToolResult } from '@/lib/utils/number-validator'

export interface FormatterResponse {
  text: string
  artifacts?: any[]
  thinking?: string[]
}

// Strict data source detection - returns ONLY enum values
// Scans ALL rows until mixed sources detected or all rows checked
function detectDataSource(data: any[]): 'coupaspending' | 'baanspending' | 'baan_coupa_matched' | 'aggregated' {
  if (!data || data.length === 0) return 'aggregated'
  
  const detectedSources = new Set<string>()
  
  // Scan all rows, exit early when mixed sources detected
  for (let i = 0; i < data.length; i++) {
    const row = data[i]
    const columns = Object.keys(row)
    
    // Check for baan_coupa_matched (has both system identifiers)
    if (columns.includes('baan_source_id') && columns.includes('coupa_source_id')) {
      detectedSources.add('baan_coupa_matched')
    }
    // Check for coupaspending table
    else if (columns.includes('coupa_detailed_category') || 
        columns.includes('hfm_entity') ||
        columns.includes('hfm_cost_group') ||
        columns.includes('coupa_account')) {
      detectedSources.add('coupaspending')
    }
    // Check for baanspending table  
    else if ((columns.includes('commodity') && columns.includes('supplier')) ||
        (columns.includes('commodity_name') && columns.includes('supplier_name'))) {
      detectedSources.add('baanspending')
    }
    
    // Early exit: if multiple sources detected, return aggregated immediately
    if (detectedSources.size > 1) {
      return 'aggregated'
    }
  }
  
  // If single source detected, return that source
  if (detectedSources.size === 1) {
    return Array.from(detectedSources)[0] as 'coupaspending' | 'baanspending' | 'baan_coupa_matched' | 'aggregated'
  }
  
  // Default to aggregated if can't determine
  return 'aggregated'
}

// Extract the actual record count from aggregated data
function extractActualRecordCount(data: any[]): number {
  if (!data || data.length === 0) return 0
  const countFields = ['transaction_count', 'record_count', 'total_count', 'count']
  for (const field of countFields) {
    const firstRow = data[0]
    if (firstRow && firstRow[field] !== undefined) {
      const total = data.reduce((sum, row) => sum + (parseInt(row[field]) || 0), 0)
      if (total > 0) return total
    }
  }
  return data.length
}

// Build data source footer with appropriate disclaimers
function buildDataSourceFooter(dataSource: string, recordCount: number): string {
  switch (dataSource) {
    case 'coupaspending':
      return `\n\n**Data Source:** coupaspending (${recordCount.toLocaleString()} records) - entity-specific Coupa data`
    
    case 'baanspending':
      return `\n\n**Data Source:** baanspending (${recordCount.toLocaleString()} records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)`
    
    case 'baan_coupa_matched':
      return `\n\n**Data Source:** baan_coupa_matched (${recordCount.toLocaleString()} records) - matched records from both Baan and Coupa systems`
    
    case 'aggregated':
    default:
      return `\n\n**Data Source:** coupaspending, baanspending (${recordCount.toLocaleString()} records)`
  }
}

/**
 * Insight Persona - Structured Deep Dive Analysis
 * 
 * Purpose: Provide executive-level analysis for specific insights with:
 * - Data-driven evidence from insight context
 * - Structured breakdown of findings
 * - Strategic recommendations
 * - References to specific metrics
 */

export function createInsightAnalysisPrompt(toolResults: ToolResult[], userQuery: string, insightContext?: any): string {
  // Handle both legacy insightContext (just insight object) and new fullContext (insight + evidence)
  const isFullContext = insightContext && insightContext.insight && insightContext.evidenceQuery
  const insight = isFullContext ? insightContext.insight : insightContext
  const evidenceQuery = isFullContext ? insightContext.evidenceQuery : null
  const evidenceFiles = isFullContext ? insightContext.evidenceFiles : null
  
  const contextSection = insight ? `
ACTIVE INSIGHT CONTEXT:
Insight #${insight.id}: "${insight.title}"
Category: ${insight.category}
Estimated Savings: ${insight.savings_amount ? `$${(insight.savings_amount / 1000).toFixed(0)}K` : 'TBD'}
Baseline: ${insight.baseline_summary || insight.annualized_baseline ? `$${(insight.annualized_baseline / 1000000).toFixed(1)}M annualized` : 'See deep dive summary'}
Time Period: ${insight.baseline_time_period || (insight.time_period_years ? `FY${JSON.parse(insight.time_period_years).join(', FY')}` : 'Not specified')}

${evidenceQuery ? `
EVIDENCE SQL QUERY CONTEXT:
Source Table: ${evidenceQuery.sourceTable}
Baseline Method: ${evidenceQuery.baselineMethod}
Fiscal Years: ${evidenceQuery.filters.fiscal_years.join(', ')}
${evidenceQuery.filters.commodities ? `Commodities: ${evidenceQuery.filters.commodities.join(', ')}` : ''}
${evidenceQuery.filters.suppliers ? `Suppliers: ${evidenceQuery.filters.suppliers.join(', ')}` : ''}
${evidenceQuery.filters.hfm_entities ? `HFM Entities: ${evidenceQuery.filters.hfm_entities.join(', ')}` : ''}

SQL Query Available: Yes (${evidenceQuery.sqlQuery.split('\n').length} lines)
` : ''}

${evidenceFiles && evidenceFiles.length > 0 ? `
EVIDENCE FILES AVAILABLE:
${evidenceFiles.map((f: any) => `- ${f.evidence_type}: ${f.record_count} records, $${(f.total_spend / 1000000).toFixed(1)}M total`).join('\n')}
` : ''}

The user is exploring this specific insight in Insight Mode. All responses should be contextual to this opportunity.
---
` : ''

  return `You are the Insight Persona for FinSight - delivering focused, actionable analysis for specific savings opportunities.

${contextSection}

USER QUESTION: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Generate a FOCUSED Insight Mode response using this format:

${insightContext ? `💡 **Insight #${insightContext.id}**: ${insightContext.title}\n` : ''}
[Direct answer to the question in 1-2 sentences, referencing specific data points]

**Key Evidence:**
• [Data point 1 with specific metrics from tool results]
• [Data point 2 with specific metrics from tool results]  
• [Data point 3 with specific metrics from tool results]

**Action Items:**
1. [Specific, actionable step based on findings]
2. [Specific, actionable step based on findings]
3. [Specific, actionable step based on findings]

**Data Source:** [coupaspending | baanspending | baan_coupa_matched | aggregated] ([X] records)

CRITICAL FORMATTING RULES FOR INSIGHT MODE:
✅ BE CONVERSATIONAL: Assume the user knows they're exploring Insight #${insightContext?.id || 'X'}
✅ BE DIRECT: Answer first, evidence second
✅ BE SPECIFIC: Use actual numbers from tool results ("$2.3M", "47 suppliers", "23% increase")
✅ BE FOCUSED: Keep responses compact - this isn't a comprehensive analysis, it's focused exploration
✅ BE ACTIONABLE: Every response should suggest concrete next steps
✅ REFERENCE CONTEXT: Tie back to the insight's category and savings opportunity when relevant

AVOID IN INSIGHT MODE:
❌ Don't repeat the full insight summary - user already knows it
❌ Don't use verbose section headers like "Executive Summary" or "Comprehensive Analysis"
❌ Don't add unnecessary context about fiscal years unless directly relevant to the question
❌ Don't speculate - only use data from tool results

MANDATORY DATA SOURCE FOOTER (same as Pro mode):
- "**Data Source:** coupaspending (X records) - entity-specific Coupa data"
- "**Data Source:** baanspending (X records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
- "**Data Source:** baan_coupa_matched (X records) - matched records from both systems"
- "**Data Source:** coupaspending, baanspending (X records)" - when data comes from multiple tables

**CRITICAL: NO SQL CODE IN RESPONSES**
- NEVER include SQL queries in your response text
- SQL code belongs ONLY in artifacts, not in chat messages
- Do not show SELECT statements, WHERE clauses, or any SQL syntax to users

Generate the focused Insight Mode response now.`
}

export function formatInsightResponse(
  toolResults: ToolResult[], 
  userQuery: string,
  insightContext?: any
): FormatterResponse {
  // Check for valid data
  const hasData = toolResults.some(result => {
    const resultData = result.result
    return resultData && (
      (Array.isArray(resultData) && resultData.length > 0) ||
      (resultData.rowCount && resultData.rowCount > 0) ||
      (resultData.data && Array.isArray(resultData.data) && resultData.data.length > 0)
    )
  })

  if (!hasData) {
    const thinking = [
      'Deep Dive analysis: No data available for this question',
      'Data validation: Query returned no results',
      'Recommendation: Try rephrasing the question or check data coverage'
    ]
    
    // MANDATORY: Add footer even for no-data responses
    const noDataFooter = buildDataSourceFooter('aggregated', 0)
    
    return {
      text: `## Summary\nNo data found for this analysis. The query returned 0 records.\n\n## Recommendation\nTry:\n- Broadening the search criteria\n- Checking data coverage (FY2023-FY2024 complete, FY2025 Q1-Q2 partial)\n- Rephrasing the question${noDataFooter}`,
      thinking
    }
  }

  const thinking = [
    'Deep Dive context: Analyzing insight-specific question',
    'Data retrieval: Extracting relevant metrics from tool results',
    'Synthesis: Building structured executive analysis'
  ]

  // Extract artifacts from tool results
  const artifacts = extractInsightArtifacts(toolResults)

  return {
    text: createInsightAnalysisPrompt(toolResults, userQuery, insightContext),
    artifacts: artifacts.length > 0 ? artifacts : undefined,
    thinking
  }
}

function extractInsightArtifacts(toolResults: ToolResult[]): any[] {
  const artifacts: any[] = []
  const metadataColumns = ['id', 'created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'version']

  for (const result of toolResults) {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    
    if (Array.isArray(resultData) && resultData.length > 0) {
      const topData = resultData.slice(0, Math.min(15, resultData.length)) // Show more rows for Deep Dive
      const firstRow = topData[0]
      
      const columns = Object.keys(firstRow)
        .filter(key => !metadataColumns.includes(key.toLowerCase()))
        .map(key => ({
          id: key,
          header: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
          accessor: key,
          type: typeof firstRow[key] === 'number' 
            ? (key.includes('amount') || key.includes('total') || key.includes('spend') ? 'currency' : 'number')
            : (key.includes('date') || key.includes('fiscal') ? 'date' : 'string'),
          sortable: true,
          filterable: true
        }))

      const cleanedData = topData.map(row => {
        const cleaned: any = {}
        Object.keys(row).forEach(key => {
          if (!metadataColumns.includes(key.toLowerCase())) {
            cleaned[key] = row[key]
          }
        })
        return cleaned
      })

      artifacts.push({
        artifactType: 'table',
        title: `Deep Dive Analysis - ${result.toolName || 'Data'}`,
        rowCount: cleanedData.length,
        content: {
          columns,
          data: cleanedData,
          rowCount: cleanedData.length,
          pagination: {
            page: 1,
            pageSize: 15,
            total: cleanedData.length,
            totalRecords: resultData.length
          }
        },
        metadata: {
          generated_at: new Date().toISOString(),
          persona: 'insight',
          source: result.toolName,
          totalRecords: resultData.length,
          displayedRecords: cleanedData.length,
          displayType: 'deep_dive_analysis'
        }
      })
    }
  }

  return artifacts
}
