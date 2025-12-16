/**
 * ContextToolkit - Runtime context retrieval for Text-to-SQL agent
 * 
 * Provides hybrid search capabilities to retrieve:
 * - Query patterns (semantic + entity matching)
 * - Metric definitions
 * - Join paths
 * - Business rules and gotchas
 * - Live schema introspection
 */

import Database from '@/lib/database';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { SCHEMA_REGISTRY, type SchemaTable, type QueryPattern } from '@/lib/query-pipeline/schema-registry';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || '');

export interface DetectedEntity {
  type: 'table' | 'column' | 'metric' | 'dimension' | 'time_period' | 'value';
  value: string;
  confidence: number;
  source: string;
}

export interface RetrievedPattern {
  id: number;
  patternName: string;
  naturalLanguageQuery: string;
  intentCategory: string;
  sqlTemplate: string;
  requiredTables: string[];
  queryType: string;
  similarity: number;
  successCount: number;
  avgJudgeScore: number | null;
}

export interface MetricDefinition {
  id: number;
  metricName: string;
  displayName: string;
  description: string;
  baseTable: string;
  aggregationColumn: string;
  aggregationFunction: string;
  calculationFormula: string | null;
  defaultFilters: Record<string, any>;
  gotchas: string[];
  category: string;
}

export interface JoinPath {
  id: number;
  pathName: string;
  sourceTable: string;
  targetTable: string;
  joinType: string;
  joinCondition: string;
  useCases: string[];
  gotchas: string[];
  isPreferred: boolean;
}

export interface QueryRule {
  id: number;
  ruleName: string;
  description: string;
  ruleType: string;
  appliesToTables: string[];
  appliesToColumns: string[];
  appliesToIntents: string[];
  condition: string | null;
  action: string;
  sqlSnippet: string | null;
  priority: number;
  isMandatory: boolean;
}

export interface RuntimeContext {
  query: string;
  detectedEntities: DetectedEntity[];
  matchedPatterns: RetrievedPattern[];
  relevantMetrics: MetricDefinition[];
  applicableJoinPaths: JoinPath[];
  applicableRules: QueryRule[];
  schemaContext: SchemaTable[];
  constraints: string[];
  gotchas: string[];
}

export class ContextToolkit {
  
  /**
   * Generate embedding for a query using Google's text-embedding model
   */
  private static async generateEmbedding(text: string): Promise<number[]> {
    try {
      const model = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const result = await model.embedContent(text);
      return result.embedding.values;
    } catch (error) {
      console.error('[ContextToolkit] Embedding generation failed:', error);
      return [];
    }
  }
  
  /**
   * Detect entities (tables, columns, metrics, dimensions) from the query
   */
  static detectEntities(query: string): DetectedEntity[] {
    const entities: DetectedEntity[] = [];
    const normalizedQuery = query.toLowerCase();
    
    // Detect tables from schema registry
    for (const table of SCHEMA_REGISTRY) {
      const tableTerms = [table.tableName.toLowerCase(), ...table.naturalLanguageTerms.map(t => t.toLowerCase())];
      for (const term of tableTerms) {
        if (normalizedQuery.includes(term)) {
          entities.push({
            type: 'table',
            value: table.tableName,
            confidence: 0.9,
            source: `schema_registry:${term}`
          });
          break;
        }
      }
      
      // Detect columns
      for (const column of table.columns) {
        const columnTerms = [column.columnName.toLowerCase(), ...column.naturalLanguageTerms.map(t => t.toLowerCase())];
        for (const term of columnTerms) {
          if (normalizedQuery.includes(term) && term.length > 3) {
            entities.push({
              type: 'column',
              value: `${table.tableName}.${column.columnName}`,
              confidence: 0.8,
              source: `schema_registry:${term}`
            });
            break;
          }
        }
      }
    }
    
    // Detect time periods
    const yearPattern = /\b(20\d{2}|FY\s*20\d{2})\b/gi;
    const quarterPattern = /\bQ[1-4]\b/gi;
    const monthPattern = /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi;
    
    let match;
    while ((match = yearPattern.exec(query)) !== null) {
      entities.push({
        type: 'time_period',
        value: match[0].replace(/\s/g, ''),
        confidence: 0.95,
        source: 'pattern:year'
      });
    }
    
    while ((match = quarterPattern.exec(query)) !== null) {
      entities.push({
        type: 'time_period',
        value: match[0].toUpperCase(),
        confidence: 0.95,
        source: 'pattern:quarter'
      });
    }
    
    while ((match = monthPattern.exec(query)) !== null) {
      entities.push({
        type: 'time_period',
        value: match[0],
        confidence: 0.9,
        source: 'pattern:month'
      });
    }
    
    // Detect dimension values (entities like LEAsheville)
    const entityPattern = /\b(LE[A-Za-z]+ville|LE[A-Za-z]+Other|LE[A-Za-z]+Svc)\b/gi;
    while ((match = entityPattern.exec(query)) !== null) {
      entities.push({
        type: 'dimension',
        value: match[0],
        confidence: 0.9,
        source: 'pattern:hfm_entity'
      });
    }
    
    // Detect numeric values
    const amountPattern = /\$[\d,]+(?:\.\d{2})?[KMB]?|\d+(?:,\d{3})*(?:\.\d{2})?[KMB]?/gi;
    while ((match = amountPattern.exec(query)) !== null) {
      entities.push({
        type: 'value',
        value: match[0],
        confidence: 0.85,
        source: 'pattern:amount'
      });
    }
    
    // Deduplicate
    const seen = new Set<string>();
    return entities.filter(e => {
      const key = `${e.type}:${e.value}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  
  /**
   * Retrieve similar query patterns using hybrid search
   */
  static async retrievePatterns(
    query: string, 
    detectedEntities: DetectedEntity[],
    limit: number = 5
  ): Promise<RetrievedPattern[]> {
    const client = await Database.getClient();
    
    try {
      // Generate query embedding
      const embedding = await this.generateEmbedding(query);
      
      if (embedding.length === 0) {
        // Fallback to keyword-based search
        console.log('[ContextToolkit] Embedding failed, using keyword search');
        return this.keywordPatternSearch(client, query, limit);
      }
      
      // Hybrid search: semantic similarity + entity overlap
      const result = await client.query(`
        WITH semantic_matches AS (
          SELECT 
            id,
            pattern_name,
            natural_language_query,
            intent_category,
            COALESCE(sql_template, suggested_sql) as sql_template,
            COALESCE(required_tables, required_fields) as required_tables,
            query_type,
            success_count,
            avg_judge_score,
            1 - (embedding <=> $1::vector) as similarity
          FROM query_patterns
          WHERE status = 'active' OR status IS NULL
          ORDER BY embedding <=> $1::vector
          LIMIT $2
        )
        SELECT * FROM semantic_matches
        WHERE similarity > 0.3
        ORDER BY similarity DESC
      `, [`[${embedding.join(',')}]`, limit * 2]);
      
      return result.rows.map(row => ({
        id: row.id,
        patternName: row.pattern_name,
        naturalLanguageQuery: row.natural_language_query,
        intentCategory: row.intent_category,
        sqlTemplate: row.sql_template || '',
        requiredTables: row.required_tables || [],
        queryType: row.query_type || 'general',
        similarity: parseFloat(row.similarity) || 0,
        successCount: row.success_count || 0,
        avgJudgeScore: row.avg_judge_score ? parseFloat(row.avg_judge_score) : null
      })).slice(0, limit);
      
    } catch (error) {
      console.error('[ContextToolkit] Pattern retrieval error:', error);
      return [];
    } finally {
      client.release();
    }
  }
  
  /**
   * Keyword-based pattern search fallback
   */
  private static async keywordPatternSearch(
    client: any, 
    query: string, 
    limit: number
  ): Promise<RetrievedPattern[]> {
    const keywords = query.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    
    if (keywords.length === 0) return [];
    
    const keywordConditions = keywords.map((_, i) => 
      `LOWER(natural_language_query) LIKE $${i + 1}`
    ).join(' OR ');
    
    const params = keywords.map(k => `%${k}%`);
    params.push(limit.toString());
    
    const result = await client.query(`
      SELECT 
        id,
        pattern_name,
        natural_language_query,
        intent_category,
        COALESCE(sql_template, suggested_sql) as sql_template,
        COALESCE(required_tables, required_fields) as required_tables,
        query_type,
        success_count,
        avg_judge_score
      FROM query_patterns
      WHERE (${keywordConditions})
        AND (status = 'active' OR status IS NULL)
      LIMIT $${keywords.length + 1}
    `, params);
    
    return result.rows.map((row: any) => ({
      id: row.id,
      patternName: row.pattern_name,
      naturalLanguageQuery: row.natural_language_query,
      intentCategory: row.intent_category,
      sqlTemplate: row.sql_template || '',
      requiredTables: row.required_tables || [],
      queryType: row.query_type || 'general',
      similarity: 0.5,
      successCount: row.success_count || 0,
      avgJudgeScore: row.avg_judge_score ? parseFloat(row.avg_judge_score) : null
    }));
  }
  
  /**
   * Retrieve relevant metric definitions
   */
  static async retrieveMetrics(
    query: string,
    detectedEntities: DetectedEntity[]
  ): Promise<MetricDefinition[]> {
    const client = await Database.getClient();
    
    try {
      // Generate embedding for semantic search
      const embedding = await this.generateEmbedding(query);
      
      let result;
      if (embedding.length > 0) {
        result = await client.query(`
          SELECT 
            id,
            metric_name,
            display_name,
            description,
            base_table,
            aggregation_column,
            aggregation_function,
            calculation_formula,
            default_filters,
            gotchas,
            category,
            1 - (embedding <=> $1::vector) as similarity
          FROM metric_definitions
          WHERE status = 'active'
          ORDER BY embedding <=> $1::vector
          LIMIT 5
        `, [`[${embedding.join(',')}]`]);
      } else {
        // Fallback to keyword search
        const keywords = query.toLowerCase().split(/\s+/).filter(w => w.length > 3);
        const likeConditions = keywords.map((_, i) => 
          `(LOWER(metric_name) LIKE $${i+1} OR LOWER(description) LIKE $${i+1})`
        ).join(' OR ');
        
        if (keywords.length === 0) return [];
        
        result = await client.query(`
          SELECT 
            id, metric_name, display_name, description,
            base_table, aggregation_column, aggregation_function,
            calculation_formula, default_filters, gotchas, category
          FROM metric_definitions
          WHERE status = 'active' AND (${likeConditions})
          LIMIT 5
        `, keywords.map(k => `%${k}%`));
      }
      
      return result.rows.map(row => ({
        id: row.id,
        metricName: row.metric_name,
        displayName: row.display_name,
        description: row.description,
        baseTable: row.base_table,
        aggregationColumn: row.aggregation_column,
        aggregationFunction: row.aggregation_function,
        calculationFormula: row.calculation_formula,
        defaultFilters: row.default_filters || {},
        gotchas: row.gotchas || [],
        category: row.category
      }));
      
    } catch (error) {
      console.error('[ContextToolkit] Metric retrieval error:', error);
      return [];
    } finally {
      client.release();
    }
  }
  
  /**
   * Retrieve applicable join paths for detected tables
   */
  static async retrieveJoinPaths(
    detectedTables: string[]
  ): Promise<JoinPath[]> {
    if (detectedTables.length === 0) return [];
    
    const client = await Database.getClient();
    
    try {
      const placeholders = detectedTables.map((_, i) => `$${i + 1}`).join(', ');
      
      const result = await client.query(`
        SELECT 
          id, path_name, source_table, target_table,
          join_type, join_condition, use_cases, gotchas, is_preferred
        FROM join_paths
        WHERE status = 'active'
          AND (source_table IN (${placeholders}) OR target_table IN (${placeholders}))
        ORDER BY is_preferred DESC
      `, detectedTables);
      
      return result.rows.map(row => ({
        id: row.id,
        pathName: row.path_name,
        sourceTable: row.source_table,
        targetTable: row.target_table,
        joinType: row.join_type,
        joinCondition: row.join_condition,
        useCases: row.use_cases || [],
        gotchas: row.gotchas || [],
        isPreferred: row.is_preferred
      }));
      
    } catch (error) {
      console.error('[ContextToolkit] Join path retrieval error:', error);
      return [];
    } finally {
      client.release();
    }
  }
  
  /**
   * Retrieve applicable business rules
   */
  static async retrieveRules(
    detectedEntities: DetectedEntity[],
    intentCategory?: string
  ): Promise<QueryRule[]> {
    const client = await Database.getClient();
    
    try {
      const tables = detectedEntities.filter(e => e.type === 'table').map(e => e.value);
      const columns = detectedEntities.filter(e => e.type === 'column').map(e => e.value.split('.')[1]);
      
      // Build dynamic query based on what's detected
      let conditions: string[] = [];
      let params: any[] = [];
      let paramIndex = 1;
      
      if (tables.length > 0) {
        conditions.push(`applies_to_tables && $${paramIndex}::text[]`);
        params.push(tables);
        paramIndex++;
      }
      
      if (columns.length > 0) {
        conditions.push(`applies_to_columns && $${paramIndex}::text[]`);
        params.push(columns);
        paramIndex++;
      }
      
      if (intentCategory) {
        conditions.push(`applies_to_intents && ARRAY[$${paramIndex}]`);
        params.push(intentCategory);
        paramIndex++;
      }
      
      const whereClause = conditions.length > 0 
        ? `AND (${conditions.join(' OR ')})` 
        : '';
      
      const result = await client.query(`
        SELECT 
          id, rule_name, description, rule_type,
          applies_to_tables, applies_to_columns, applies_to_intents,
          condition, action, sql_snippet, priority, is_mandatory
        FROM query_rules
        WHERE status = 'active' ${whereClause}
        ORDER BY priority DESC, is_mandatory DESC
        LIMIT 10
      `, params);
      
      return result.rows.map(row => ({
        id: row.id,
        ruleName: row.rule_name,
        description: row.description,
        ruleType: row.rule_type,
        appliesToTables: row.applies_to_tables || [],
        appliesToColumns: row.applies_to_columns || [],
        appliesToIntents: row.applies_to_intents || [],
        condition: row.condition,
        action: row.action,
        sqlSnippet: row.sql_snippet,
        priority: row.priority,
        isMandatory: row.is_mandatory
      }));
      
    } catch (error) {
      console.error('[ContextToolkit] Rule retrieval error:', error);
      return [];
    } finally {
      client.release();
    }
  }
  
  /**
   * Get relevant schema context from the registry
   */
  static getSchemaContext(detectedEntities: DetectedEntity[]): SchemaTable[] {
    const detectedTableNames = detectedEntities
      .filter(e => e.type === 'table')
      .map(e => e.value.toLowerCase());
    
    if (detectedTableNames.length === 0) {
      // Return commonly used tables if nothing specific detected
      return SCHEMA_REGISTRY.filter(t => 
        ['baanspending', 'coupaspending', 'baan_coupa_matched'].includes(t.tableName)
      );
    }
    
    return SCHEMA_REGISTRY.filter(t => 
      detectedTableNames.includes(t.tableName.toLowerCase())
    );
  }
  
  /**
   * Collect all gotchas from various sources
   */
  static collectGotchas(
    metrics: MetricDefinition[],
    joinPaths: JoinPath[],
    rules: QueryRule[]
  ): string[] {
    const gotchas: string[] = [];
    
    // From metrics
    for (const metric of metrics) {
      gotchas.push(...metric.gotchas);
    }
    
    // From join paths
    for (const jp of joinPaths) {
      gotchas.push(...jp.gotchas);
    }
    
    // From rules (gotcha type)
    for (const rule of rules.filter(r => r.ruleType === 'gotcha')) {
      if (rule.action) gotchas.push(rule.action);
    }
    
    return [...new Set(gotchas)];
  }
  
  /**
   * Main entry point: Retrieve full runtime context for a query
   */
  static async retrieveContext(query: string): Promise<RuntimeContext> {
    console.log(`[ContextToolkit] Retrieving context for: "${query.substring(0, 50)}..."`);
    
    // Step 1: Detect entities
    const detectedEntities = this.detectEntities(query);
    console.log(`[ContextToolkit] Detected ${detectedEntities.length} entities`);
    
    // Step 2: Retrieve patterns first (needed for intent category in rules)
    const patterns = await this.retrievePatterns(query, detectedEntities);
    
    // Step 3: Parallel retrieval from knowledge base (rules depend on patterns)
    const [metrics, joinPaths, rules] = await Promise.all([
      this.retrieveMetrics(query, detectedEntities),
      this.retrieveJoinPaths(
        detectedEntities.filter(e => e.type === 'table').map(e => e.value)
      ),
      this.retrieveRules(
        detectedEntities,
        patterns[0]?.intentCategory
      )
    ]);
    
    // Step 3: Get schema context
    const schemaContext = this.getSchemaContext(detectedEntities);
    
    // Step 4: Collect constraints and gotchas
    const constraints = rules
      .filter(r => r.ruleType === 'constraint' && r.isMandatory)
      .map(r => r.action);
    
    const gotchas = this.collectGotchas(metrics, joinPaths, rules);
    
    console.log(`[ContextToolkit] Retrieved: ${patterns.length} patterns, ${metrics.length} metrics, ${joinPaths.length} joins, ${rules.length} rules`);
    
    return {
      query,
      detectedEntities,
      matchedPatterns: patterns,
      relevantMetrics: metrics,
      applicableJoinPaths: joinPaths,
      applicableRules: rules,
      schemaContext,
      constraints,
      gotchas
    };
  }
  
  /**
   * Format context as a prompt string for LLM consumption
   */
  static formatContextForPrompt(context: RuntimeContext): string {
    const sections: string[] = [];
    
    // Detected entities
    if (context.detectedEntities.length > 0) {
      sections.push('## Detected Entities');
      for (const entity of context.detectedEntities) {
        sections.push(`- ${entity.type}: ${entity.value} (confidence: ${entity.confidence})`);
      }
    }
    
    // Best matching patterns
    if (context.matchedPatterns.length > 0) {
      sections.push('\n## Similar Query Patterns');
      for (const pattern of context.matchedPatterns.slice(0, 3)) {
        sections.push(`### Pattern: ${pattern.patternName}`);
        sections.push(`- Query: "${pattern.naturalLanguageQuery}"`);
        sections.push(`- Intent: ${pattern.intentCategory}`);
        if (pattern.sqlTemplate) {
          sections.push(`- SQL Template:\n\`\`\`sql\n${pattern.sqlTemplate}\n\`\`\``);
        }
        sections.push(`- Similarity: ${(pattern.similarity * 100).toFixed(1)}%`);
      }
    }
    
    // Relevant metrics
    if (context.relevantMetrics.length > 0) {
      sections.push('\n## Relevant Metrics');
      for (const metric of context.relevantMetrics) {
        sections.push(`### ${metric.displayName || metric.metricName}`);
        sections.push(`- Table: ${metric.baseTable}`);
        sections.push(`- Calculation: ${metric.aggregationFunction}(${metric.aggregationColumn})`);
        if (metric.gotchas.length > 0) {
          sections.push(`- Gotchas: ${metric.gotchas.join('; ')}`);
        }
      }
    }
    
    // Join paths
    if (context.applicableJoinPaths.length > 0) {
      sections.push('\n## Applicable Join Paths');
      for (const jp of context.applicableJoinPaths) {
        sections.push(`- ${jp.sourceTable} → ${jp.targetTable}: ${jp.joinCondition}${jp.isPreferred ? ' (PREFERRED)' : ''}`);
      }
    }
    
    // Rules and constraints
    if (context.constraints.length > 0) {
      sections.push('\n## Mandatory Constraints');
      for (const constraint of context.constraints) {
        sections.push(`- ${constraint}`);
      }
    }
    
    // Gotchas
    if (context.gotchas.length > 0) {
      sections.push('\n## Important Gotchas');
      for (const gotcha of context.gotchas) {
        sections.push(`- ⚠️ ${gotcha}`);
      }
    }
    
    // Schema context summary
    if (context.schemaContext.length > 0) {
      sections.push('\n## Available Tables');
      for (const table of context.schemaContext) {
        const columns = table.columns.slice(0, 5).map(c => c.columnName).join(', ');
        sections.push(`- ${table.tableName}: ${table.description}`);
        sections.push(`  Columns: ${columns}${table.columns.length > 5 ? '...' : ''}`);
      }
    }
    
    return sections.join('\n');
  }
}
