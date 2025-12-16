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
 * Deep Dive Persona - Executive Narrative Analysis
 * 
 * Purpose: Provide comprehensive executive-level analysis without SQL or data artifacts
 * - Flowing executive narrative
 * - Business implications and strategic recommendations
 * - No SQL code, no data tables
 * - Uses insight context (executive_summary, recommendations, deep_dive_questions)
 */

export function createDeepDivePrompt(toolResults: ToolResult[], userQuery: string, insightContext?: any): string {
  const contextSection = insightContext ? `
INSIGHT CONTEXT:
Title: ${insightContext.title}
Category: ${insightContext.category}
Savings Opportunity: ${insightContext.savings_amount ? `$${(insightContext.savings_amount / 1000000).toFixed(1)}M` : 'TBD'}

Executive Summary:
${insightContext.executive_summary || 'Strategic analysis of procurement data to identify optimization opportunities.'}

${insightContext.recommendations ? `
Strategic Recommendations:
${JSON.stringify(insightContext.recommendations, null, 2)}
` : ''}

${insightContext.deep_dive_questions ? `
Deep Dive Questions:
${JSON.stringify(insightContext.deep_dive_questions, null, 2)}
` : ''}

${insightContext.assumptions ? `
Key Assumptions:
${JSON.stringify(insightContext.assumptions, null, 2)}
` : ''}

---
` : ''

  return `You are the Deep Dive persona for FinSight - delivering comprehensive executive-level narratives for strategic decision-making.

${contextSection}

USER QUESTION: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Generate a comprehensive executive narrative using this EXACT format:

## Executive Summary
[2-3 paragraphs providing strategic context, key findings, and business impact. Connect the analysis to broader business objectives and strategic priorities. Use professional C-suite language.]

---

## Key Findings
[3-5 paragraphs examining the most critical insights from the data analysis. Each finding should:
- State the observation with specific metrics
- Explain the business context and implications
- Connect to strategic objectives
- Use flowing narrative style, not bullet points]

---

## Strategic Recommendations
[3-5 paragraphs detailing actionable recommendations. Each recommendation should:
- Describe the recommended action
- Explain the expected business impact
- Outline implementation considerations
- Specify timeline and resource requirements
- Use flowing narrative style, not bullet points]

---

## Business Impact Analysis
[2-3 paragraphs analyzing the financial and operational impact:
- Quantify expected benefits (savings, efficiency gains, risk reduction)
- Identify key success factors and dependencies
- Assess implementation risks and mitigation strategies
- Provide ROI or payback period estimates where data supports it]

---

## Next Steps
[2-3 paragraphs outlining immediate and longer-term actions:
- 30-day quick wins and tactical actions
- 90-day strategic initiatives
- Ongoing monitoring and optimization opportunities
- Use flowing narrative style, not bullet points]

---

## Data Coverage
**Analysis Period**: [Specify time range from tool results]
**Data Sources**: [List exact tables analyzed - MUST specify: coupaspending, baanspending, baan_coupa_matched, or aggregated]
**Record Coverage**: [Number of records analyzed]

**MANDATORY DATA SOURCE FOOTER**:
Every response MUST end with one of these data source statements:
- "**Data Source:** coupaspending (X records) - entity-specific Coupa data"
- "**Data Source:** baanspending (X records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
- "**Data Source:** baan_coupa_matched (X records) - matched records from both systems"
- "**Data Source:** coupaspending, baanspending (X records)" - when data comes from multiple tables

When using baanspending, ALWAYS include the full disclaimer about representing all Asheville entities combined.

CRITICAL FORMATTING RULES:
1. **NO SQL CODE** - Never include SQL queries or code blocks
2. **NO DATA TABLES** - Never include raw data tables or datasets
3. **NO BULLET POINTS** - Use flowing narrative paragraphs only
4. **EXECUTIVE LANGUAGE** - Professional C-suite communication style
5. **SPECIFIC METRICS** - Use precise numbers: "$2.3M", "47 records", "23% increase"
6. **BUSINESS CONTEXT** - Always connect data insights to business implications
7. **ACTIONABLE INSIGHTS** - Focus on what executives should do, not just what the data shows
8. **EVIDENCE-BASED** - All claims must trace to tool results data
9. **NO SPECULATION** - Only data-driven conclusions
10. **MARKDOWN FORMATTING** - Use ## for headers, **bold** for emphasis, --- for dividers

NUMBER INTEGRITY:
- Use ONLY numbers from [TOOL RESULTS] - never estimate without basis
- Show calculations when deriving insights: "Based on $7.6M total spend, a 3% reduction equals $228K"
- Flag assumptions explicitly: "Assuming current market rates, this represents..."
- If data is insufficient, state the gap clearly

NEUTRAL PROFESSIONAL LANGUAGE:
- Avoid hyperbole: NO "alarming", "crisis", "extreme", "shocking"
- Use facts: "89% spend concentration" instead of "alarming concentration"
- Be direct: "$4.9M single-supplier exposure" instead of "dangerous dependency"

TEMPORAL CONTEXT (ALWAYS INCLUDE YEAR):
- Use "FY2024 Q4" not "Q4"
- Show comparisons: "FY2024: $16M vs FY2023: $13M (+20%)"
- Specify periods: "During FY2024 Q1-Q4 period..."

Generate the comprehensive Deep Dive executive narrative now. Remember: flowing paragraphs only, no bullets, no SQL, no tables.`
}

function hasValidData(toolResults: ToolResult[]): boolean {
  return toolResults.some(result => {
    const resultData = result.result
    return resultData && (
      (Array.isArray(resultData) && resultData.length > 0) ||
      (resultData.rowCount && resultData.rowCount > 0) ||
      (resultData.data && Array.isArray(resultData.data) && resultData.data.length > 0) ||
      (result.data && Array.isArray(result.data) && result.data.length > 0)
    )
  })
}

export function formatDeepDiveResponse(
  toolResults: ToolResult[], 
  userQuery: string,
  insightContext?: any
): FormatterResponse {
  // Check for valid data
  if (!hasValidData(toolResults)) {
    const thinking = [
      'Deep Dive analysis: No data available for this question',
      'Query execution: No results returned',
      'Recommendation: Provide broader search criteria or check data coverage'
    ]
    
    // MANDATORY: Add footer even for no-data responses
    const noDataFooter = buildDataSourceFooter('aggregated', 0)
    
    const noDataResponse = insightContext 
      ? `## Executive Summary

While we have insight context for "${insightContext.title}", the specific query returned no data results. This may indicate that the question requires refinement or broader search criteria.

## Recommendation

Consider rephrasing your question or expanding the search scope. The available data covers FY2023-FY2024 complete fiscal years, with partial FY2025 data (Q1-Q2).

## Insight Context

**Title**: ${insightContext.title}
**Category**: ${insightContext.category}
**Opportunity**: ${insightContext.savings_amount ? `$${(insightContext.savings_amount / 1000000).toFixed(1)}M` : 'TBD'}

${insightContext.executive_summary || ''}${noDataFooter}`
      : `## Executive Summary

The analysis query returned no data results. This typically occurs when the search criteria are too specific or the requested data is outside the available coverage period.

## Recommendation

Consider broadening the search criteria or adjusting the time range. Our data covers FY2023-FY2024 complete fiscal years, with partial FY2025 data available through Q2.${noDataFooter}`
    
    return {
      text: noDataResponse,
      thinking
    }
  }

  const thinking = [
    'Deep Dive mode: Generating comprehensive executive narrative',
    'Context integration: Incorporating insight executive summary and recommendations',
    'Narrative synthesis: Building flowing analysis without artifacts'
  ]

  // CRITICAL: No artifacts for Deep Dive persona
  // Deep Dive returns pure executive narrative without SQL or data tables
  
  return {
    text: createDeepDivePrompt(toolResults, userQuery, insightContext),
    artifacts: undefined, // Explicitly no artifacts
    thinking
  }
}
