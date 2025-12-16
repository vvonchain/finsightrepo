/**
 * EvalBootstrapper - Seeds Knowledge Graph from existing eval queries
 * 
 * Parses the 106 existing eval queries with their responses and LLM judge scores
 * to populate the query_patterns table with proven patterns.
 */

import Database from '@/lib/database';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || '');

interface EvalQuery {
  id: number;
  queryText: string;
  category: string;
  expectedIntent: string;
}

interface EvalResponse {
  queryId: number;
  success: boolean;
  responseText: string;
  usedStrategy: string;
  executionTimeMs: number;
}

interface EvalScore {
  responseId: number;
  overallScore: number;
  accuracyScore: number;
  completenessScore: number;
  formattingScore: number;
  businessValueScore: number;
  judgeReasoning: string;
}

interface BootstrapResult {
  totalQueries: number;
  patternsCreated: number;
  metricsCreated: number;
  rulesCreated: number;
  errors: string[];
}

export class EvalBootstrapper {
  
  /**
   * Generate embedding for a text
   */
  private static async generateEmbedding(text: string): Promise<number[]> {
    try {
      const model = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const result = await model.embedContent(text);
      return result.embedding.values;
    } catch (error) {
      console.error('[EvalBootstrapper] Embedding generation failed:', error);
      return [];
    }
  }
  
  /**
   * Extract SQL from a response text
   */
  private static extractSQL(responseText: string): string | null {
    // Look for SQL in code blocks
    const sqlBlockMatch = responseText?.match(/```sql\n([\s\S]*?)\n```/);
    if (sqlBlockMatch) return sqlBlockMatch[1].trim();
    
    // Look for SELECT statements
    const selectMatch = responseText?.match(/(SELECT[\s\S]*?(?:;|$))/i);
    if (selectMatch) return selectMatch[1].trim();
    
    return null;
  }
  
  /**
   * Detect required tables from SQL
   */
  private static extractTablesFromSQL(sql: string): string[] {
    const tables: string[] = [];
    const tablePattern = /\b(FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
    
    let match;
    while ((match = tablePattern.exec(sql)) !== null) {
      const table = match[2].toLowerCase();
      if (!tables.includes(table) && !['select', 'where', 'and', 'or', 'on'].includes(table)) {
        tables.push(table);
      }
    }
    
    return tables;
  }
  
  /**
   * Classify query type from intent and query text
   */
  private static classifyQueryType(intent: string, queryText: string): string {
    const normalizedIntent = intent?.toLowerCase() || '';
    const normalizedQuery = queryText.toLowerCase();
    
    if (normalizedIntent.includes('temporal') || normalizedIntent.includes('time_series') ||
        normalizedQuery.includes('trend') || normalizedQuery.includes('monthly') || 
        normalizedQuery.includes('quarterly')) {
      return 'temporal';
    }
    
    if (normalizedIntent.includes('comparison') || normalizedIntent.includes('compare') ||
        normalizedQuery.includes('vs') || normalizedQuery.includes('compare')) {
      return 'comparison';
    }
    
    if (normalizedIntent.includes('ranking') || normalizedQuery.includes('top') || 
        normalizedQuery.includes('bottom') || normalizedQuery.includes('biggest')) {
      return 'ranking';
    }
    
    if (normalizedIntent.includes('aggregation') || normalizedQuery.includes('total') ||
        normalizedQuery.includes('average') || normalizedQuery.includes('sum')) {
      return 'aggregation';
    }
    
    if (normalizedIntent.includes('breakdown') || normalizedQuery.includes('by ') ||
        normalizedQuery.includes('breakdown')) {
      return 'breakdown';
    }
    
    return 'general';
  }
  
  /**
   * Determine complexity from query text and SQL
   */
  private static determineComplexity(queryText: string, sql: string | null): string {
    if (!sql) return 'simple';
    
    const sqlLower = sql.toLowerCase();
    
    // Complex indicators
    const hasJoins = /\bjoin\b/i.test(sql);
    const hasSubquery = /\(\s*select/i.test(sql);
    const hasWindow = /\bover\s*\(/i.test(sql);
    const hasCTE = /\bwith\b/i.test(sql);
    const hasMultipleAggregations = (sql.match(/\b(sum|avg|count|max|min)\s*\(/gi) || []).length > 2;
    
    const complexCount = [hasJoins, hasSubquery, hasWindow, hasCTE, hasMultipleAggregations]
      .filter(Boolean).length;
    
    if (complexCount >= 3) return 'complex';
    if (complexCount >= 1) return 'moderate';
    return 'simple';
  }
  
  /**
   * Load all eval queries with their responses and scores
   */
  private static async loadEvalData(client: any): Promise<{
    queries: EvalQuery[];
    responses: Map<number, EvalResponse>;
    scores: Map<number, EvalScore>;
  }> {
    // Load queries
    const queriesResult = await client.query(`
      SELECT id, query_text, category, expected_intent
      FROM eval_queries
      ORDER BY id
    `);
    
    const queries: EvalQuery[] = queriesResult.rows.map((row: any) => ({
      id: row.id,
      queryText: row.query_text,
      category: row.category,
      expectedIntent: row.expected_intent
    }));
    
    // Load responses (get the most recent successful one for each query)
    const responsesResult = await client.query(`
      SELECT DISTINCT ON (query_id)
        id, query_id, success, response_text, used_strategy, execution_time_ms
      FROM eval_responses
      WHERE success = true
      ORDER BY query_id, created_at DESC
    `);
    
    const responses = new Map<number, EvalResponse>();
    for (const row of responsesResult.rows) {
      responses.set(row.query_id, {
        queryId: row.query_id,
        success: row.success,
        responseText: row.response_text,
        usedStrategy: row.used_strategy,
        executionTimeMs: row.execution_time_ms
      });
    }
    
    // Load scores
    const scoresResult = await client.query(`
      SELECT 
        er.query_id,
        es.overall_score, es.accuracy_score, es.completeness_score,
        es.formatting_score, es.business_value_score, es.judge_reasoning
      FROM eval_scores es
      JOIN eval_responses er ON es.response_id = er.id
      ORDER BY er.query_id, es.created_at DESC
    `);
    
    const scores = new Map<number, EvalScore>();
    for (const row of scoresResult.rows) {
      if (!scores.has(row.query_id)) {
        scores.set(row.query_id, {
          responseId: row.response_id,
          overallScore: parseFloat(row.overall_score) || 0,
          accuracyScore: parseFloat(row.accuracy_score) || 0,
          completenessScore: parseFloat(row.completeness_score) || 0,
          formattingScore: parseFloat(row.formatting_score) || 0,
          businessValueScore: parseFloat(row.business_value_score) || 0,
          judgeReasoning: row.judge_reasoning
        });
      }
    }
    
    return { queries, responses, scores };
  }
  
  /**
   * Create a query pattern from an eval query
   */
  private static async createPattern(
    client: any,
    query: EvalQuery,
    response: EvalResponse | undefined,
    score: EvalScore | undefined
  ): Promise<boolean> {
    try {
      // Extract SQL from response
      const sql = response ? this.extractSQL(response.responseText) : null;
      const tables = sql ? this.extractTablesFromSQL(sql) : [];
      const queryType = this.classifyQueryType(query.expectedIntent, query.queryText);
      const complexity = this.determineComplexity(query.queryText, sql);
      
      // Generate embedding
      const embedding = await this.generateEmbedding(query.queryText);
      
      // Calculate success metrics
      const avgScore = score ? score.overallScore : null;
      
      // Check if pattern already exists
      const existingCheck = await client.query(`
        SELECT id FROM query_patterns 
        WHERE source_query_id = $1 OR pattern_name = $2
      `, [query.id, `eval_${query.id}`]);
      
      if (existingCheck.rows.length > 0) {
        // Update existing
        await client.query(`
          UPDATE query_patterns SET
            natural_language_query = $1,
            intent_category = $2,
            sql_template = $3,
            required_tables = $4,
            query_type = $5,
            complexity = $6,
            avg_judge_score = $7,
            embedding = $8,
            updated_at = NOW()
          WHERE source_query_id = $9 OR pattern_name = $10
        `, [
          query.queryText,
          query.expectedIntent,
          sql,
          tables,
          queryType,
          complexity,
          avgScore,
          embedding.length > 0 ? `[${embedding.join(',')}]` : null,
          query.id,
          `eval_${query.id}`
        ]);
      } else {
        // Insert new
        await client.query(`
          INSERT INTO query_patterns (
            pattern_name, natural_language_query, intent_category,
            sql_template, required_tables, query_type, complexity,
            source, source_query_id, avg_judge_score, embedding, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          `eval_${query.id}`,
          query.queryText,
          query.expectedIntent,
          sql,
          tables,
          queryType,
          complexity,
          'eval',
          query.id,
          avgScore,
          embedding.length > 0 ? `[${embedding.join(',')}]` : null,
          'active'
        ]);
      }
      
      return true;
    } catch (error) {
      console.error(`[EvalBootstrapper] Error creating pattern for query ${query.id}:`, error);
      return false;
    }
  }
  
  /**
   * Bootstrap common metric definitions based on eval queries
   */
  private static async bootstrapMetrics(client: any): Promise<number> {
    const metrics = [
      {
        name: 'total_spend',
        displayName: 'Total Spend',
        description: 'Sum of all spending/procurement amounts',
        baseTable: 'coupaspending',
        aggregationColumn: 'reporting_total',
        aggregationFunction: 'SUM',
        category: 'Spend Intelligence',
        gotchas: ['Use coupaspending for total spend queries, not baanspending', 'reporting_total is in USD']
      },
      {
        name: 'supplier_spend',
        displayName: 'Supplier Spend',
        description: 'Total spending by supplier/vendor',
        baseTable: 'baanspending',
        aggregationColumn: 'reporting_total',
        aggregationFunction: 'SUM',
        category: 'Spend Intelligence',
        gotchas: ['Use baanspending for supplier analysis', 'Supplier names may have variations']
      },
      {
        name: 'commodity_spend',
        displayName: 'Commodity Spend',
        description: 'Total spending by commodity/category',
        baseTable: 'baanspending',
        aggregationColumn: 'reporting_total',
        aggregationFunction: 'SUM',
        category: 'Spend Intelligence',
        gotchas: ['Professional Services is a commodity, Professional Fees is a FIM Account']
      },
      {
        name: 'yoy_change',
        displayName: 'Year-over-Year Change',
        description: 'Percentage change in spend between years',
        baseTable: 'coupaspending',
        aggregationColumn: 'reporting_total',
        aggregationFunction: 'SUM',
        calculationFormula: '((current_year - prior_year) / prior_year) * 100',
        category: 'Spend Intelligence',
        gotchas: ['Requires two years of data', 'Handle division by zero for new categories']
      },
      {
        name: 'average_invoice',
        displayName: 'Average Invoice Amount',
        description: 'Average invoice/transaction amount',
        baseTable: 'baanspending',
        aggregationColumn: 'reporting_total',
        aggregationFunction: 'AVG',
        category: 'Spend Intelligence',
        gotchas: ['Excludes zero-value invoices for meaningful average']
      }
    ];
    
    let created = 0;
    
    for (const metric of metrics) {
      try {
        // Generate embedding
        const embedding = await this.generateEmbedding(
          `${metric.name} ${metric.displayName} ${metric.description}`
        );
        
        await client.query(`
          INSERT INTO metric_definitions (
            metric_name, display_name, description,
            base_table, aggregation_column, aggregation_function,
            calculation_formula, category, gotchas, embedding, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active')
          ON CONFLICT (metric_name) DO UPDATE SET
            display_name = EXCLUDED.display_name,
            description = EXCLUDED.description,
            gotchas = EXCLUDED.gotchas,
            embedding = EXCLUDED.embedding,
            updated_at = NOW()
        `, [
          metric.name,
          metric.displayName,
          metric.description,
          metric.baseTable,
          metric.aggregationColumn,
          metric.aggregationFunction,
          metric.calculationFormula || null,
          metric.category,
          metric.gotchas,
          embedding.length > 0 ? `[${embedding.join(',')}]` : null
        ]);
        
        created++;
      } catch (error) {
        console.error(`[EvalBootstrapper] Error creating metric ${metric.name}:`, error);
      }
    }
    
    return created;
  }
  
  /**
   * Bootstrap common join paths
   */
  private static async bootstrapJoinPaths(client: any): Promise<number> {
    const joinPaths = [
      {
        name: 'baan_to_coupa_matched',
        source: 'baanspending',
        target: 'baan_coupa_matched',
        joinType: 'INNER',
        condition: 'baanspending.id = baan_coupa_matched.baan_id',
        useCases: ['Cross-dimensional supplier-entity analysis', 'Entity breakdown by supplier'],
        gotchas: ['Not all baan records have matches', 'Use LEFT JOIN to include unmatched'],
        isPreferred: true
      },
      {
        name: 'coupa_to_baan_matched',
        source: 'coupaspending',
        target: 'baan_coupa_matched',
        joinType: 'INNER',
        condition: 'coupaspending.id = baan_coupa_matched.coupa_id',
        useCases: ['Cross-dimensional entity-supplier analysis'],
        gotchas: ['Match rate varies by entity'],
        isPreferred: true
      }
    ];
    
    let created = 0;
    
    for (const jp of joinPaths) {
      try {
        await client.query(`
          INSERT INTO join_paths (
            path_name, source_table, target_table,
            join_type, join_condition, use_cases, gotchas, is_preferred, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
          ON CONFLICT (source_table, target_table, join_condition) DO UPDATE SET
            use_cases = EXCLUDED.use_cases,
            gotchas = EXCLUDED.gotchas,
            is_preferred = EXCLUDED.is_preferred,
            updated_at = NOW()
        `, [
          jp.name,
          jp.source,
          jp.target,
          jp.joinType,
          jp.condition,
          jp.useCases,
          jp.gotchas,
          jp.isPreferred
        ]);
        
        created++;
      } catch (error) {
        console.error(`[EvalBootstrapper] Error creating join path ${jp.name}:`, error);
      }
    }
    
    return created;
  }
  
  /**
   * Bootstrap common query rules
   */
  private static async bootstrapRules(client: any): Promise<number> {
    const rules = [
      {
        name: 'total_spend_use_coupa',
        description: 'Use coupaspending for total/overall spend queries',
        ruleType: 'constraint',
        appliesToIntents: ['aggregation', 'total_spend'],
        condition: 'Query asks for total or overall spend',
        action: 'Use coupaspending table instead of baanspending',
        isMandatory: true,
        priority: 90
      },
      {
        name: 'supplier_use_baan',
        description: 'Use baanspending for supplier analysis',
        ruleType: 'constraint',
        appliesToIntents: ['supplier_ranking', 'supplier_analysis'],
        condition: 'Query asks about suppliers or vendors',
        action: 'Use baanspending table which has supplier column',
        isMandatory: true,
        priority: 90
      },
      {
        name: 'professional_services_gotcha',
        description: 'Professional Services is a commodity, not FIM Account',
        ruleType: 'gotcha',
        appliesToColumns: ['commodity', 'fim_account'],
        condition: 'Query mentions Professional Services',
        action: 'Use commodity column in baanspending, not fim_account. Professional Fees is the FIM Account name.',
        isMandatory: false,
        priority: 80
      },
      {
        name: 'row_limit_default',
        description: 'Always apply row limits to prevent excessive results',
        ruleType: 'constraint',
        appliesToIntents: ['ranking', 'listing'],
        condition: 'Query does not specify a limit',
        action: 'Add LIMIT 100 to prevent unbounded result sets',
        sqlSnippet: 'LIMIT 100',
        isMandatory: true,
        priority: 50
      },
      {
        name: 'fiscal_year_filter',
        description: 'Apply fiscal year filter when year is mentioned',
        ruleType: 'filter',
        appliesToColumns: ['year', 'fiscal_year'],
        condition: 'Query mentions a specific year',
        action: 'Add WHERE year = <extracted_year> filter',
        isMandatory: false,
        priority: 70
      }
    ];
    
    let created = 0;
    
    for (const rule of rules) {
      try {
        // Generate embedding
        const embedding = await this.generateEmbedding(
          `${rule.name} ${rule.description} ${rule.action}`
        );
        
        await client.query(`
          INSERT INTO query_rules (
            rule_name, description, rule_type,
            applies_to_columns, applies_to_intents,
            condition, action, sql_snippet,
            priority, is_mandatory, embedding, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active')
          ON CONFLICT DO NOTHING
        `, [
          rule.name,
          rule.description,
          rule.ruleType,
          rule.appliesToColumns || [],
          rule.appliesToIntents || [],
          rule.condition,
          rule.action,
          rule.sqlSnippet || null,
          rule.priority,
          rule.isMandatory,
          embedding.length > 0 ? `[${embedding.join(',')}]` : null
        ]);
        
        created++;
      } catch (error) {
        console.error(`[EvalBootstrapper] Error creating rule ${rule.name}:`, error);
      }
    }
    
    return created;
  }
  
  /**
   * Main entry point: Bootstrap the Knowledge Graph from eval data
   */
  static async bootstrap(): Promise<BootstrapResult> {
    console.log('[EvalBootstrapper] Starting Knowledge Graph bootstrap...');
    
    const client = await Database.getClient();
    const errors: string[] = [];
    let patternsCreated = 0;
    
    try {
      // Load eval data
      console.log('[EvalBootstrapper] Loading eval data...');
      const { queries, responses, scores } = await this.loadEvalData(client);
      console.log(`[EvalBootstrapper] Loaded ${queries.length} queries, ${responses.size} responses, ${scores.size} scores`);
      
      // Create patterns from eval queries
      console.log('[EvalBootstrapper] Creating query patterns...');
      for (const query of queries) {
        const response = responses.get(query.id);
        const score = scores.get(query.id);
        
        const success = await this.createPattern(client, query, response, score);
        if (success) patternsCreated++;
        
        // Small delay to avoid rate limiting on embeddings
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      // Bootstrap metrics
      console.log('[EvalBootstrapper] Creating metric definitions...');
      const metricsCreated = await this.bootstrapMetrics(client);
      
      // Bootstrap join paths
      console.log('[EvalBootstrapper] Creating join paths...');
      const joinPathsCreated = await this.bootstrapJoinPaths(client);
      
      // Bootstrap rules
      console.log('[EvalBootstrapper] Creating query rules...');
      const rulesCreated = await this.bootstrapRules(client);
      
      console.log('[EvalBootstrapper] Bootstrap complete!');
      console.log(`  Patterns: ${patternsCreated}`);
      console.log(`  Metrics: ${metricsCreated}`);
      console.log(`  Join Paths: ${joinPathsCreated}`);
      console.log(`  Rules: ${rulesCreated}`);
      
      return {
        totalQueries: queries.length,
        patternsCreated,
        metricsCreated,
        rulesCreated,
        errors
      };
      
    } catch (error) {
      console.error('[EvalBootstrapper] Bootstrap failed:', error);
      errors.push(String(error));
      return {
        totalQueries: 0,
        patternsCreated: 0,
        metricsCreated: 0,
        rulesCreated: 0,
        errors
      };
    } finally {
      client.release();
    }
  }
}
