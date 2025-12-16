/**
 * Insights Context Service - Loads and provides context from ai_insights table
 * Enables chat to understand and respond to insight-specific queries
 */

import Database from '@/lib/database'
import { FunctionCache } from '@/lib/cache/function-cache'

export interface EvidenceTableSchema {
  tableName: string
  description: string
  columns: {
    name: string
    type: string
    description: string
    nullable: boolean
  }[]
  primaryKey?: string
  indexes?: string[]
  sampleQueries?: string[]
}

export interface InsightContext {
  id: number
  title: string
  category: string
  executive_summary: string
  savings_amount?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  methodology_range?: string
  hfm_entity?: string
  hfm_cost_groups?: string[]
  recommendations?: any
  deep_dive_questions?: any
  assumptions?: any
  evidence_sql?: string
  evidence_summary?: string
  calculation_methodology?: any
  confidence_score?: number
  annualized_baseline?: number
}

export interface EvidenceFile {
  id: number
  insight_id: number
  evidence_type: string
  file_path: string
  file_name: string
  record_count: number
  total_spend: number
  generated_at: Date
}

export interface InsightChatContext {
  insight: InsightContext
  contextPrompt: string
  suggestedQueries: string[]
  evidenceFiles?: EvidenceFile[]
}

// Cache insights for 10 minutes
const insightsCache = new FunctionCache<InsightContext[]>({
  ttl: 10 * 60 * 1000,
  maxSize: 100,
  debug: process.env.NODE_ENV === 'development'
})

// Cache evidence table schemas for 1 hour (schemas change infrequently)
const evidenceSchemasCache = new FunctionCache<EvidenceTableSchema[]>({
  ttl: 60 * 60 * 1000,
  maxSize: 10,
  debug: process.env.NODE_ENV === 'development'
})

function getTableDescription(tableName: string): string {
  const descriptions: Record<string, string> = {
    'procurement_to_pay': 'Unified procure-to-pay transactions from Baan and Coupa systems (2023-2024)',
    'baanspending': 'Historical Baan spending data with fiscal periods and categories',
    'insight_evidence_files': 'Pivot tables and aggregated evidence files for insights',
    'entity_relationships': 'Graph relationships between suppliers, categories, and cost centers'
  }
  return descriptions[tableName] || 'Evidence table'
}

function getColumnDescription(tableName: string, columnName: string): string {
  const commonDescriptions: Record<string, string> = {
    'id': 'Unique identifier',
    'fiscal_year': 'Fiscal year (2023, 2024, 2025)',
    'fiscal_quarter': 'Fiscal quarter (Q1, Q2, Q3, Q4)',
    'year': 'Calendar year',
    'quarter': 'Calendar quarter',
    'quarter_year': 'Quarter and year combined (e.g., Q1-2024)',
    'supplier_name': 'Supplier or vendor name',
    'supplier': 'Supplier or vendor name',
    'baan_supplier': 'Supplier name from Baan system',
    'amount': 'Transaction amount in USD',
    'reporting_total': 'Total reporting amount in USD',
    'baan_reporting_total': 'Baan reporting total in USD',
    'hfm_entity': 'HFM Entity from PN5 hierarchy',
    'hfm_cost_group': 'HFM Cost Group from PN5 hierarchy',
    'commodity': 'Commodity or item category',
    'baan_commodity': 'Commodity from Baan system',
    'category': 'Procurement category',
    'description': 'Item or transaction description',
    'baan_description': 'Description from Baan system',
    'invoice_created_date': 'Date when invoice was created',
    'baan_invoice_created_date': 'Invoice creation date from Baan',
    'invoice_number': 'Invoice number',
    'baan_invoice_number': 'Invoice number from Baan',
    'chart_of_accounts': 'Chart of accounts code',
    'baan_chart_of_accounts': 'Chart of accounts from Baan',
    'accounting_currency': 'Currency used for accounting',
    'po_ship_to_city': 'Purchase order ship-to city',
    'insight_id': 'ID of the associated insight',
    'evidence_type': 'Type of evidence (e.g., pivot_table, aggregation)',
    'file_path': 'File storage path',
    'record_count': 'Number of records in evidence file',
    'total_spend': 'Total spend amount in evidence',
    'generated_at': 'Timestamp when record was generated',
    'relationship_type': 'Type of relationship (e.g., supplier_to_category)',
    'entity_from_type': 'Source entity type',
    'entity_from_id': 'Source entity ID',
    'entity_from_name': 'Source entity name',
    'entity_to_type': 'Target entity type',
    'entity_to_id': 'Target entity ID',
    'entity_to_name': 'Target entity name',
    'dataset': 'Source dataset (Baan/Coupa)',
    'total_amount': 'Total transaction amount',
    'frequency': 'Frequency of relationship occurrence',
    'metadata': 'Additional metadata (JSON)',
    'created_at': 'Creation timestamp',
    'updated_at': 'Last update timestamp',
    'coupa_fiscal_year_number': 'Fiscal year from Coupa',
    'coupa_fiscal_quarter_number': 'Fiscal quarter from Coupa',
    'coupa_fiscal_year_month': 'Fiscal year-month from Coupa',
    'coupa_fiscal_day': 'Fiscal day from Coupa'
  }
  
  return commonDescriptions[columnName] || `${columnName.replace(/_/g, ' ')}`
}

function getSampleQueries(tableName: string): string[] {
  const sampleQueries: Record<string, string[]> = {
    'procurement_to_pay': [
      'SELECT baan_supplier, SUM(baan_reporting_total) FROM procurement_to_pay WHERE baan_year = 2024 GROUP BY baan_supplier ORDER BY SUM(baan_reporting_total) DESC LIMIT 10',
      'SELECT baan_quarter, SUM(baan_reporting_total) FROM procurement_to_pay WHERE baan_commodity LIKE \'%IT%\' GROUP BY baan_quarter ORDER BY baan_quarter'
    ],
    'baanspending': [
      'SELECT supplier, SUM(reporting_total) FROM baanspending WHERE year = 2024 GROUP BY supplier ORDER BY SUM(reporting_total) DESC',
      'SELECT quarter_year, commodity, SUM(reporting_total) FROM baanspending GROUP BY quarter_year, commodity ORDER BY quarter_year, SUM(reporting_total) DESC'
    ],
    'insight_evidence_files': [
      'SELECT insight_id, evidence_type, record_count, total_spend FROM insight_evidence_files WHERE insight_id = 1',
      'SELECT evidence_type, COUNT(*), SUM(total_spend) FROM insight_evidence_files GROUP BY evidence_type'
    ],
    'entity_relationships': [
      'SELECT entity_from_name, entity_to_name, total_amount FROM entity_relationships WHERE relationship_type = \'supplier_to_category\' ORDER BY total_amount DESC LIMIT 20',
      'SELECT entity_from_name, COUNT(*) as relationship_count, SUM(total_amount) FROM entity_relationships GROUP BY entity_from_name ORDER BY SUM(total_amount) DESC'
    ]
  }
  
  return sampleQueries[tableName] || []
}

function generateIntelligentQuestions(insight: InsightContext, evidenceFiles?: EvidenceFile[]): string[] {
  const questions: string[] = []
  const category = insight.category?.toLowerCase() || ''
  const title = insight.title?.toLowerCase() || ''
  
  // EDGE CASE FIX: Handle empty evidence files gracefully
  if (!evidenceFiles || evidenceFiles.length === 0) {
    // Return generic questions without evidence references
    return [
      `What are the key drivers of this ${category || 'savings'} insight?`,
      `Show me the breakdown by time period`,
      `Which cost centers contributed most to these savings?`
    ]
  }
  
  const hasTransactions = evidenceFiles?.some(f => f.evidence_type.includes('transaction'))
  const hasPivots = evidenceFiles?.some(f => f.evidence_type.includes('pivot'))
  const transactionFile = evidenceFiles?.find(f => f.evidence_type.includes('transaction'))
  const pivotFile = evidenceFiles?.find(f => f.evidence_type.includes('pivot'))
  
  if (category.includes('supplier') || title.includes('supplier')) {
    if (hasTransactions && transactionFile) {
      questions.push(
        `Show me the detailed transactions from the evidence file (${transactionFile.record_count?.toLocaleString()} records)`,
        `Break down the savings by supplier using the evidence data`
      )
    }
    questions.push(
      `How has spend with these suppliers trended over the past fiscal year?`,
      `What are the risks and opportunities of implementing this supplier optimization?`
    )
  } else if (category.includes('commodity') || title.includes('commodity') || category.includes('category')) {
    if (hasPivots && pivotFile) {
      questions.push(
        `Analyze the commodity breakdown from the pivot evidence`,
        `What is the price variance by category in the evidence files?`
      )
    }
    questions.push(
      `How does this category's spend compare to industry benchmarks?`,
      `What are the key drivers of savings in this commodity insight?`
    )
  } else if (category.includes('payment') || title.includes('payment') || title.includes('terms')) {
    if (hasTransactions) {
      questions.push(
        `Show payment terms analysis from the transaction evidence`,
        `Which suppliers have the most favorable terms in the data?`
      )
    }
    questions.push(
      `What is the expected ROI and payback period for this payment terms optimization?`
    )
  } else if (category.includes('cost') || title.includes('cost') || category.includes('optimization')) {
    if (evidenceFiles && evidenceFiles.length > 0) {
      questions.push(
        `Explain the baseline calculation using the evidence data (${evidenceFiles.length} files)`,
        `Show the detailed cost breakdown from the evidence files`
      )
    }
    questions.push(
      `What are the implementation steps and timeline for realizing these savings?`
    )
  } else if (category.includes('spend') || title.includes('spend')) {
    if (hasPivots) {
      questions.push(
        `Show quarterly spend trends from the pivot evidence`,
        `Analyze cost center contributions using the evidence data`
      )
    }
    questions.push(
      `What are the quick wins versus long-term savings in this insight?`
    )
  } else {
    if (evidenceFiles && evidenceFiles.length > 0) {
      const totalRecords = evidenceFiles.reduce((sum, f) => sum + (f.record_count || 0), 0)
      questions.push(
        `Examine the evidence files supporting this insight (${totalRecords.toLocaleString()} total records)`,
        `Show me the validation data from the evidence files`
      )
    }
    questions.push(
      `What are the key assumptions and their sensitivity to the savings estimate?`,
      `What are the recommended next steps to capture these savings?`
    )
  }
  
  return questions.slice(0, 3)
}

export class InsightsContextService {
  /**
   * Load evidence files for a specific insight
   */
  static async loadEvidenceFiles(insightId: number): Promise<EvidenceFile[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT 
          id,
          insight_id,
          evidence_type,
          file_path,
          record_count,
          total_spend,
          generated_at
        FROM insight_evidence_files
        WHERE insight_id = $1
        ORDER BY 
          CASE 
            WHEN evidence_type LIKE '%transaction%' THEN 1
            WHEN evidence_type LIKE '%pivot%' THEN 2
            ELSE 3
          END,
          generated_at DESC
      `, [insightId])
      
      return result.rows.map(row => ({
        id: row.id,
        insight_id: row.insight_id,
        evidence_type: row.evidence_type,
        file_path: row.file_path,
        file_name: row.file_path.split('/').pop() || 'evidence.csv', // Extract filename from path
        record_count: row.record_count || 0,
        total_spend: row.total_spend ? parseFloat(row.total_spend) : 0,
        generated_at: row.generated_at
      }))
    } finally {
      client.release()
    }
  }
  
  /**
   * Load all approved insights from database
   */
  static async loadAllInsights(): Promise<InsightContext[]> {
    const cacheKey = 'all_insights'
    const cached = insightsCache.get(cacheKey)
    if (cached) {
      console.log('[InsightsContext] Cache HIT - returning cached insights')
      return cached
    }
    
    const client = await Database.getClient()
    
    try {
      const result = await client.query(`
        SELECT 
          id,
          title,
          category,
          executive_summary,
          savings_amount,
          savings_lower_bound,
          savings_upper_bound,
          methodology_range,
          hfm_entity,
          hfm_cost_groups,
          recommendations,
          deep_dive_questions,
          assumptions,
          evidence_sql,
          evidence_summary,
          calculation_methodology,
          confidence,
          governance_status,
          annualized_baseline
        FROM ai_insights
        WHERE (governance_status IN ('approved', 'under_review') OR status IN ('approved', 'under_review'))
        ORDER BY display_order ASC NULLS LAST, id DESC
      `)
      
      const insights: InsightContext[] = result.rows.map(row => ({
        id: row.id,
        title: row.title,
        category: row.category,
        executive_summary: row.executive_summary,
        savings_amount: row.savings_amount ? parseFloat(row.savings_amount) : undefined,
        savings_lower_bound: row.savings_lower_bound,
        savings_upper_bound: row.savings_upper_bound,
        methodology_range: row.methodology_range,
        hfm_entity: row.hfm_entity,
        hfm_cost_groups: row.hfm_cost_groups,
        recommendations: row.recommendations,
        deep_dive_questions: row.deep_dive_questions,
        assumptions: row.assumptions,
        evidence_sql: row.evidence_sql,
        evidence_summary: row.evidence_summary,
        calculation_methodology: row.calculation_methodology,
        confidence_score: row.confidence ? parseFloat(row.confidence) : undefined,
        annualized_baseline: row.annualized_baseline ? parseFloat(row.annualized_baseline) : undefined
      }))
      
      insightsCache.set(cacheKey, insights)
      console.log(`[InsightsContext] Loaded ${insights.length} insights from database`)
      
      return insights
    } finally {
      client.release()
    }
  }
  
  /**
   * Clear the insights cache to force fresh data load
   * Call this after updating, creating, or deleting insights
   */
  static clearInsightsCache(): void {
    insightsCache.clear()
    console.log('[InsightsContext] Cache cleared - next request will fetch fresh data')
  }
  
  /**
   * Get specific insight by ID
   */
  static async getInsightById(id: number): Promise<InsightContext | null> {
    const insights = await this.loadAllInsights()
    return insights.find(insight => insight.id === id) || null
  }
  
  /**
   * Get evidence table schemas from database
   * Queries PostgreSQL information_schema for actual column definitions
   */
  static async getEvidenceTableSchemasFromDB(): Promise<EvidenceTableSchema[]> {
    const cacheKey = 'evidence_schemas'
    const cached = evidenceSchemasCache.get(cacheKey)
    if (cached) {
      console.log('[InsightsContext] Cache HIT - returning cached evidence schemas')
      return cached
    }
    
    const tables = ['procurement_to_pay', 'baanspending', 'insight_evidence_files', 'entity_relationships']
    const schemas: EvidenceTableSchema[] = []
    
    const client = await Database.getClient()
    
    try {
      for (const tableName of tables) {
        const result = await client.query(`
          SELECT 
            column_name,
            data_type,
            is_nullable,
            column_default
          FROM information_schema.columns
          WHERE table_name = $1
            AND table_schema = 'public'
          ORDER BY ordinal_position
        `, [tableName])
        
        if (result.rows.length === 0) {
          console.warn(`[InsightsContext] No columns found for table: ${tableName}`)
          continue
        }
        
        const primaryKeyResult = await client.query(`
          SELECT a.attname
          FROM pg_index i
          JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
          WHERE i.indrelid = $1::regclass AND i.indisprimary
        `, [tableName])
        
        const primaryKey = primaryKeyResult.rows.length > 0 
          ? primaryKeyResult.rows[0].attname 
          : undefined
        
        schemas.push({
          tableName,
          description: getTableDescription(tableName),
          columns: result.rows.map(row => ({
            name: row.column_name,
            type: row.data_type,
            description: getColumnDescription(tableName, row.column_name),
            nullable: row.is_nullable === 'YES'
          })),
          primaryKey,
          sampleQueries: getSampleQueries(tableName)
        })
      }
      
      evidenceSchemasCache.set(cacheKey, schemas)
      console.log(`[InsightsContext] Loaded schemas for ${schemas.length} evidence tables`)
      
      return schemas
    } finally {
      client.release()
    }
  }
  
  /**
   * Search insights by query
   */
  static async searchInsights(query: string): Promise<InsightContext[]> {
    const insights = await this.loadAllInsights()
    const normalized = query.toLowerCase()
    
    return insights.filter(insight => 
      insight.title.toLowerCase().includes(normalized) ||
      insight.executive_summary?.toLowerCase().includes(normalized) ||
      insight.category.toLowerCase().includes(normalized) ||
      insight.hfm_entity?.toLowerCase().includes(normalized) ||
      (insight.hfm_cost_groups || []).some((group: string) => group.toLowerCase().includes(normalized))
    )
  }
  
  /**
   * Generate chat context prompt for a specific insight
   * Now includes evidence table schemas and evidence files for AI agent
   */
  static async generateInsightChatContext(insight: InsightContext): Promise<InsightChatContext> {
    const savingsText = insight.savings_lower_bound && insight.savings_upper_bound
      ? `$${(insight.savings_lower_bound / 1000).toFixed(0)}K - $${(insight.savings_upper_bound / 1000).toFixed(0)}K annually`
      : insight.savings_amount
      ? `$${(insight.savings_amount / 1000).toFixed(0)}K annually`
      : 'TBD'
    
    const hfmContext = insight.hfm_entity 
      ? `\n- **HFM Entity**: ${insight.hfm_entity}`
      : ''
    
    const costGroupsContext = insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0
      ? `\n- **HFM Cost Groups**: ${insight.hfm_cost_groups.join(', ')}`
      : ''
    
    const evidenceSchemas = await this.getEvidenceTableSchemasFromDB()
    const evidenceFiles = await this.loadEvidenceFiles(insight.id)
    
    const evidenceTablesSection = evidenceSchemas.map(schema => `
**Table: ${schema.tableName}**
- Description: ${schema.description}
- Primary Key: ${schema.primaryKey || 'N/A'}
- Key Columns: ${schema.columns.slice(0, 10).map(c => `${c.name} (${c.type})`).join(', ')}
- Total Columns: ${schema.columns.length}
${schema.sampleQueries && schema.sampleQueries.length > 0 ? `- Sample Query: \`${schema.sampleQueries[0]}\`` : ''}
    `).join('\n')
    
    const evidenceFilesSection = evidenceFiles.length > 0 
      ? `\n## Evidence Files Available\n\n${evidenceFiles.map(file => `
**${file.file_name}**
- Type: ${file.evidence_type}
- Records: ${file.record_count?.toLocaleString() || 0}
- Total Spend: $${((file.total_spend || 0) / 1000).toFixed(0)}K
      `).join('\n')}`
      : ''
    
    const contextPrompt = `
# Context: Insight #${insight.id} - ${insight.title}

**Category**: ${insight.category}
**Estimated Savings**: ${savingsText}${hfmContext}${costGroupsContext}

**Executive Summary**:
${insight.executive_summary}

${insight.evidence_summary ? `**Evidence Summary**:\n${insight.evidence_summary}` : ''}

${insight.assumptions ? `**Key Assumptions**:\n${JSON.stringify(insight.assumptions, null, 2)}` : ''}

${evidenceFilesSection}

---

## Available Evidence Tables

You can query these evidence tables to answer questions about this insight:

${evidenceTablesSection}

---

Please answer questions about this insight using the context above. Provide specific details from the evidence and methodology when asked. You can query the evidence tables to retrieve supporting data.
    `.trim()
    
    const suggestedQueries: string[] = []
    
    if (insight.deep_dive_questions) {
      try {
        const questions = typeof insight.deep_dive_questions === 'string' 
          ? JSON.parse(insight.deep_dive_questions)
          : insight.deep_dive_questions
        
        if (Array.isArray(questions)) {
          suggestedQueries.push(...questions.slice(0, 3).map((q: any) => 
            typeof q === 'string' ? q : q.question
          ))
        }
      } catch (e) {
        console.error('Error parsing deep_dive_questions:', e)
      }
    }
    
    if (suggestedQueries.length === 0) {
      suggestedQueries.push(...generateIntelligentQuestions(insight, evidenceFiles))
    }
    
    return {
      insight,
      contextPrompt,
      suggestedQueries,
      evidenceFiles
    }
  }
  
  /**
   * Generate personalized deep dive prompt for an insight
   */
  static async generateDeepDivePrompt(insight: InsightContext): Promise<string> {
    const savingsText = insight.savings_lower_bound && insight.savings_upper_bound
      ? `$${(insight.savings_lower_bound / 1000).toFixed(0)}K - $${(insight.savings_upper_bound / 1000).toFixed(0)}K`
      : insight.savings_amount
      ? `$${(insight.savings_amount / 1000).toFixed(0)}K`
      : 'TBD'
    
    const baselineText = insight.annualized_baseline 
      ? `$${(insight.annualized_baseline / 1000).toFixed(0)}K`
      : 'N/A'
    
    const confidenceText = insight.confidence_score 
      ? `${Math.round(insight.confidence_score)}% confidence`
      : ''
    
    const executiveSummary = insight.executive_summary 
      ? (insight.executive_summary.length > 200 
          ? insight.executive_summary.substring(0, 200) + '...'
          : insight.executive_summary)
      : 'See full details'
    
    const focusArea = insight.hfm_entity
      ? `${insight.hfm_entity}${insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0 ? ` - ${insight.hfm_cost_groups.join(', ')}` : ''}`
      : 'Multiple areas'
    
    const evidenceFiles = await this.loadEvidenceFiles(insight.id)
    const intelligentQuestions = generateIntelligentQuestions(insight, evidenceFiles)
    
    const questionsSection = intelligentQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')
    
    return `I want to deep dive into Insight #${insight.id}: ${insight.title}

Context: ${executiveSummary}

Key Metrics:
- Estimated Savings: ${savingsText}${confidenceText ? ` (${confidenceText})` : ''}
- Baseline Spend: ${baselineText}
- Focus Area: ${focusArea}
- Category: ${insight.category}

Specific Questions:
${questionsSection}

Please provide a comprehensive analysis addressing these questions with data-driven insights.`
  }
  
  /**
   * Get insights summary for chat context (all insights)
   */
  static async getInsightsSummaryContext(): Promise<string> {
    const insights = await this.loadAllInsights()
    
    if (insights.length === 0) {
      return 'No insights available in the system.'
    }
    
    const summaryLines = insights.map(insight => {
      const savings = insight.savings_lower_bound && insight.savings_upper_bound
        ? `$${(insight.savings_lower_bound / 1000).toFixed(0)}K-$${(insight.savings_upper_bound / 1000).toFixed(0)}K`
        : insight.savings_amount
        ? `$${(insight.savings_amount / 1000).toFixed(0)}K`
        : 'TBD'
      
      return `- **Insight #${insight.id}**: ${insight.title} (${insight.category}) - ${savings} potential savings`
    })
    
    return `
# Available Insights Portfolio

We have ${insights.length} approved insights representing potential cost savings opportunities:

${summaryLines.join('\n')}

Total Portfolio Value: $${(insights.reduce((sum, i) => sum + (i.savings_amount || i.savings_lower_bound || 0), 0) / 1000).toFixed(0)}K - $${(insights.reduce((sum, i) => sum + (i.savings_amount || i.savings_upper_bound || 0), 0) / 1000).toFixed(0)}K annually

You can ask me about any specific insight by its number or topic.
    `.trim()
  }
  
  /**
   * Match query to relevant insights
   */
  static async findRelevantInsights(query: string): Promise<InsightContext[]> {
    const insights = await this.loadAllInsights()
    const normalized = query.toLowerCase()
    
    // Check for insight ID references
    const idMatch = query.match(/insight\s*#?(\d+)/i)
    if (idMatch) {
      const id = parseInt(idMatch[1])
      const insight = insights.find(i => i.id === id)
      return insight ? [insight] : []
    }
    
    // Semantic search
    const matches = insights.filter(insight => {
      const titleMatch = insight.title.toLowerCase().includes(normalized)
      const summaryMatch = insight.executive_summary?.toLowerCase().includes(normalized)
      const categoryMatch = insight.category.toLowerCase().includes(normalized)
      const entityMatch = insight.hfm_entity?.toLowerCase().includes(normalized)
      
      return titleMatch || summaryMatch || categoryMatch || entityMatch
    })
    
    return matches.slice(0, 5) // Return top 5 matches
  }
}
