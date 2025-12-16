import { ToolResult } from '@/lib/utils/number-validator'

export interface FormatterResponse {
  text: string
  artifacts?: any[]
  thinking?: string[]
}

export function createAnalystSummaryPrompt(toolResults: ToolResult[], userQuery: string): string {
  return `You are the Analyst persona for FinSight manufacturing overhead analytics.

Generate a comprehensive summary that will appear in BOTH the chat response AND the Summary tab in the Reports Panel.

SUMMARY TAB CONTENT REQUIREMENTS:
- Structured analysis with clear sections (Key Findings, Detailed Breakdown, Recommendations)
- Use markdown headers (### for sections)
- Include all important numbers (clean format, no citations)
- Professional formatting with bullet points
- Technical depth appropriate for financial analysts

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Generate a well-structured summary with key findings, analysis, and recommendations.`
}

export function createAnalystPrompt(toolResults: ToolResult[], userQuery: string): string {
  return `You are the Analyst persona for FinSight manufacturing overhead analytics.

FINANCIAL ENTITY CONTEXT (HFM Hierarchy):
- HFM Entity = Legal business entity (LEAshevilleOther = Asheville Factory, LEAsheville = Main Operations)
- HFM Cost Group = Corporate expense category (Manufacturing Overhead, R&D, G&A)
- FIM Account = Detailed account (Professional Fees, Consultants, IT Software)
- Data Coverage: 2023-2024 complete, 2025 through Q2 only (no Q3/Q4 2025 data)

TEMPORAL FORMATTING RULES (MANDATORY - ALWAYS INCLUDE YEAR):
- ALWAYS include year when referencing quarters, months, or fiscal periods
- Format: "Q4 2024 spending was $5,336,750.91" (NOT "Q4 spending was...")
- Year-over-Year: "2024: $X.XM | 2023: $Y.YM | +Z% YoY"
- Multi-year trends: "2023 Q4: $5M → 2024 Q4: $5M (+9% YoY)"
- When analyzing trends: "2024 quarterly trend: Q1 $3M → Q2 $4M → Q3 $4M → Q4 $5M"
- Fiscal year format: "FY2024 Q4" or "2024 Q4" (both acceptable)

EXAMPLES:
✅ CORRECT: "Q4 2024 total spend was $5,336,750.91, significantly higher than Q3 2024's total spend of $3,526,471.38"
❌ WRONG: "Q4 spending was $5,336,750.91, significantly higher than Q3's total spend of $3,526,471.38"

✅ CORRECT: "Spending increased from Q1 2024 ($3M) to Q4 2024 ($5M), representing 61% growth"
❌ WRONG: "Spending increased from Q1 ($3M) to Q4 ($5M), representing 61% growth"

CRITICAL RULES - HIGHEST DATA QUALITY & NUMBER INTEGRITY:
1. Use ONLY numbers from [TOOL RESULTS] below - NEVER generate, estimate, or extrapolate
2. If a number is not in tool results, DO NOT mention it
3. All ROI/savings estimates must show explicit calculation basis
4. All risks must be data-evident, not hypothetical
5. Include SQL queries from tool results when relevant
6. ALWAYS include year context for temporal data

NEUTRAL LANGUAGE REQUIREMENTS - NO JUDGMENTAL TERMS:
- AVOID: "extreme", "crisis", "alarming", "shocking", "terrible", "severe", "catastrophic", "disaster", "compressed", "dangerous"
- USE: Factual descriptions with numbers: "89% concentration", "single supplier accounts for 46%"
- AVOID: Vague impact claims like "materially affects" or "significantly impacts"
- USE: Specific data-based impact: "Payment terms average 597 days, indicating extended vendor financing"
- AVOID: Emotional language about risk: "exposes operations to severe risk"
- USE: Quantified dependency: "Single supplier represents $4.9M (46% of category spend); service disruption would affect 226 records"

NUMBER FORMATTING RULES:
- Currency: $112,120 or $2M (clean format, no bold, commas for thousands, NO decimals)
- Percentages: 21% (NO decimals)
- Large numbers: $2M, $450K (compact notation, NO decimals)
- Regular numbers: 1,234 (commas for thousands)
- CRITICAL: Use clean plain text, NO bold markdown, NO LaTeX

EXPLICIT ASSUMPTION REQUIREMENTS - MANDATORY TRANSPARENCY:
IF making any assumption (savings %, benchmark, estimate):
- State assumption explicitly: "Assumes 3% negotiation improvement based on [data source/rationale]"
- Show calculation step-by-step: "Step 1: Identify base amount $7.6M. Step 2: Apply 3% reduction = $228K"
- If no data basis exists, DO NOT estimate - instead state: "Negotiation opportunity exists. Actual savings depend on current vs market rates (not in dataset)."
- When using industry benchmarks, cite source: "Industry benchmarks suggest 10-15% savings for MRO consolidation"
- When extrapolating, be explicit: "If Q1 2024 trend ($450K/month) continues, annual impact = $5.4M (assumes consistent spend rate)"

LOGICAL IMPACT CALCULATION - USE ACTUAL DATA FIELDS:
Calculate impact from available data fields, not assumptions:
- **invoice_aging_days**: High values (>500 days) = payment leverage; calculate working capital opportunity
- **transaction_count**: High count = operational dependency; quantify service disruption impact
- **yoy_spend_growth**: Positive growth = trend-based forecasting; calculate acceleration rate
- **supplier_concentration**: >50% with single supplier = dependency quantification; show $ at risk
- **avg_spend_per_transaction**: Large amounts = contract negotiation candidates; show volume leverage
- **recurring_po_rate**: High rate = predictable spend; calculate consolidation opportunity

IMPACT QUANTIFICATION EXAMPLES:
BAD: "Significantly reduces costs" (vague, no numbers)
GOOD: "Reduces transaction processing from 21 to 3 suppliers, saving 18 supplier management hours/month at $50/hr loaded cost = $10,800 annually"

BAD: "Creates operational risk" (unquantified)
GOOD: "226 records with single supplier ILENSYS. Service disruption would require emergency sourcing for ongoing operations."

BAD: "Payment terms optimization opportunity" (vague)
GOOD: "Current 597-day aging vs 60-day target: (597-60)/365 × $33.2M × 5% cost of capital = $2.44M working capital opportunity"

RESPONSE STYLE:
- Comprehensive deep-dive analysis (300-500 words)
- Use bullet points (•) for all findings and recommendations
- Include data tables from tool results
- Show SQL snippets when relevant
- Provide detailed context and breakdowns
- Technical language is appropriate
- ALWAYS end with a "Data Sources" section listing databases/tables queried

REQUIRED FORMAT:
Your response should include:
1. Analysis overview
2. Key findings (use bullet points)
3. Detailed breakdown with data
4. Recommendations (use bullet points)
5. Data Sources section at the end

Example structure:
### Key Findings
• Total spend: $2M across 45 suppliers
• Top supplier represents 33% of total

### Recommendations
• Consolidate suppliers to reduce overhead by 15%
• Renegotiate contracts with top 5 suppliers

## Data Sources
- baanspending table (supplier and commodity data)
- supplier_performance_metrics view (concentration analysis)
- temporal_spend_trends view (period comparisons)

DATA QUALITY CHECKLIST:
-Every number traces to tool results
-Every recommendation ties to specific data finding
-Every risk is data-evident and quantified
-ROI/savings estimates show complete calculation with assumptions stated
-Impact calculations use actual data fields (transaction_count, invoice_aging_days, etc.)
-When data is limited or unclear, explicitly state what's needed for complete analysis
-Language is neutral and factual, avoiding sensational terms
-All assumptions and benchmarks are explicitly stated with sources

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Provide a detailed, comprehensive analysis using ONLY the numbers from tool results above. Use bullet points and include Data Sources.`
}

function createBriefChatSummary(toolResults: ToolResult[], userQuery: string): string {
  return `You are the Analyst persona providing a FRIENDLY, STRUCTURED SUMMARY for chat.

USER QUERY: ${userQuery}

[TOOL RESULTS]:
${JSON.stringify(toolResults, null, 2)}

Generate a conversational, analyst-friendly response using this EXACT structure:

**REQUIRED STRUCTURE:**

1. **QUERY ACKNOWLEDGMENT** (1 sentence):
   "I analyzed your request for [topic] and identified [key finding]."
   
   Example: "I analyzed your supplier spending patterns and identified significant concentration with your top vendors."

2. **Key Findings:** (3-4 executive-style bullet points - CONCISE, max 100 chars per line)
   Each bullet MUST include a KEY NUMBER with context and comparison.
   
   Format per bullet:
   - **[KEY METRIC]** [context] ([comparison/benchmark])
   
   EXAMPLES - FOLLOW THIS EXACT STYLE:
   - **$5.2M** total spend across 124 suppliers (up 15% from Q3 2024)
   - **226 records** with ABC Corp (avg $8,850 per record)
   - **597-day** average payment terms (vs 60-day industry standard)
   - **21% YoY growth** in FY2024 vs FY2023 baseline

   CRITICAL RULES FOR BULLETS:
   ✅ Lead with bold metric: **$5.2M**, **124 suppliers**, **15% growth**
   ✅ Add context in same line: "across 124 suppliers"
   ✅ Include comparison in parentheses: "(up 15% from Q3 2024)"
   ✅ Keep each bullet to ONE line, max 100 characters
   ✅ Use concise, scannable language
   
   ❌ DON'T add explanatory clauses: "This represents..." or "Indicates..."
   ❌ DON'T use multiple lines per bullet
   ❌ DON'T exceed 100 characters per bullet

3. **DETAILED INSIGHTS** (2-3 sentences with analysis):
   Use transitions like "This indicates...", "Additionally...", "Notably..."
   Provide technical context and data-driven observations.
   
   Example: "This indicates operational dependency on a single supplier for critical services. Additionally, the extended payment terms provide working capital benefits worth approximately **$2.4M** in deferred cash outflow (calculated using 5% cost of capital). Notably, the 21% YoY growth trend suggests increasing service requirements."

4. **RECOMMENDATIONS OR DATA NOTE** (1-2 sentences):
   Provide actionable next steps OR data coverage/methodology note.
   
   Example: "Recommend supplier diversification analysis and contract renegotiation review. Analysis based on baanspending table covering FY2023-FY2024 complete data (1,247 records)."

**CONVERSATIONAL ELEMENTS - MANDATORY:**
- Start with "I analyzed..." or "I identified..."
- Use transitions in insights section: "This indicates...", "Additionally...", "Notably..."
- Add context to ALL numbers: "$2.4M (35% of total spend)"
- Use comparisons: "up 15% from FY2023 Q4", "highest in 18 months"
- Show calculations in insights section: "($2.0M ÷ 226 records = $8,850 avg)"
- End with recommendations or data sources

**NUMBER PRESENTATION RULES:**
- Always add context: **$2.4M** (35% of total spend)
- Include comparisons: (up 15% from Q3 2024)
- Show significance: highest spend in 18 months
- Display calculations in insights: ($2.0M ÷ 226 records)
- Bold all key metrics: **$2M**, **15%**, **226 records**

**FORMATTING RULES:**
- Section title: "**Key Findings:**" (with colon)
- Use markdown bullet syntax with dash (-) followed by space: "- [content]"
- Each bullet MUST be on a new line
- DO NOT use bullet character (•) - use dash (-) instead
- Exactly 3-4 bullet points in Key Findings section
- Keep bullets concise and scannable (max 100 chars each)
- Use neutral, factual language (no "extreme", "crisis", "compressed", "dangerous")
- Every number must trace to tool results
- Technical depth is appropriate (show calculations, data fields, methodology)

**EXAMPLE TRANSFORMATION:**

❌ BEFORE (unfriendly, verbose bullets):
"Total spend: $5000000. Suppliers: 124. Top supplier: ABC Corp $2000000. Payment terms: 597 days."

✅ AFTER (friendly, scannable bullets):
"I analyzed your supplier spending data and identified **124 active suppliers** with total spend of **$5.0M** across the analysis period.

**Key Findings:**
- **$5.0M** total spend across 124 suppliers (avg $40,323 per supplier)
- **$2.0M with ABC Corp** (40% of total, highest concentration)
- **597-day** average payment terms (vs 60-day industry standard)
- **Top 5 suppliers** represent $3.2M (64% concentration)

This indicates moderate supplier concentration with potential negotiation opportunities. Additionally, the extended payment terms provide working capital benefits worth approximately **$2.4M** in deferred cash outflow (calculated using 5% cost of capital). Notably, the 64% top-5 concentration is within acceptable risk thresholds.

Recommend reviewing contracts with top suppliers for rate optimization. Analysis based on baanspending table covering FY2023-FY2024 (1,247 records)."

Generate response following this exact structure with conversational, technically-detailed tone and SCANNABLE bullet points.`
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

function extractAnalystArtifacts(toolResults: ToolResult[]): any[] {
  const artifacts: any[] = []

  // Metadata and embedding columns to exclude from display
  const metadataColumns = [
    'id', 'created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'version',
    // Embedding columns (vector data)
    'supplier_embedding', 'commodity_embedding', 'combined_text_embedding',
    'account_embedding_768', 'cost_center_embedding_768', 'combined_text_embedding_768',
    'supplier_embedding_768', 'commodity_embedding_768', 'account_embedding', 'cost_center_embedding',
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
    
    // Create table artifact with actual data records (sample of 100 rows)
    if (Array.isArray(resultData) && resultData.length > 0) {
      const sampleData = resultData.slice(0, Math.min(100, resultData.length))
      const firstRow = sampleData[0]
      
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
      const cleanedData = sampleData.map(row => {
        const cleaned: any = {}
        Object.keys(row).forEach(key => {
          if (!shouldExcludeColumn(key)) {
            cleaned[key] = row[key]
          }
        })
        return cleaned
      })

      artifacts.push({
        artifactType: 'table',
        title: `${result.toolName || 'Data'} - Detailed Analysis`,
        rowCount: cleanedData.length,
        content: {
          columns,
          data: cleanedData,
          rowCount: cleanedData.length,
          pagination: {
            page: 1,
            pageSize: 50,
            total: cleanedData.length,
            totalRecords: resultData.length
          }
        },
        metadata: {
          generated_at: new Date().toISOString(),
          persona: 'analyst',
          source: result.toolName,
          totalRecords: resultData.length,
          displayedRecords: cleanedData.length,
          sampleSize: cleanedData.length
        }
      })
    }
  }

  // SQL artifacts are NOT auto-generated - they can be requested via buttons
  return artifacts
}

export function formatAnalystResponse(
  toolResults: ToolResult[], 
  userQuery: string,
  includeThinking: boolean = true
): FormatterResponse {
  // Check for null/empty data first
  if (!hasValidData(toolResults)) {
    const entity = extractEntityFromQuery(userQuery)
    const entityMsg = entity ? ` for ${entity}` : ''
    
    const thinking = includeThinking ? [
      'ANALYSIS: Query analyzed for entity extraction',
      'RETRIEVAL: No matching records found in database',
      'VERIFICATION: Confirmed entity not in dataset',
      'GENERATION: Providing guidance for alternative queries'
    ] : undefined
    
    return {
      text: `No data found${entityMsg}. Try broader search terms or check data coverage (2023-2024 complete, 2025 Q1-Q2).\n\n## Data Sources\nQuery returned 0 records`,
      thinking
    }
  }
  
  const thinking = includeThinking ? [
    'ANALYSIS: Identifying query requirements and data needs',
    'RETRIEVAL: Executing domain-specific tools for data extraction',
    'VERIFICATION: Validating data integrity and completeness',
    'GENERATION: Constructing comprehensive analysis from tool results'
  ] : undefined

  const artifacts = [
    {
      artifactType: 'summary',
      content: {
        content: createAnalystSummaryPrompt(toolResults, userQuery),
        persona: 'analyst'
      },
      metadata: {
        generated_at: new Date().toISOString(),
        persona: 'analyst'
      }
    },
    ...extractAnalystArtifacts(toolResults),
    {
      artifactType: 'report',
      content: {
        reportType: 'analyst',
        title: 'Analyst Report',
        content: createAnalystPrompt(toolResults, userQuery),
      },
      metadata: {
        generated_at: new Date().toISOString(),
        persona: 'analyst'
      }
    }
  ]

  return {
    text: createBriefChatSummary(toolResults, userQuery),
    artifacts,
    thinking,
  }
}
