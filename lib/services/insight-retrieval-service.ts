import { Database } from '@/lib/database'

export interface InsightRetrievalResult {
  data: any[]
  sql: string
  params: any[]
  executionTimeMs: number
  tablesAccessed: string[]
}

export class InsightRetrievalService {
  private static readonly ALLOWED_TABLES = new Set([
    'ai_insights',
    'ai_insights_backup',
    'ai_insights_backup_20251120',
    'evidence_approvals',
    'evidence_references',
    'insight_evidence_files'
  ])

  private static readonly RESTRICTED_TABLES = new Set([
    'fact_p2p_unified',
    'baanspending',
    'coupaspending',
    'sapspending',
    'dimension_values',
    'table_metadata',
    'table_relationships',
    'mv_hierarchy_paths',
    'mv_dimension_aggregates',
    'mv_monthly_commodity_spend',
    'mv_monthly_supplier_spend',
    'mv_monthly_vendor_spend',
    'mv_monthly_category_spend',
    'mv_yearly_summary',
    'users',
    'sessions',
    'accounts',
    'verifications'
  ])

  static validateTableAccess(sql: string): void {
    // SECURITY: Multi-layer validation approach
    // Layer 1: Sanitize and normalize SQL
    const sanitizedSql = this.sanitizeSQL(sql)
    
    // Layer 2: Check for restricted table references using word boundary matching
    // This catches ALL occurrences regardless of SQL syntax (FROM, JOIN, subquery, comma-separated, etc.)
    for (const restrictedTable of this.RESTRICTED_TABLES) {
      // Match the table name as a word boundary to avoid false positives
      // Also check for quoted versions
      const patterns = [
        new RegExp(`\\b${restrictedTable}\\b`, 'i'),
        new RegExp(`"${restrictedTable}"`, 'i')
      ]
      
      for (const pattern of patterns) {
        if (pattern.test(sanitizedSql)) {
          throw new Error(
            `INSIGHT MODE SECURITY ERROR: Access to table "${restrictedTable}" is denied. ` +
            `Only ${Array.from(this.ALLOWED_TABLES).join(', ')} are allowed in Insight Mode.`
          )
        }
      }
    }
    
    // Layer 3: Positive allowlist validation using regex extraction (for logging)
    const extractedTables = this.extractTablesFromSQL(sanitizedSql)
    for (const table of extractedTables) {
      if (!this.ALLOWED_TABLES.has(table)) {
        throw new Error(
          `INSIGHT MODE SECURITY ERROR: Access to table "${table}" is denied. ` +
          `Only ${Array.from(this.ALLOWED_TABLES).join(', ')} are allowed in Insight Mode.`
        )
      }
    }
  }

  private static sanitizeSQL(sql: string): string {
    // Remove block comments: /* ... */
    let sanitizedSql = sql.replace(/\/\*[\s\S]*?\*\//g, ' ')
    // Remove line comments: -- ...
    sanitizedSql = sanitizedSql.replace(/--[^\n\r]*/g, ' ')
    // Normalize whitespace around dots to prevent "schema . table" bypass
    sanitizedSql = sanitizedSql.replace(/\s*\.\s*/g, '.')
    // Normalize remaining whitespace
    sanitizedSql = sanitizedSql.replace(/\s+/g, ' ').toLowerCase()
    
    // Reject queries with backticks (MySQL style) or brackets (SQL Server style)
    if (/[`\[\]]/.test(sql)) {
      throw new Error(
        'INSIGHT MODE SECURITY ERROR: Invalid SQL syntax detected. ' +
        'Only PostgreSQL-style identifiers are allowed.'
      )
    }
    
    return sanitizedSql
  }

  private static extractTablesFromSQL(sql: string): Set<string> {
    const tables = new Set<string>()
    
    // Extract tables after FROM/JOIN keywords for logging and additional validation
    const tablePatterns = [
      // Unquoted: FROM table_name, FROM schema.table_name
      /\b(?:from|join)\s+(?:[a-z_][a-z0-9_]*\.)?([a-z_][a-z0-9_]*)/gi,
      // Quoted: FROM "table_name", FROM "schema"."table_name"
      /\b(?:from|join)\s+(?:"[^"]*"\.)?"([^"]+)"/gi,
      // Comma-separated tables: FROM table1, table2
      /,\s*(?:[a-z_][a-z0-9_]*\.)?([a-z_][a-z0-9_]*)/gi,
      // Quoted comma-separated: , "table_name"
      /,\s*(?:"[^"]*"\.)?"([^"]+)"/gi
    ]
    
    for (const regex of tablePatterns) {
      let match
      while ((match = regex.exec(sql)) !== null) {
        if (match[1]) {
          tables.add(match[1].toLowerCase())
        }
      }
    }
    
    // Also check for any remaining quoted identifiers
    const remainingQuotedRegex = /"([a-z_][a-z0-9_]*)"/gi
    let match
    while ((match = remainingQuotedRegex.exec(sql)) !== null) {
      tables.add(match[1].toLowerCase())
    }
    
    return tables
  }

  static async executeQuery(
    sql: string,
    params: any[] = []
  ): Promise<InsightRetrievalResult> {
    this.validateTableAccess(sql)
    
    const client = await Database.getClient()
    const startTime = Date.now()
    
    try {
      const result = await client.query(sql, params)
      const executionTimeMs = Date.now() - startTime
      
      const tablesAccessed = Array.from(this.extractTablesFromSQL(sql.toLowerCase()))
      
      return {
        data: result.rows,
        sql,
        params,
        executionTimeMs,
        tablesAccessed
      }
    } catch (error: any) {
      console.error('[InsightRetrievalService] Query execution failed:', error)
      throw error
    } finally {
      client.release()
    }
  }

  static async getInsightById(insightId: string): Promise<any | null> {
    const sql = `
      SELECT 
        id,
        category,
        title,
        summary,
        description,
        key_findings,
        recommendations,
        confidence,
        priority,
        impact,
        evidence_sql,
        evidence_summary,
        savings_amount,
        savings_lower_bound,
        savings_upper_bound,
        annualized_baseline,
        governance_status,
        hfm_entity,
        hfm_cost_groups,
        time_period_years,
        baseline_time_period,
        filter_metadata,
        artifact_id,
        created_at,
        deep_dive_json
      FROM ai_insights
      WHERE id = $1
    `
    
    const result = await this.executeQuery(sql, [insightId])
    return result.data[0] || null
  }

  static async getInsightEvidence(insightId: string): Promise<any[]> {
    const sql = `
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
      ORDER BY generated_at DESC
    `
    
    const result = await this.executeQuery(sql, [insightId])
    return result.data
  }

  static async getAllInsights(filters?: {
    category?: string
    governanceStatus?: string
    limit?: number
  }): Promise<any[]> {
    const params: any[] = []
    const whereClauses: string[] = []
    
    if (filters?.category) {
      params.push(filters.category)
      whereClauses.push(`category = $${params.length}`)
    }
    
    if (filters?.governanceStatus) {
      params.push(filters.governanceStatus)
      whereClauses.push(`governance_status = $${params.length}`)
    }
    
    const whereClause = whereClauses.length > 0 
      ? `WHERE ${whereClauses.join(' AND ')}`
      : ''
    
    const limitClause = filters?.limit 
      ? `LIMIT ${filters.limit}`
      : 'LIMIT 50'
    
    const sql = `
      SELECT 
        id,
        category,
        title,
        summary,
        confidence,
        priority,
        savings_amount,
        governance_status,
        hfm_entity,
        created_at
      FROM ai_insights
      ${whereClause}
      ORDER BY display_order ASC, created_at DESC
      ${limitClause}
    `
    
    const result = await this.executeQuery(sql, params)
    return result.data
  }

  static async searchInsights(searchTerm: string, limit: number = 20): Promise<any[]> {
    const sql = `
      SELECT 
        id,
        category,
        title,
        summary,
        description,
        confidence,
        savings_amount,
        governance_status,
        created_at
      FROM ai_insights
      WHERE 
        title ILIKE $1 OR
        summary ILIKE $1 OR
        description ILIKE $1
      ORDER BY 
        CASE 
          WHEN title ILIKE $1 THEN 1
          WHEN summary ILIKE $1 THEN 2
          ELSE 3
        END,
        created_at DESC
      LIMIT $2
    `
    
    const result = await this.executeQuery(sql, [`%${searchTerm}%`, limit])
    return result.data
  }
}
