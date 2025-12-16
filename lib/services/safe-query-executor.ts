/**
 * SafeQueryExecutor - Execute SQL queries with safety guards
 * 
 * Provides:
 * - Pre-execution validation
 * - Row limits and timeout guards
 * - Error handling and retry logic
 * - Query run logging
 */

import Database from '@/lib/database';
import { SQLGenerationResult } from './sql-synthesis-orchestrator';

export interface ExecutionResult {
  success: boolean;
  data: Record<string, any>[];
  rowCount: number;
  executionTimeMs: number;
  truncated: boolean;
  error?: string;
  warnings: string[];
}

export interface ExecutorConfig {
  maxRows: number;
  timeoutMs: number;
  allowMutations: boolean;
}

const DEFAULT_CONFIG: ExecutorConfig = {
  maxRows: 1000,
  timeoutMs: 30000,
  allowMutations: false,
};

const BLOCKED_KEYWORDS = [
  'DROP', 'TRUNCATE', 'DELETE', 'UPDATE', 'INSERT', 'ALTER',
  'CREATE', 'GRANT', 'REVOKE', 'COMMIT', 'ROLLBACK', 'EXECUTE'
];

export class SafeQueryExecutor {
  
  /**
   * Pre-execution validation
   */
  private static validateQuery(sql: string, config: ExecutorConfig): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const sqlUpper = sql.toUpperCase();
    
    // Check for empty query
    if (!sql || sql.trim() === '') {
      errors.push('Empty SQL query');
      return { valid: false, errors };
    }
    
    // Check for mutating operations
    if (!config.allowMutations) {
      for (const keyword of BLOCKED_KEYWORDS) {
        // Match whole words only
        const regex = new RegExp(`\\b${keyword}\\b`, 'i');
        if (regex.test(sql)) {
          errors.push(`Blocked keyword detected: ${keyword}`);
        }
      }
    }
    
    // Check for SELECT statement
    if (!sqlUpper.includes('SELECT')) {
      errors.push('Query must contain a SELECT statement');
    }
    
    // Check for potential SQL injection patterns
    if (/;\s*(DROP|DELETE|UPDATE|INSERT)/i.test(sql)) {
      errors.push('Potential SQL injection detected: multiple statements');
    }
    
    // Check for comment injection
    if (/--.*$|\/\*[\s\S]*?\*\//m.test(sql)) {
      errors.push('SQL comments detected - potential injection vector');
    }
    
    return { valid: errors.length === 0, errors };
  }
  
  /**
   * Ensure query has a LIMIT clause
   */
  private static ensureLimit(sql: string, maxRows: number): string {
    const hasLimit = /\bLIMIT\s+\d+/i.test(sql);
    
    if (hasLimit) {
      // Check if existing limit exceeds maxRows
      const limitMatch = sql.match(/\bLIMIT\s+(\d+)/i);
      if (limitMatch) {
        const currentLimit = parseInt(limitMatch[1]);
        if (currentLimit > maxRows) {
          // Replace with maxRows
          return sql.replace(/\bLIMIT\s+\d+/i, `LIMIT ${maxRows}`);
        }
      }
      return sql;
    }
    
    // Add LIMIT clause
    // Handle ORDER BY if present
    if (/\bORDER\s+BY\b/i.test(sql)) {
      // Insert LIMIT after ORDER BY clause
      return sql.replace(
        /(\bORDER\s+BY\s+[^;]+)/i, 
        `$1 LIMIT ${maxRows}`
      );
    }
    
    // Add LIMIT at the end (before semicolon if present)
    if (sql.trim().endsWith(';')) {
      return sql.trim().slice(0, -1) + ` LIMIT ${maxRows};`;
    }
    return sql + ` LIMIT ${maxRows}`;
  }
  
  /**
   * Execute a query with safety guards
   */
  static async execute(
    generationResult: SQLGenerationResult,
    config: Partial<ExecutorConfig> = {}
  ): Promise<ExecutionResult> {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };
    const warnings: string[] = [...generationResult.warnings];
    const startTime = Date.now();
    
    // Pre-execution validation
    const validation = this.validateQuery(generationResult.sql, finalConfig);
    if (!validation.valid) {
      return {
        success: false,
        data: [],
        rowCount: 0,
        executionTimeMs: Date.now() - startTime,
        truncated: false,
        error: validation.errors.join('; '),
        warnings
      };
    }
    
    // Ensure LIMIT clause
    const safeSql = this.ensureLimit(generationResult.sql, finalConfig.maxRows);
    if (safeSql !== generationResult.sql) {
      warnings.push(`Row limit applied: ${finalConfig.maxRows}`);
    }
    
    const client = await Database.getClient();
    
    try {
      // Set statement timeout
      await client.query(`SET statement_timeout = ${finalConfig.timeoutMs}`);
      
      // Execute the query
      console.log(`[SafeQueryExecutor] Executing: ${safeSql.substring(0, 100)}...`);
      const result = await client.query(safeSql);
      
      const executionTime = Date.now() - startTime;
      const rowCount = result.rows.length;
      const truncated = rowCount >= finalConfig.maxRows;
      
      if (truncated) {
        warnings.push(`Results truncated at ${finalConfig.maxRows} rows`);
      }
      
      console.log(`[SafeQueryExecutor] Success: ${rowCount} rows in ${executionTime}ms`);
      
      return {
        success: true,
        data: result.rows,
        rowCount,
        executionTimeMs: executionTime,
        truncated,
        warnings
      };
      
    } catch (error: any) {
      const executionTime = Date.now() - startTime;
      console.error('[SafeQueryExecutor] Execution error:', error.message);
      
      // Categorize the error
      let errorMessage = error.message;
      
      if (error.code === '57014') {
        errorMessage = `Query timeout after ${finalConfig.timeoutMs}ms`;
      } else if (error.code === '42P01') {
        errorMessage = `Table not found: ${error.message}`;
      } else if (error.code === '42703') {
        errorMessage = `Column not found: ${error.message}`;
      } else if (error.code === '42601') {
        errorMessage = `SQL syntax error: ${error.message}`;
      }
      
      return {
        success: false,
        data: [],
        rowCount: 0,
        executionTimeMs: executionTime,
        truncated: false,
        error: errorMessage,
        warnings
      };
      
    } finally {
      // Reset statement timeout
      await client.query('RESET statement_timeout');
      client.release();
    }
  }
  
  /**
   * Execute raw SQL directly (use with caution)
   */
  static async executeRaw(
    sql: string,
    config: Partial<ExecutorConfig> = {}
  ): Promise<ExecutionResult> {
    const dummyResult: SQLGenerationResult = {
      sql,
      strategy: 'fallback',
      confidence: 0,
      explanation: 'Direct execution',
      parameters: {},
      warnings: []
    };
    
    return this.execute(dummyResult, config);
  }
  
  /**
   * Test a query without returning data (for validation)
   */
  static async explain(sql: string): Promise<{
    valid: boolean;
    cost: number;
    plan: string;
    error?: string;
  }> {
    const client = await Database.getClient();
    
    try {
      // Use EXPLAIN to analyze without executing
      const result = await client.query(`EXPLAIN (FORMAT JSON) ${sql}`);
      const plan = result.rows[0]['QUERY PLAN'][0];
      
      return {
        valid: true,
        cost: plan['Plan']['Total Cost'],
        plan: JSON.stringify(plan, null, 2)
      };
      
    } catch (error: any) {
      return {
        valid: false,
        cost: 0,
        plan: '',
        error: error.message
      };
    } finally {
      client.release();
    }
  }
  
  /**
   * Batch execute multiple queries
   */
  static async batchExecute(
    queries: SQLGenerationResult[],
    config: Partial<ExecutorConfig> = {}
  ): Promise<ExecutionResult[]> {
    const results: ExecutionResult[] = [];
    
    // Execute in parallel with a concurrency limit
    const batchSize = 3;
    for (let i = 0; i < queries.length; i += batchSize) {
      const batch = queries.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(q => this.execute(q, config))
      );
      results.push(...batchResults);
    }
    
    return results;
  }
}
