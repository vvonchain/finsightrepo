/**
 * KnowledgeIngestion - Analyze successful query runs and update Knowledge Graph
 * 
 * Part of the closed-loop Text-to-SQL framework:
 * 1. Analyzes successful query runs (execution_success=true AND high scores)
 * 2. Clusters similar queries using embedding similarity
 * 3. Extracts SQL pattern templates with placeholders
 * 4. Updates query_patterns, metric_definitions, and join_path_catalog
 */

import Database from '@/lib/database';
import { EmbeddingService } from '@/lib/embedding-service';

export interface SuccessfulRun {
  id: number;
  userQuestion: string;
  generatedSql: string;
  detectedIntent: string;
  matchedPatternId: number | null;
  patternMatchScore: number;
  executionSuccess: boolean;
  rowCount: number;
  executionTimeMs: number;
  userApproved: boolean | null;
  judgeOverallScore: number | null;
  sessionId: string;
  createdAt: Date;
}

export interface QueryCluster {
  centroidQuery: string;
  centroidEmbedding: number[];
  members: SuccessfulRun[];
  avgJudgeScore: number;
  sqlTemplates: string[];
}

export interface ExtractedMetric {
  metricName: string;
  displayName: string;
  aggregationFunction: string;
  aggregationColumn: string;
  baseTable: string;
  alias: string;
}

export interface ExtractedJoinPath {
  sourceTable: string;
  targetTable: string;
  joinType: string;
  joinCondition: string;
  fromSql: string;
}

export interface IngestionResult {
  success: boolean;
  runId: string;
  startedAt: Date;
  completedAt: Date;
  stats: {
    runsAnalyzed: number;
    clustersFound: number;
    patternsCreated: number;
    patternsUpdated: number;
    metricsAdded: number;
    joinPathsAdded: number;
  };
  errors: string[];
}

export interface IngestionStatus {
  lastRunId: string | null;
  lastRunAt: Date | null;
  lastRunSuccess: boolean | null;
  lastRunStats: IngestionResult['stats'] | null;
  isRunning: boolean;
}

const EMBEDDING_SIMILARITY_THRESHOLD = 0.85; // Cosine similarity (1 - distance)
const MIN_CLUSTER_SIZE = 2;
const MIN_JUDGE_SCORE = 80;

export class KnowledgeIngestion {
  private static embeddingService = new EmbeddingService({ provider: 'google' });
  private static isRunning = false;
  private static lastRunStatus: IngestionStatus = {
    lastRunId: null,
    lastRunAt: null,
    lastRunSuccess: null,
    lastRunStats: null,
    isRunning: false
  };

  /**
   * Get current ingestion status
   */
  static getStatus(): IngestionStatus {
    return {
      ...this.lastRunStatus,
      isRunning: this.isRunning
    };
  }

  /**
   * Run the full ingestion pipeline
   */
  static async runIngestion(): Promise<IngestionResult> {
    if (this.isRunning) {
      throw new Error('Ingestion job is already running');
    }

    this.isRunning = true;
    const runId = `ingest_${Date.now()}`;
    const startedAt = new Date();
    const errors: string[] = [];
    const stats = {
      runsAnalyzed: 0,
      clustersFound: 0,
      patternsCreated: 0,
      patternsUpdated: 0,
      metricsAdded: 0,
      joinPathsAdded: 0
    };

    console.log(`[KnowledgeIngestion] Starting ingestion run ${runId}`);

    try {
      await this.ensureJoinPathCatalogExists();

      const successfulRuns = await this.analyzeSuccessfulRuns();
      stats.runsAnalyzed = successfulRuns.length;
      console.log(`[KnowledgeIngestion] Found ${successfulRuns.length} successful runs to analyze`);

      if (successfulRuns.length === 0) {
        console.log('[KnowledgeIngestion] No successful runs found, skipping clustering');
        return this.completeRun(runId, startedAt, stats, errors, true);
      }

      const clusters = await this.clusterSimilarQueries(successfulRuns);
      stats.clustersFound = clusters.length;
      console.log(`[KnowledgeIngestion] Found ${clusters.length} query clusters`);

      for (const cluster of clusters) {
        try {
          const patternResult = await this.processClusterPatterns(cluster);
          stats.patternsCreated += patternResult.created;
          stats.patternsUpdated += patternResult.updated;
        } catch (error: any) {
          errors.push(`Pattern processing error: ${error.message}`);
          console.error('[KnowledgeIngestion] Pattern processing error:', error);
        }
      }

      for (const run of successfulRuns) {
        try {
          const metricsAdded = await this.extractNewMetrics(run.generatedSql);
          stats.metricsAdded += metricsAdded;
        } catch (error: any) {
          errors.push(`Metric extraction error for run ${run.id}: ${error.message}`);
        }

        try {
          const joinPathsAdded = await this.updateJoinPaths(run.generatedSql);
          stats.joinPathsAdded += joinPathsAdded;
        } catch (error: any) {
          errors.push(`Join path extraction error for run ${run.id}: ${error.message}`);
        }
      }

      return this.completeRun(runId, startedAt, stats, errors, true);

    } catch (error: any) {
      errors.push(`Fatal error: ${error.message}`);
      console.error('[KnowledgeIngestion] Fatal error:', error);
      return this.completeRun(runId, startedAt, stats, errors, false);
    }
  }

  private static completeRun(
    runId: string,
    startedAt: Date,
    stats: IngestionResult['stats'],
    errors: string[],
    success: boolean
  ): IngestionResult {
    const completedAt = new Date();
    this.isRunning = false;
    
    this.lastRunStatus = {
      lastRunId: runId,
      lastRunAt: completedAt,
      lastRunSuccess: success,
      lastRunStats: stats,
      isRunning: false
    };

    console.log(`[KnowledgeIngestion] Completed run ${runId}:`, stats);

    return {
      success,
      runId,
      startedAt,
      completedAt,
      stats,
      errors
    };
  }

  /**
   * Ensure join_path_catalog table exists
   */
  private static async ensureJoinPathCatalogExists(): Promise<void> {
    const client = await Database.getClient();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS join_path_catalog (
          id SERIAL PRIMARY KEY,
          path_name VARCHAR(200),
          source_table VARCHAR(100) NOT NULL,
          target_table VARCHAR(100) NOT NULL,
          join_type VARCHAR(20) NOT NULL DEFAULT 'INNER',
          join_condition TEXT NOT NULL,
          use_cases TEXT[],
          gotchas TEXT[],
          is_preferred BOOLEAN DEFAULT FALSE,
          usage_count INTEGER DEFAULT 1,
          success_rate NUMERIC(5,2) DEFAULT 100.00,
          source_sql TEXT,
          embedding vector(768),
          status VARCHAR(20) DEFAULT 'active',
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(source_table, target_table, join_condition)
        )
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_join_path_source 
        ON join_path_catalog(source_table)
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_join_path_target 
        ON join_path_catalog(target_table)
      `);
      
      console.log('[KnowledgeIngestion] join_path_catalog table ensured');
    } finally {
      client.release();
    }
  }

  /**
   * Query successful runs from query_run_history
   * Criteria: execution_success=true AND (user_approved=true OR judge_overall_score >= 80)
   */
  static async analyzeSuccessfulRuns(): Promise<SuccessfulRun[]> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id, user_question, generated_sql, detected_intent,
          matched_pattern_id, pattern_match_score,
          execution_success, row_count, execution_time_ms,
          user_approved, judge_overall_score,
          session_id, created_at
        FROM query_run_history
        WHERE execution_success = true
          AND (user_approved = true OR judge_overall_score >= $1)
          AND generated_sql IS NOT NULL
          AND generated_sql != ''
          AND saved_to_kb IS NOT TRUE
        ORDER BY created_at DESC
        LIMIT 500
      `, [MIN_JUDGE_SCORE]);

      const runs: SuccessfulRun[] = result.rows.map((row: any) => ({
        id: row.id,
        userQuestion: row.user_question,
        generatedSql: row.generated_sql,
        detectedIntent: row.detected_intent,
        matchedPatternId: row.matched_pattern_id,
        patternMatchScore: parseFloat(row.pattern_match_score) || 0,
        executionSuccess: row.execution_success,
        rowCount: row.row_count || 0,
        executionTimeMs: row.execution_time_ms || 0,
        userApproved: row.user_approved,
        judgeOverallScore: row.judge_overall_score ? parseFloat(row.judge_overall_score) : null,
        sessionId: row.session_id,
        createdAt: row.created_at
      }));

      console.log(`[KnowledgeIngestion] Found ${runs.length} successful runs`);
      return runs;
      
    } finally {
      client.release();
    }
  }

  /**
   * Cluster similar queries using embedding similarity
   * Cosine distance < 0.15 means cosine similarity > 0.85
   */
  static async clusterSimilarQueries(runs: SuccessfulRun[]): Promise<QueryCluster[]> {
    if (runs.length === 0) return [];

    console.log(`[KnowledgeIngestion] Generating embeddings for ${runs.length} queries`);
    
    const embeddings: Map<number, number[]> = new Map();
    for (const run of runs) {
      try {
        const embedding = await this.embeddingService.generateEmbedding(run.userQuestion);
        embeddings.set(run.id, embedding);
      } catch (error) {
        console.warn(`[KnowledgeIngestion] Failed to generate embedding for run ${run.id}`);
      }
    }

    const clusters: QueryCluster[] = [];
    const assigned = new Set<number>();

    for (const run of runs) {
      if (assigned.has(run.id)) continue;
      
      const runEmbedding = embeddings.get(run.id);
      if (!runEmbedding) continue;

      const clusterMembers: SuccessfulRun[] = [run];
      assigned.add(run.id);

      for (const otherRun of runs) {
        if (assigned.has(otherRun.id)) continue;
        
        const otherEmbedding = embeddings.get(otherRun.id);
        if (!otherEmbedding) continue;

        const similarity = EmbeddingService.cosineSimilarity(runEmbedding, otherEmbedding);
        if (similarity >= EMBEDDING_SIMILARITY_THRESHOLD) {
          clusterMembers.push(otherRun);
          assigned.add(otherRun.id);
        }
      }

      if (clusterMembers.length >= MIN_CLUSTER_SIZE) {
        const avgScore = clusterMembers.reduce((sum, m) => sum + (m.judgeOverallScore || 0), 0) / clusterMembers.length;
        
        clusters.push({
          centroidQuery: run.userQuestion,
          centroidEmbedding: runEmbedding,
          members: clusterMembers,
          avgJudgeScore: avgScore,
          sqlTemplates: clusterMembers.map(m => m.generatedSql)
        });
      }
    }

    console.log(`[KnowledgeIngestion] Created ${clusters.length} clusters from ${runs.length} runs`);
    return clusters;
  }

  /**
   * Extract a generalized SQL template from cluster
   * Replaces specific values with {{placeholders}}
   */
  static extractPatternTemplate(cluster: QueryCluster): string {
    const sqlStatements = cluster.sqlTemplates;
    if (sqlStatements.length === 0) return '';

    let template = sqlStatements[0];

    template = template.replace(/year\s*=\s*\d{4}/gi, 'year = {{year}}');
    template = template.replace(/fiscal_year_number\s*=\s*\d{4}/gi, 'fiscal_year_number = {{fiscal_year}}');
    
    template = template.replace(/'[^']+ville'/gi, '{{hfm_entity}}');
    template = template.replace(/hfm_entity\s*=\s*'[^']+'/gi, "hfm_entity = '{{hfm_entity}}'");
    
    template = template.replace(/supplier\s*(=|LIKE)\s*'[^']+'/gi, "supplier $1 '{{supplier}}'");
    template = template.replace(/commodity\s*(=|LIKE)\s*'[^']+'/gi, "commodity $1 '{{commodity}}'");
    
    template = template.replace(/LIMIT\s+\d+/gi, 'LIMIT {{limit}}');
    template = template.replace(/TOP\s+\d+/gi, 'TOP {{limit}}');

    template = template.replace(/(>\s*|<\s*|>=\s*|<=\s*)\d+(\.\d+)?/g, '$1{{amount}}');

    return template;
  }

  /**
   * Process cluster to create or update patterns
   */
  private static async processClusterPatterns(cluster: QueryCluster): Promise<{ created: number; updated: number }> {
    const client = await Database.getClient();
    let created = 0;
    let updated = 0;

    try {
      const template = this.extractPatternTemplate(cluster);
      if (!template) return { created, updated };

      const patternName = this.generatePatternName(cluster.centroidQuery);
      const queryType = this.classifyQueryType(cluster.centroidQuery, template);
      const requiredTables = this.extractTablesFromSQL(template);
      const complexity = this.determineComplexity(template);

      const existingResult = await client.query(`
        SELECT id, success_count, avg_judge_score, embedding
        FROM query_patterns
        WHERE pattern_name = $1 OR (
          embedding IS NOT NULL AND 
          1 - (embedding <=> $2::vector) > 0.9
        )
        LIMIT 1
      `, [patternName, `[${cluster.centroidEmbedding.join(',')}]`]);

      if (existingResult.rows.length > 0) {
        const existing = existingResult.rows[0];
        const newSuccessCount = (existing.success_count || 0) + cluster.members.length;
        const newAvgScore = existing.avg_judge_score 
          ? (existing.avg_judge_score + cluster.avgJudgeScore) / 2 
          : cluster.avgJudgeScore;

        await client.query(`
          UPDATE query_patterns SET
            success_count = $1,
            avg_judge_score = $2,
            last_used_at = NOW(),
            updated_at = NOW()
          WHERE id = $3
        `, [newSuccessCount, newAvgScore, existing.id]);
        
        updated++;
        console.log(`[KnowledgeIngestion] Updated pattern ${existing.id}`);
      } else {
        await client.query(`
          INSERT INTO query_patterns (
            pattern_name, natural_language_query, intent_category,
            sql_template, required_tables, query_type, complexity,
            source, success_count, avg_judge_score, embedding, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        `, [
          patternName,
          cluster.centroidQuery,
          queryType,
          template,
          requiredTables,
          queryType,
          complexity,
          'ingestion',
          cluster.members.length,
          cluster.avgJudgeScore,
          `[${cluster.centroidEmbedding.join(',')}]`,
          'active'
        ]);
        
        created++;
        console.log(`[KnowledgeIngestion] Created new pattern: ${patternName}`);
      }

      for (const member of cluster.members) {
        await client.query(`
          UPDATE query_run_history SET saved_to_kb = true WHERE id = $1
        `, [member.id]);
      }

    } finally {
      client.release();
    }

    return { created, updated };
  }

  /**
   * Extract new aggregation metrics from SQL
   */
  static async extractNewMetrics(sql: string): Promise<number> {
    const client = await Database.getClient();
    let metricsAdded = 0;

    try {
      const extractedMetrics = this.parseAggregations(sql);
      
      for (const metric of extractedMetrics) {
        const existingCheck = await client.query(`
          SELECT id FROM metric_definitions 
          WHERE metric_name = $1 OR (
            base_table = $2 AND 
            aggregation_column = $3 AND 
            aggregation_function = $4
          )
          LIMIT 1
        `, [metric.metricName, metric.baseTable, metric.aggregationColumn, metric.aggregationFunction]);

        if (existingCheck.rows.length === 0) {
          const embedding = await this.embeddingService.generateEmbedding(
            `${metric.displayName} - ${metric.aggregationFunction}(${metric.aggregationColumn}) from ${metric.baseTable}`
          );

          await client.query(`
            INSERT INTO metric_definitions (
              metric_name, display_name, description,
              base_table, aggregation_column, aggregation_function,
              category, embedding, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          `, [
            metric.metricName,
            metric.displayName,
            `Auto-extracted: ${metric.aggregationFunction}(${metric.aggregationColumn})`,
            metric.baseTable,
            metric.aggregationColumn,
            metric.aggregationFunction,
            'Auto-Extracted',
            `[${embedding.join(',')}]`,
            'active'
          ]);
          
          metricsAdded++;
          console.log(`[KnowledgeIngestion] Added new metric: ${metric.metricName}`);
        }
      }
    } finally {
      client.release();
    }

    return metricsAdded;
  }

  /**
   * Parse aggregation functions from SQL
   */
  private static parseAggregations(sql: string): ExtractedMetric[] {
    const metrics: ExtractedMetric[] = [];
    
    const aggPattern = /\b(SUM|AVG|COUNT|MAX|MIN)\s*\(\s*([a-zA-Z_][a-zA-Z0-9_\.]*)\s*\)\s*(?:AS\s+([a-zA-Z_][a-zA-Z0-9_]*))?/gi;
    
    let match;
    while ((match = aggPattern.exec(sql)) !== null) {
      const aggFunc = match[1].toUpperCase();
      const column = match[2];
      const alias = match[3] || `${aggFunc.toLowerCase()}_${column.replace('.', '_')}`;
      
      const tableMatch = column.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\./) || 
                         sql.match(/FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)/i);
      const baseTable = tableMatch ? tableMatch[1] : 'unknown';
      const colName = column.includes('.') ? column.split('.')[1] : column;
      
      const metricName = `${baseTable}_${aggFunc.toLowerCase()}_${colName}`.toLowerCase();
      const displayName = `${this.toTitleCase(aggFunc)} ${this.toTitleCase(colName.replace(/_/g, ' '))}`;

      metrics.push({
        metricName,
        displayName,
        aggregationFunction: aggFunc,
        aggregationColumn: colName,
        baseTable,
        alias
      });
    }

    return metrics;
  }

  /**
   * Extract and update JOIN patterns from SQL
   */
  static async updateJoinPaths(sql: string): Promise<number> {
    const client = await Database.getClient();
    let pathsAdded = 0;

    try {
      const joinPaths = this.extractJoinPaths(sql);
      
      for (const path of joinPaths) {
        const existingCheck = await client.query(`
          SELECT id, usage_count FROM join_path_catalog 
          WHERE source_table = $1 AND target_table = $2 AND join_condition = $3
          LIMIT 1
        `, [path.sourceTable, path.targetTable, path.joinCondition]);

        if (existingCheck.rows.length > 0) {
          await client.query(`
            UPDATE join_path_catalog SET
              usage_count = usage_count + 1,
              updated_at = NOW()
            WHERE id = $1
          `, [existingCheck.rows[0].id]);
        } else {
          const pathName = `${path.sourceTable}_to_${path.targetTable}`;
          const embedding = await this.embeddingService.generateEmbedding(
            `Join ${path.sourceTable} to ${path.targetTable} using ${path.joinCondition}`
          );

          await client.query(`
            INSERT INTO join_path_catalog (
              path_name, source_table, target_table, join_type,
              join_condition, source_sql, embedding, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          `, [
            pathName,
            path.sourceTable,
            path.targetTable,
            path.joinType,
            path.joinCondition,
            path.fromSql,
            `[${embedding.join(',')}]`,
            'active'
          ]);
          
          pathsAdded++;
          console.log(`[KnowledgeIngestion] Added new join path: ${pathName}`);
        }
      }
    } finally {
      client.release();
    }

    return pathsAdded;
  }

  /**
   * Extract JOIN patterns from SQL
   */
  private static extractJoinPaths(sql: string): ExtractedJoinPath[] {
    const paths: ExtractedJoinPath[] = [];
    
    const joinPattern = /\b(LEFT|RIGHT|INNER|FULL|CROSS)?\s*JOIN\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+(?:AS\s+)?([a-zA-Z_][a-zA-Z0-9_]*)?\s*ON\s+([^JOIN]+?)(?=(?:LEFT|RIGHT|INNER|FULL|CROSS)?\s*JOIN|\s*WHERE|\s*GROUP|\s*ORDER|\s*LIMIT|$)/gi;
    
    const fromMatch = sql.match(/FROM\s+([a-zA-Z_][a-zA-Z0-9_]*)/i);
    const sourceTable = fromMatch ? fromMatch[1].toLowerCase() : 'unknown';
    
    let match;
    while ((match = joinPattern.exec(sql)) !== null) {
      const joinType = (match[1] || 'INNER').toUpperCase();
      const targetTable = match[2].toLowerCase();
      const joinCondition = match[4].trim().replace(/\s+/g, ' ');

      paths.push({
        sourceTable,
        targetTable,
        joinType,
        joinCondition,
        fromSql: sql.substring(0, 200)
      });
    }

    return paths;
  }

  private static generatePatternName(query: string): string {
    const words = query.toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 2)
      .slice(0, 5);
    
    return `auto_${words.join('_')}_${Date.now().toString(36)}`;
  }

  private static classifyQueryType(query: string, sql: string): string {
    const normalizedQuery = query.toLowerCase();
    const normalizedSql = sql.toLowerCase();

    if (normalizedQuery.includes('trend') || normalizedQuery.includes('over time') ||
        normalizedSql.includes('group by') && (normalizedSql.includes('year') || normalizedSql.includes('month'))) {
      return 'temporal';
    }
    if (normalizedQuery.includes('compare') || normalizedQuery.includes('vs') ||
        normalizedQuery.includes('difference')) {
      return 'comparison';
    }
    if (normalizedQuery.includes('top') || normalizedQuery.includes('bottom') ||
        normalizedQuery.includes('largest') || normalizedQuery.includes('biggest')) {
      return 'ranking';
    }
    if (normalizedSql.includes('sum(') || normalizedSql.includes('avg(') ||
        normalizedSql.includes('count(')) {
      return 'aggregation';
    }
    if (normalizedQuery.includes('breakdown') || normalizedQuery.includes('by ')) {
      return 'breakdown';
    }
    
    return 'general';
  }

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

  private static determineComplexity(sql: string): string {
    const sqlLower = sql.toLowerCase();
    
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

  private static toTitleCase(str: string): string {
    return str.replace(/\w\S*/g, txt => 
      txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
    );
  }
}

export default KnowledgeIngestion;
