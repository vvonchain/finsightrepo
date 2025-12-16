import { ToolResult } from '@/lib/utils/number-validator'
import { ChatAutoSuggestionService } from '@/lib/services/chat-auto-suggestions'
import { HFMContextEnricher } from '@/lib/services/hfm-context-enricher'

export interface FormatterResponse {
  text: string
  artifacts?: any[]
  thinking?: string[]
}

export function formatHierarchyPath(
  hierarchyDimensions: Record<string, any>,
  separator: string = ' → '
): string {
  const hierarchyOrder = [
    'entity_name',
    'cost_group_name', 
    'account_name',
    'cost_center_name',
    'commodity_name',
    'supplier_name'
  ]
  
  const pathParts: string[] = []
  
  for (const key of hierarchyOrder) {
    const value = hierarchyDimensions[key]
    if (value && value !== null && value !== 'NULL' && value !== '' && value !== 'null') {
      pathParts.push(String(value))
    }
  }
  
  return pathParts.length > 0 ? pathParts.join(separator) : 'No hierarchy available'
}

function calculateDataCompleteness(data: any[]): number {
  if (!data || data.length === 0) return 0
  
  const excludeColumns = ['id', 'created_at', 'updated_at', 'deleted_at', 'embedding']
  const firstRow = data[0]
  const relevantKeys = Object.keys(firstRow).filter(key => 
    !excludeColumns.some(exc => key.toLowerCase().includes(exc.toLowerCase()))
  )
  
  if (relevantKeys.length === 0) return 0
  
  let filledFields = 0
  let totalFields = 0
  
  data.forEach(row => {
    relevantKeys.forEach(key => {
      totalFields++
      const value = row[key]
      if (value !== null && value !== undefined && value !== '' && value !== 'NULL') {
        filledFields++
      }
    })
  })
  
  return totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 0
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
function buildDataSourceFooter(dataSource: string, recordCount: number, detectedTables?: string[]): string {
  switch (dataSource) {
    case 'coupaspending':
      return `\n\n**Data Source:** coupaspending (${recordCount.toLocaleString()} records) - entity-specific Coupa data`
    
    case 'baanspending':
      return `\n\n**Data Source:** baanspending (${recordCount.toLocaleString()} records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)`
    
    case 'baan_coupa_matched':
      return `\n\n**Data Source:** baan_coupa_matched (${recordCount.toLocaleString()} records) - matched records from both Baan and Coupa systems`
    
    case 'aggregated':
    default:
      // Show actual table names if detected, otherwise show generic message
      if (detectedTables && detectedTables.length > 0) {
        return `\n\n**Data Source:** ${detectedTables.join(', ')} (${recordCount.toLocaleString()} records)`
      }
      return `\n\n**Data Source:** coupaspending, baanspending (${recordCount.toLocaleString()} records)`
  }
}

export async function createQuickAnswerPrompt(toolResults: ToolResult[], userQuery: string): Promise<string> {
  const allData: any[] = []
  toolResults.forEach(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    if (Array.isArray(resultData) && resultData.length > 0) {
      allData.push(...resultData)
    }
  })
  
  // HARD BLOCK: Prevent hallucinations when no data is available
  if (allData.length === 0) {
    return `CRITICAL: No data found in tool results. Respond with:

"📭 No data found matching your query.

This could be because:
• The entity, supplier, or filter doesn't exist in our dataset
• The time period has no records
• Query parameters need refinement

**Data coverage**: 2023-2024 complete, 2025 through Q2 only.

Try rephrasing your query or check entity/supplier names."

DO NOT generate any numbers, estimates, or fabricated data.`
  }
  
  const dataSource = detectDataSource(allData)
  const completeness = calculateDataCompleteness(allData)
  const recordCount = extractActualRecordCount(allData)
  
  let enrichmentContext = ''
  if (allData.length > 0) {
    try {
      const enrichment = await HFMContextEnricher.enrichToolResultsData(allData)
      
      enrichmentContext = `
[HFM HIERARCHY ENRICHMENT]:
${enrichment.hasHFMFields ? '✅ HFM hierarchy fields detected in data' : '❌ No HFM hierarchy fields found'}
${enrichment.hierarchyBreadcrumbs || 'No hierarchy breadcrumbs available'}
${enrichment.dataTier ? `Data Tier: ${enrichment.dataTier.tier} - ${enrichment.dataTier.description}` : ''}
${enrichment.spendClassifications && enrichment.spendClassifications.length > 0 
  ? `\nSpend Classifications:\n${enrichment.spendClassifications.map(sc => `  • ${sc.commodity}: ${sc.badge}`).join('\n')}` 
  : ''}
`
    } catch (error) {
      console.error('[Quick Formatter] Error enriching data:', error)
    }
  }
  
  return `USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

[DATA CONTEXT]:
- Data sourced from: ${dataSource}
- Record count: ${recordCount.toLocaleString()}
- Data completeness: ${completeness}%
${enrichmentContext}

**CRITICAL: NO SQL CODE IN RESPONSES**
- NEVER include SQL queries in your response text
- SQL code belongs ONLY in artifacts, not in chat messages
- Do not show SELECT statements, WHERE clauses, or any SQL syntax to users
- Focus on business insights and findings, not technical queries

FORMATTING INSTRUCTIONS:
1. Extract entities and numbers from tool results
2. Format as bullet points with this EXACT structure:
   📊 **[Metric Name]**: [Value]
   📍 [HFM Hierarchy Path if available]
   ✓ Data completeness: ${completeness}%
3. **FISCAL YEAR REQUIREMENT**: ALWAYS mention fiscal year when discussing spend/savings (e.g., "in fiscal 2024", "during 2023")
4. **CRITICAL: Include hierarchy breadcrumbs when available**: 
   - Format: "📍 Entity → Cost Group → Account → Cost Center: $Amount"
   - Example: "📍 LEAsheville → Manufacturing → Direct Labor → CC-2400: $125,000"
   - Use actual values from enrichment data above
5. **Add spend classification badges when available**:
   - Use the badges from enrichment: 🔵 Direct, 🟡 Indirect, 🟢 External Service
   - Format: "Category: [Commodity] (🔵 Direct)"
6. **Add data completeness indicator**: "✓ ${completeness}% complete data from ${dataSource}"
7. **Percentage usage**: Percentages are allowed in Quick Mode for data-heavy insights, but prefer dollar amounts when possible
8. Keep responses concise but ALWAYS add hierarchy context and data quality indicators
9. **DATA SOURCE FOOTER - MANDATORY AT END**: Every response MUST end with a data source footer:
   - If from coupaspending: "**Data Source:** coupaspending (X records) - entity-specific Coupa data"
   - If from baanspending: "**Data Source:** baanspending (X records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
   - If from baan_coupa_matched: "**Data Source:** baan_coupa_matched (X records) - matched records from both systems"
   - If aggregated: "**Data Source:** Aggregated from multiple sources (X records)"
   - Use ${dataSource} and ${recordCount.toLocaleString()} to populate this`
}

// Helper to check if tool results contain valid data
function hasValidData(toolResults: ToolResult[]): boolean {
  return toolResults.some(result => {
    const resultData = result.result
    return resultData && (
      // Check if result itself is a direct array with data
      (Array.isArray(resultData) && resultData.length > 0) ||
      // Check nested structures
      (resultData.rowCount && resultData.rowCount > 0) ||
      (resultData.data && Array.isArray(resultData.data) && resultData.data.length > 0) ||
      (result.data && Array.isArray(result.data) && result.data.length > 0)
    )
  })
}

// Extract entity name from query for better error messages
function extractEntityFromQuery(query: string): string | null {
  const patterns = [
    /(?:with|from|for|supplier|vendor)\s+([A-Z][A-Z0-9\s&.\-]+?)(?:\s|$)/i,
    /cost\s*center\s*(\d+)/i,
    /(LE[A-Za-z]+(?:Other|SVC)?)/i
  ]
  
  for (const pattern of patterns) {
    const match = query.match(pattern)
    if (match && match[1]) {
      return match[1].trim()
    }
  }
  return null
}

function extractQuickArtifacts(toolResults: ToolResult[]): any[] {
  const artifacts: any[] = []

  // Metadata columns to exclude from display
  const metadataColumns = ['id', 'created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'version']

  for (const result of toolResults) {
    // Extract actual data from tool results - prioritize result.data (Mastra format)
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    
    // Create concise table artifact (top 5 rows for quick view)
    if (Array.isArray(resultData) && resultData.length > 0) {
      const quickData = resultData.slice(0, Math.min(5, resultData.length))
      const firstRow = quickData[0]
      
      // Auto-generate columns from first row, excluding metadata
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

      // Filter out metadata columns from data
      const cleanedData = quickData.map(row => {
        const cleaned: any = {}
        Object.keys(row).forEach(key => {
          if (!metadataColumns.includes(key.toLowerCase())) {
            cleaned[key] = row[key]
          }
        })
        return cleaned
      })

      const dataSource = detectDataSource(resultData)
      const completeness = calculateDataCompleteness(resultData)
      
      artifacts.push({
        artifactType: 'table',
        title: `${result.toolName || 'Data'} Results`,
        rowCount: cleanedData.length,
        content: {
          columns,
          data: cleanedData,
          rowCount: cleanedData.length,
          pagination: {
            page: 1,
            pageSize: 5,
            total: cleanedData.length,
            totalRecords: resultData.length
          }
        },
        metadata: {
          generated_at: new Date().toISOString(),
          persona: 'quick',
          source: result.toolName,
          totalRecords: resultData.length,
          displayedRecords: cleanedData.length,
          displayType: 'quick_summary',
          dataSource: dataSource,
          dataCompleteness: `${completeness}%`,
          hierarchyAvailable: cleanedData.some((row: any) => 
            row.entity_name || row.cost_group_name || row.account_name
          )
        }
      })
    }
  }

  return artifacts
}

export async function formatQuickResponse(toolResults: ToolResult[], userQuery: string): Promise<FormatterResponse> {
  // Check for null/empty data first
  if (!hasValidData(toolResults)) {
    const entity = extractEntityFromQuery(userQuery)
    const entityMsg = entity ? ` for ${entity}` : ''
    
    // MANDATORY: Add footer even for no-data responses
    const noDataFooter = buildDataSourceFooter('aggregated', 0)
    
    return {
      text: `No data found${entityMsg}. Try broader search terms or different time range (2023-2024 complete, 2025 Q1-Q2).${noDataFooter}`
    }
  }
  
  // Detect schema/table listing queries
  const isSchemaQuery = toolResults.some(result => 
    result.data && Array.isArray(result.data) && 
    result.data.length > 0 && 
    result.data[0].table_name && 
    result.data[0].columns
  )
  
  if (isSchemaQuery) {
    // Format table summaries directly
    const tableData = toolResults.find(result => 
      result.data && Array.isArray(result.data) && result.data[0]?.table_name
    )
    
    if (tableData && tableData.data) {
      const tableDescriptions: Record<string, string> = {
        'baanspending': 'Procurement data from Baan ERP - supplier records, commodity classifications, and purchase details',
        'coupaspending': 'Financial data from Coupa system - cost center allocations, HFM entities, and FIM accounts',
        'procurement_to_pay': 'Combined P2P dataset joining Baan procurement with Coupa financial data (~86% Baan record match rate)',
        'supplier_performance_metrics': 'Supplier KPIs and performance metrics - quality scores, delivery times, and reliability data',
        'entity_relationships': 'Semantic relationship graph with pgvector embeddings for intelligent supplier-commodity connections'
      }
      
      let summary = "## Available Data Tables\n\n"
      
      tableData.data.forEach((table: any) => {
        const tableName = table.table_name
        const description = tableDescriptions[tableName] || 'Data table'
        const columnCount = table.column_count
        
        summary += `### ${tableName}\n`
        summary += `${description}\n\n`
        summary += `Columns (${columnCount} total):\n`
        
        // Group columns by category for better readability
        const keyColumns: string[] = []
        const metricColumns: string[] = []
        const otherColumns: string[] = []
        
        table.columns.forEach((col: any) => {
          const colName = col.column
          const colInfo = `\`${colName}\` (${col.type})`
          
          if (colName.includes('id') || colName.includes('name') || colName.includes('date') || colName === 'supplier' || colName === 'commodity') {
            keyColumns.push(colInfo)
          } else if (colName.includes('amount') || colName.includes('total') || colName.includes('qty') || colName.includes('score')) {
            metricColumns.push(colInfo)
          } else {
            otherColumns.push(colInfo)
          }
        })
        
        if (keyColumns.length > 0) {
          summary += `• Key Fields: ${keyColumns.join(', ')}\n`
        }
        if (metricColumns.length > 0) {
          summary += `• Metrics: ${metricColumns.join(', ')}\n`
        }
        if (otherColumns.length > 0) {
          summary += `• Other: ${otherColumns.join(', ')}\n`
        }
        
        summary += '\n'
      })
      
      summary += "\nData Sources\n- PostgreSQL information_schema (table metadata)\n"
      
      return {
        text: summary,
        artifacts: undefined,
        thinking: undefined,
      }
    }
  }
  
  // Extract data source info for footer
  const allData: any[] = []
  toolResults.forEach(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    if (Array.isArray(resultData) && resultData.length > 0) {
      allData.push(...resultData)
    }
  })
  const dataSource = detectDataSource(allData)
  const recordCount = extractActualRecordCount(allData)

  // Quick mode: NO artifacts, text-only responses for speed
  const baseText = await createQuickAnswerPrompt(toolResults, userQuery)
  
  // Generate drill-down suggestions if insight is referenced
  const suggestions = await ChatAutoSuggestionService.generateSuggestionsForMessage(userQuery)
  const suggestionsMarkdown = ChatAutoSuggestionService.formatSuggestionsAsMarkdown(suggestions)
  
  // MANDATORY: Append data source footer programmatically
  const dataSourceFooter = buildDataSourceFooter(dataSource, recordCount)

  return {
    text: baseText + suggestionsMarkdown + dataSourceFooter,
    artifacts: undefined,
    thinking: undefined,
  }
}
