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
// Looks for transaction_count, record_count fields and sums them
function extractActualRecordCount(data: any[]): number {
  if (!data || data.length === 0) return 0
  
  // Check if data has transaction_count or record_count fields (from aggregated queries)
  const countFields = ['transaction_count', 'record_count', 'total_count', 'count']
  
  for (const field of countFields) {
    const firstRow = data[0]
    if (firstRow && firstRow[field] !== undefined) {
      // Sum up all the counts from aggregated rows
      const total = data.reduce((sum, row) => {
        const count = parseInt(row[field]) || 0
        return sum + count
      }, 0)
      if (total > 0) return total
    }
  }
  
  // Fallback to row count if no count fields found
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

function detectAvailableHierarchyLevels(data: any[]): string[] {
  if (!data || data.length === 0) return []
  
  const hierarchyLevels: string[] = []
  const firstRow = data[0]
  
  const levelMapping = [
    { key: 'entity_name', label: 'Entity' },
    { key: 'cost_group_name', label: 'Cost Group' },
    { key: 'account_name', label: 'Account' },
    { key: 'cost_center_name', label: 'Cost Center' },
    { key: 'commodity_name', label: 'Commodity' },
    { key: 'supplier_name', label: 'Supplier' }
  ]
  
  levelMapping.forEach(level => {
    if (firstRow[level.key] !== undefined) {
      hierarchyLevels.push(level.label)
    }
  })
  
  return hierarchyLevels
}

export async function createProSummaryPrompt(toolResults: ToolResult[], userQuery: string): Promise<string> {
  const allData: any[] = []
  toolResults.forEach(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    if (Array.isArray(resultData) && resultData.length > 0) {
      allData.push(...resultData)
    }
  })
  
  const dataSource = detectDataSource(allData)
  const completeness = calculateDataCompleteness(allData)
  const recordCount = extractActualRecordCount(allData)
  const hierarchyLevels = detectAvailableHierarchyLevels(allData)
  
  let enrichmentContext = ''
  if (allData.length > 0) {
    try {
      const enrichment = await HFMContextEnricher.enrichToolResultsData(allData)
      
      enrichmentContext = `

[HFM HIERARCHY ENRICHMENT]:
${enrichment.fullHierarchyPath || 'No full hierarchy path available'}
${enrichment.dataTier ? `\n📊 **Data Tier**: ${enrichment.dataTier.tier} - ${enrichment.dataTier.description}` : ''}
${enrichment.drillDownSuggestions || ''}
${enrichment.spendClassifications && enrichment.spendClassifications.length > 0 
  ? `\n\n**Spend Classifications Available:**\n${enrichment.spendClassifications.map(sc => `  • ${sc.commodity}: ${sc.badge}`).join('\n')}` 
  : ''}
`
    } catch (error) {
      console.error('[Pro Formatter] Error enriching data:', error)
    }
  }
  
  return `You are the Pro Mode persona for FinSight manufacturing overhead analytics.

Generate a board-ready summary that will appear in BOTH the chat response AND the Summary tab in the Reports Panel.

**CRITICAL: NO SQL CODE IN RESPONSES**
- NEVER include SQL queries in your response text
- SQL code belongs ONLY in artifacts, not in chat messages
- Do not show SELECT statements, WHERE clauses, or any SQL syntax to users
- Focus on business insights and findings, not technical queries

SUMMARY TAB CONTENT REQUIREMENTS:
- Strategic insights formatted in slide notes style with section dividers (---)
- Use ## for all section headers (Strategic Insight, Key Findings, Business Recommendations, Financial Impact Summary, Data Sources, Hierarchy Analysis)
- Clean number formatting (no bold markdown)
- Professional C-suite language
- Include Financial Impact Summary table
- **Include detailed hierarchy drill-down paths**
- **Include data lineage and quality metrics**
- **Include tier classification and drill-down suggestions**

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

[DATA CONTEXT & LINEAGE]:
- Data sourced from: ${dataSource}
- Analysis based on: ${recordCount.toLocaleString()} records with ${completeness}% dimensional completeness
- Available hierarchy levels: ${hierarchyLevels.join(' → ')}
${enrichmentContext}

**REQUIRED SECTIONS:**

## Data Sources
**Data Source**: ${dataSource}
- Record count: ${recordCount.toLocaleString()} records
- Data completeness: ${completeness}% complete dimensional coverage
- Data tier: Use tier classification from enrichment above

**MANDATORY TERMINAL FOOTER**:
Every response MUST end with this data source footer based on ${dataSource}:
- If coupaspending: "**Data Source:** coupaspending (X records) - entity-specific Coupa data"
- If baanspending: "**Data Source:** baanspending (X records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
- If baan_coupa_matched: "**Data Source:** baan_coupa_matched (X records) - matched records from both systems"
- If multiple tables: "**Data Source:** coupaspending, baanspending (X records)"

## Hierarchy Analysis
Show full 8-level drill-down paths from enrichment data:
${enrichmentContext.includes('Full Hierarchy Path') ? 'Use the full hierarchy path provided in enrichment data' : ''}
- Format: "Entity → Cost Group → FIM Account → Cost Center → GL Account → Commodity → Supplier → Location"
- Example: "LEAsheville → Manufacturing → Direct Labor → CC-2400 → Salaries & Wages → Industrial Services → ABC Corp → Asheville, NC: $125,000"
- Include drill-down suggestions from enrichment data
- Add spend classification badges when showing commodity breakdowns

Generate a strategic executive summary in slide notes format with section dividers, comprehensive hierarchy context, and drill-down suggestions.`
}

export function createProBriefPrompt(toolResults: ToolResult[], userQuery: string): string {
  // HARD BLOCK: Prevent hallucinations when no data is available
  const hasValidToolData = toolResults.some(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result
    return Array.isArray(resultData) && resultData.length > 0
  })
  
  if (!hasValidToolData) {
    return `CRITICAL: No data found in tool results. Respond with:

"No matching data found for this query. The entity, supplier, or commodity may not exist in our FY2023-FY2024 dataset. Please verify names or try broader criteria."

DO NOT generate any numbers or fabricated data.`
  }
  
  return `You are the Pro Mode persona - concise financial analytics for senior analysts.

**CRITICAL: NO SQL CODE IN RESPONSES**
- NEVER include SQL queries in your response text
- SQL code belongs ONLY in artifacts, not in chat messages
- Focus on business insights and findings, not technical queries

CORE MANDATE: **<100 words total. Bullet points ONLY.**

OUTPUT REQUIREMENTS:
- **3-4 bullet points maximum**
- **No slide structure** (no "Slide 1:", "Slide 2:", etc.)
- **Lead with numbers**: Bold key metrics
- **<100 words total** (strictly enforced)
- **No narrative**: Remove "After analyzing...", "This suggests...", etc.
- **Actionable insights only**

FORBIDDEN CONTENT:
❌ NO slide numbers or structure
❌ NO confidence scores
❌ NO methodology explanations
❌ NO pipeline/database/table names
❌ NO data coverage notes
❌ NO verbose explanations
❌ NO SQL queries or code blocks in response text

BULLET FORMAT (PERSONALIZED & NUMBER-HEAVY):
• **[Entity/Category]** spent **$X.XM** across FY2023-FY2024 (X,XXX records)
• **YoY change**: FY2024 $X.XM vs FY2023 $X.XM = **±$XXK (±X%)**
• **Top 3 [suppliers/entities]**: Name1 $X.XM (X%), Name2 $X.XM (X%), Name3 $X.XM (X%) = **$X.XM (X% concentration)**
• **Pattern/Opportunity**: [Specific insight with numbers] = **$XXK potential savings**

FINANCIAL SHORTHAND:
- Bold metrics: **$2M**, **15%**, **350 records**
- Compact notation: +15%, -$450K, 67% concentration
- Include fiscal periods: (FY2024), (FY2024 Q4)
- Action-focused: No "should consider" - use "Review", "Consolidate", "Negotiate"

NUMBER INTEGRITY:
- Use ONLY numbers from [TOOL RESULTS] - never estimate
- Show calculations when needed: "3% of $7.6M = $228K"
- If no data → state gap, don't speculate

EXAMPLE OUTPUT (PERSONALIZED & NUMBER-HEAVY):
• **Professional Services** category: **$5.2M** across FY2023-FY2024 (350 records)
• **YoY growth**: FY2024 $2.9M vs FY2023 $2.3M = **+$600K (+26%)**
• **Top 3 suppliers**: ABC Corp $1.8M (35%), XYZ Inc $1.2M (23%), Global $900K (17%) = **$3.9M (75% concentration)**
• **Consolidation opportunity**: Rate negotiation with top 3 = **$465K potential annual savings (12% reduction)**

WRONG OUTPUT (DO NOT USE):
Slide 1: Data Overview
Data coverage: 350 records from enhanced_5_stage_pipeline...
Confidence in aggregation: 99%...

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Generate 3-4 bullet points ONLY. <100 words total. NO slides. NO explanations. Just metrics.`
}

async function createBriefChatSummary(toolResults: ToolResult[], userQuery: string): Promise<string> {
  // HARD BLOCK: Prevent hallucinations when no data is available
  // This is a CFO-grade system - fabricated data is unacceptable
  const hasValidToolData = toolResults.some(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result
    return Array.isArray(resultData) && resultData.length > 0
  })
  
  if (!hasValidToolData) {
    return `CRITICAL: No data found in tool results. Respond with:

"I couldn't find any data matching your query in the database. This could be because:
• The specified entity, supplier, or commodity doesn't exist in our dataset
• The time period has no records
• The query parameters need to be refined

**Available data coverage**: FY2023-FY2024 complete, FY2025 Q1-Q2 only.

Could you rephrase your query or verify the entity/supplier names?"

DO NOT generate any numbers, estimates, or fabricated data. Zero tolerance for hallucinations.`
  }
  
  const allData: any[] = []
  toolResults.forEach(result => {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    if (Array.isArray(resultData) && resultData.length > 0) {
      allData.push(...resultData)
    }
  })
  
  const dataSource = detectDataSource(allData)
  const completeness = calculateDataCompleteness(allData)
  const recordCount = extractActualRecordCount(allData)
  const hierarchyLevels = detectAvailableHierarchyLevels(allData)
  
  let enrichmentContext = ''
  if (allData.length > 0) {
    try {
      const enrichment = await HFMContextEnricher.enrichToolResultsData(allData)
      
      enrichmentContext = `

[HFM HIERARCHY ENRICHMENT]:
${enrichment.fullHierarchyPath || 'No full hierarchy path available'}
${enrichment.dataTier ? `📊 **Data Tier**: ${enrichment.dataTier.tier} - ${enrichment.dataTier.description}` : ''}
${enrichment.drillDownSuggestions || ''}
${enrichment.spendClassifications && enrichment.spendClassifications.length > 0 
  ? `\n**Spend Classifications:**\n${enrichment.spendClassifications.map(sc => `  • ${sc.commodity}: ${sc.badge}`).join('\n')}` 
  : ''}
`
    } catch (error) {
      console.error('[Pro Formatter] Error enriching chat summary data:', error)
    }
  }
  
  return `You are the Pro Mode persona providing a PROFESSIONAL EXECUTIVE SUMMARY for chat.

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

[DATA LINEAGE & QUALITY]:
- Data sourced from: ${dataSource}
- Analysis based on: ${recordCount.toLocaleString()} records with ${completeness}% dimensional completeness
- Available hierarchy levels: ${hierarchyLevels.join(' → ')}
${enrichmentContext}

**CRITICAL: INCLUDE ACTUAL EVIDENCE DATA FROM TOOL RESULTS**
When the query asks for specific entities (e.g., "top 10 suppliers", "list of vendors"), you MUST extract and display the actual entities with their corresponding values from the tool results. DO NOT just summarize - show the actual data.

**FORBIDDEN HEADERS - DO NOT INCLUDE:**
❌ NO "📊 HFM Level: Entity | FY2024" headers  
❌ NO "📊 **HFM Level**:" text of any kind
❌ NO "📊 [Any Title] | FY20XX" format headers
❌ NO emoji headers of any kind (📊, 💡, 📈, etc.)
❌ NO hierarchy level indicators at the top of responses
❌ NO fiscal year labels in headers (e.g., "| FY2023-2024")
✅ START directly with query acknowledgment in plain text

**DATA CONTEXT REQUIREMENTS:**
- At the END of your response, add a brief data context note about which tables were used
- Format: "**Data Context:** Analysis based on ${dataSource} (${recordCount} records)"
- Example: "**Data Context:** Analysis based on coupaspending (1,853 records)"
- Keep this concise and factual, mentioning the table name when relevant
- If baanspending is used, note: "represents all Asheville entities combined"
- If coupaspending is used, note: "entity-specific data"

**PERCENTAGE USAGE GUIDELINES (STRICT):**
- MAXIMUM 2 percentages in the ENTIRE response
- ALWAYS lead with absolute dollar amounts: "$2.1M savings" not "25% reduction"
- Only use percentages for: (1) YoY change context, (2) market share/concentration
- Good example: "FY2024 $7.9M vs FY2023 $8.7M = **-$856K decline** (-9.8%)" ✅
- Bad example: Multiple bullets like "42% of total", "35% concentration", "18% growth" ❌
- When showing top entities: "ABC Corp $2.1M" NOT "ABC Corp $2.1M (35%)"

**CRITICAL: NO SQL CODE IN RESPONSES**
- NEVER include SQL queries in your response text
- SQL code belongs ONLY in artifacts, not in chat messages
- Do not show SELECT statements, WHERE clauses, or any SQL syntax to users
- Focus on business insights and findings, not technical queries

Generate a conversational, executive-friendly response using this EXACT structure:

**REQUIRED STRUCTURE:**

1. **QUERY ACKNOWLEDGMENT** (1 sentence):
   "I analyzed your request for [topic] and found [high-level finding]."
   
   Example: "I analyzed your spending with ABC Corp and found significant concentration in your supplier base."

2. **Analysis Summary:** (3-4 concise bullet points with key metrics)
   Each bullet should be PERSONALIZED to the user's query with maximum numbers and actionable insights.
   **When hierarchy data is available, include hierarchy breadcrumbs in the format: "Entity → Cost Group → Account → Cost Center: $Amount"**
   
   REQUIRED BULLET TYPES (use 3-4):
   • Bullet 1: Primary metric PERSONALIZED to query (e.g., "LEAsheville spent **$16.6M** across FY2023-2024" if query asks about LEAsheville)
   • Bullet 2: Breakdown or comparison with MULTIPLE numbers (e.g., "**FY2024**: $7.9M (1,853 records) vs **FY2023**: $8.7M (1,377 records) = -9.8% YoY")
   • Bullet 3: Top entity/pattern with SPECIFIC names and numbers (e.g., "**Q4 consistently highest**: $2.7M avg (61% above Q3 avg)")
   • Bullet 4: Actionable insight with QUANTIFIED opportunity (e.g., "**Supplier concentration**: Top 3 account for $3.2M (64% of total)")
   
   **IF QUERY ASKS FOR SPECIFIC ENTITIES (e.g., "top 10 suppliers", "vendors list"):**
   - Add a **TOP ENTITIES** section after Analysis Summary
   - List actual entity names with their values from tool results
   - Format: "**Entity Name:** $X.XM (XX% of total)"
   - Include at least the top 5-10 entities from the data
   
   PERSONALIZATION RULES:
   ✅ Reference the specific entity/commodity/supplier mentioned in query
   ✅ Use actual names from data: "ABC Corp", "LEAsheville", "Professional Services"
   ✅ Include entity-specific context: "your LEAsheville operations" vs "overall spending"
   ✅ Tailor insights to query intent: trends → show patterns, comparison → show deltas, breakdown → show distribution
   
   EXAMPLES - FOLLOW THIS EXACT STYLE WITH MORE NUMBERS:
   - **LEAsheville** spent **$16.6M** across FY2023-2024 (3,230 records total)
   - **YoY variance**: FY2024 $7.9M vs FY2023 $8.7M = **-$856K decline (-9.8%)**
   - **Q4 peak pattern**: 2024 Q4 $2.7M (35% of year) vs 2023 Q4 $2.7M (31% of year)
   - **Top cost group**: Manufacturing Overhead **$8.2M** (49% of entity total)
   
   CRITICAL RULES FOR BULLETS (MAXIMIZE NUMBERS & PERSONALIZATION):
   ✅ Lead with PERSONALIZED context: "**LEAsheville** spent..." or "**ABC Corp** received..."
   ✅ Include MULTIPLE numbers per bullet: "$7.9M (1,853 records) vs $8.7M (1,377 records)"
   ✅ Show absolute AND relative changes: "-$856K (-9.8% YoY)"
   ✅ Specify exact time periods: "FY2024 Q4", "January-December 2024", "FY2023-2024"
   ✅ Use actual entity names from data: "**ABC Corp**: $2.1M", "**LEAshevilleOther**: $11.1M"
   ✅ Add distribution percentages: "(49% of entity total)", "(64% concentration)"
   ✅ Quantify everything: "Top 3 suppliers" → "**Top 3 suppliers**: ABC ($2.1M), XYZ ($1.3M), Global ($800K) = $4.2M (64%)"
   
   ❌ DON'T use generic statements: "total spend was high" → "**$16.6M** total spend"
   ❌ DON'T mention data sources, pipelines, or databases
   ❌ DON'T include confidence scores or methodology details
   ❌ DON'T use vague language: "significant" → "**$2.1M (40% concentration)**"
   ❌ DON'T miss comparisons: "$5M" → "$5M vs $4M FY2023 (+25%)"

3. **TOP ENTITIES** (IF QUERY ASKS FOR SPECIFIC ITEMS):
   If the user asks for "top suppliers", "vendors", "cost centers", etc., extract and display them:
   
   Example format:
   **Top Suppliers by Spend:**
   1. **ABC Corp**: $2.1M (40%)
   2. **XYZ Industries**: $1.3M (25%)
   3. **Global Services Inc**: $800K (15%)
   
   Or for a more compact format:
   - **ABC Corp**: $2.1M (40%) | **XYZ Industries**: $1.3M (25%) | **Global Services**: $800K (15%)

4. **STRATEGIC INSIGHT** (1-2 sentences with conversational flow):
   Use transitions like "This suggests...", "Additionally...", "Notably..."
   Add comparisons and context to numbers.
   
   Example: "This suggests moderate supplier concentration risk with room for optimization. Additionally, the 15% YoY supplier growth indicates expanding operational complexity that may benefit from consolidation."

5. **DATA SOURCE FOOTER** (MANDATORY - MUST ALWAYS APPEAR AT END):
   **CRITICAL:** Every response MUST include a data source footer. This is MANDATORY and cannot be omitted.
   
   Format based on data source detected from the data:
   
   If data comes from coupaspending table:
   "**Data Source:** coupaspending (X records) - entity-specific Coupa data"
   
   If data comes from baanspending table:
   "**Data Source:** baanspending (X records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
   
   If data comes from baan_coupa_matched table:
   "**Data Source:** baan_coupa_matched (X records) - matched records from both Baan and Coupa systems"
   
   If data is aggregated from multiple tables:
   "**Data Source:** coupaspending, baanspending (X records)"
   
   Real examples:
   - "**Data Source:** coupaspending (1,853 records) - entity-specific Coupa data"
   - "**Data Source:** baanspending (800 records) - commodity/supplier data representing ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)"
   
   IMPORTANT DISCLAIMERS:
   - When using baanspending for commodity/supplier queries, ALWAYS include the full disclaimer about representing all Asheville entities combined
   - This prevents user confusion about entity-specific vs. combined data
   - Use the data source value from ${dataSource} variable to determine which format to use

**CONVERSATIONAL ELEMENTS - MANDATORY:**
- Start with "I analyzed..." or "I found..."
- Use transitions: "This suggests...", "Additionally...", "Notably..."
- Add context to ALL numbers: "$2.4M (35% of total spend)"
- Use comparisons: "up 15% from FY2023 Q4", "highest in 18 months"
- Keep responses under 100 words total

**NUMBER PRESENTATION RULES:**
- Always add context: **$2.4M** (35% of total spend)
- Include comparisons: **+15%** vs FY2023 Q4 or (15% increase vs. 2023)
- Specify time periods: (Q1-Q4 2024) or FY2024
- Bold all metrics: **$2M**, **15%**, **226 records**
- Include percentages with context: (40% of total)

**FORMATTING RULES:**
- Section title: "**Analysis Summary:**" (with colon)
- Use markdown bullet syntax with dash (-) followed by space: "- [content]"
- Each bullet MUST be on a new line
- DO NOT use bullet character (•) - use dash (-) instead
- Exactly 3-4 bullet points in Analysis Summary section (keep concise)
- Use neutral, factual language (no "extreme", "crisis", "severe")
- Every number must trace to tool results
- Keep total response under 100 words
- DO NOT mention: "enhanced_5_stage_pipeline", databases, tables, methodologies, confidence scores
- DO NOT include "Reports Panel" or "view artifacts" messages

**EXAMPLE TRANSFORMATION:**

❌ BEFORE (generic, not personalized, missing numbers):
"Total spend: $5000000. Suppliers: 124. Top supplier: ABC Corp $2000000. Data coverage: 100% of records from enhanced_5_stage_pipeline. Methodology: Record-level aggregation with 99% confidence."

✅ AFTER (personalized, number-heavy, actionable, <100 words):
"I analyzed your Professional Services spending and found **$5.0M** invested across **124 suppliers** with significant concentration.

**Analysis Summary:**
- **Professional Services** category: **$5.0M** across FY2023-FY2024 (1,247 records total)
- **YoY growth**: FY2024 $2.8M vs FY2023 $2.2M = **+$600K (+27%)**
- **Top 3 suppliers**: ABC Corp $2.0M (40%), XYZ Industries $1.3M (26%), Global Services $900K (18%) = **$4.2M (84% concentration)**
- **Q4 spike**: Average $450K/quarter except Q4 at $800K (78% above quarterly avg)

This concentration presents **$400K-$600K** annual savings opportunity through supplier consolidation and rate negotiation with top 3 vendors."

Generate concise response (<100 words) following this structure with actionable insights for senior analysts. Do NOT mention pipelines, databases, confidence scores, or methodologies.`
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

function extractProArtifacts(toolResults: ToolResult[]): any[] {
  const artifacts: any[] = []

  // Metadata and embedding columns to exclude from display
  const metadataColumns = [
    'id', 'created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'version',
    // Embedding columns (vector data)
    'supplier_embedding', 'commodity_embedding', 'combined_text_embedding',
    'account_embedding_768', 'cost_center_embedding_768', 'combined_text_embedding_768',
    'supplier_embedding_768', 'commodity_embedding_768', 'account_embedding', 'cost_center_embedding',
    // Any column ending with '_embedding' or '_embedding_768'
  ]
  
  // Filter function to exclude metadata and embedding columns
  const shouldExcludeColumn = (key: string): boolean => {
    const lowerKey = key.toLowerCase()
    return metadataColumns.includes(lowerKey) || 
           lowerKey.includes('embedding') || 
           lowerKey.includes('_vector')
  }

  for (const result of toolResults) {
    // Extract actual data from tool results - prioritize result.data (Mastra format)
    const resultData = result.data ?? (result.result as any)?.data ?? result.result ?? []
    
    // Create KPI dashboard table artifact (top 10 rows for pro view)
    if (Array.isArray(resultData) && resultData.length > 0) {
      const topData = resultData.slice(0, Math.min(10, resultData.length))
      const firstRow = topData[0]
      
      // Auto-generate columns from first row, excluding metadata and embeddings
      const columns = Object.keys(firstRow)
        .filter(key => !shouldExcludeColumn(key))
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

      // Filter out metadata and embedding columns from data
      const cleanedData = topData.map(row => {
        const cleaned: any = {}
        Object.keys(row).forEach(key => {
          if (!shouldExcludeColumn(key)) {
            cleaned[key] = row[key]
          }
        })
        return cleaned
      })

      const dataSource = detectDataSource(resultData)
      const completeness = calculateDataCompleteness(resultData)
      const hierarchyLevels = detectAvailableHierarchyLevels(resultData)
      
      artifacts.push({
        artifactType: 'table',
        title: `${result.toolName || 'KPI'} Dashboard`,
        rowCount: cleanedData.length,
        content: {
          columns,
          data: cleanedData,
          rowCount: cleanedData.length,
          pagination: {
            page: 1,
            pageSize: 10,
            total: cleanedData.length,
            totalRecords: resultData.length
          }
        },
        metadata: {
          generated_at: new Date().toISOString(),
          persona: 'pro',
          source: result.toolName,
          totalRecords: resultData.length,
          displayedRecords: cleanedData.length,
          sampleSize: cleanedData.length,
          displayType: 'kpi_dashboard',
          dataLineage: {
            source: dataSource,
            recordCount: resultData.length,
            dimensionalCompleteness: `${completeness}%`,
            hierarchyLevels: hierarchyLevels,
            navigationHint: hierarchyLevels.length > 1 
              ? `You can drill down further to ${hierarchyLevels.slice(-2).join(' or ')} level`
              : 'No additional drill-down levels available'
          },
          hierarchyAvailable: cleanedData.some((row: any) => 
            row.entity_name || row.cost_group_name || row.account_name
          )
        }
      })
    }
  }

  return artifacts
}

export async function formatProResponse(
  toolResults: ToolResult[], 
  userQuery: string
): Promise<FormatterResponse> {
  // Check for null/empty data first
  if (!hasValidData(toolResults)) {
    const entity = extractEntityFromQuery(userQuery)
    const entityMsg = entity ? ` for ${entity}` : ''
    
    // MANDATORY: Add footer even for no-data responses
    const noDataFooter = buildDataSourceFooter('aggregated', 0)
    
    return {
      text: `No data found${entityMsg}. Try broader search criteria or check data coverage (FY2023-FY2024 complete, FY2025 Q1-Q2 partial).${noDataFooter}`
    }
  }

  // Pro persona: Only generate table artifacts for speed
  // Report generation is available on-demand via Reports Panel
  const artifacts = extractProArtifacts(toolResults)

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

  // Generate main response
  const responseText = await createBriefChatSummary(toolResults, userQuery)

  // Word count validation for Pro persona (enforce <100 words)
  const wordCount = responseText.split(/\s+/).filter(w => w.length > 0).length
  if (wordCount > 100) {
    console.warn(`[Pro Formatter] Response exceeds 100 words (${wordCount} words). Consider condensing.`)
  }

  // Generate drill-down suggestions if insight is referenced
  const suggestions = await ChatAutoSuggestionService.generateSuggestionsForMessage(userQuery)
  const suggestionsMarkdown = ChatAutoSuggestionService.formatSuggestionsAsMarkdown(suggestions)

  // MANDATORY: Append data source footer programmatically
  const dataSourceFooter = buildDataSourceFooter(dataSource, recordCount)

  return {
    text: responseText + suggestionsMarkdown + dataSourceFooter,
    artifacts: artifacts.length > 0 ? artifacts : undefined
  }
}

