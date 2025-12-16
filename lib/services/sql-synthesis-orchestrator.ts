/**
 * SQLSynthesisOrchestrator - Pattern-grounded SQL generation
 * 
 * Uses ContextToolkit to retrieve relevant patterns and context,
 * then generates SQL using either:
 * 1. Template adaptation (high-confidence pattern match)
 * 2. LLM generation with full context (novel queries)
 */

import { ContextToolkit, RuntimeContext, RetrievedPattern } from './context-toolkit';
import { streamText } from 'ai';
import { openrouter } from '@openrouter/ai-sdk-provider';
import { SCHEMA_REGISTRY } from '@/lib/query-pipeline/schema-registry';

export interface SQLGenerationResult {
  sql: string;
  strategy: 'template_adaptation' | 'llm_generation' | 'fallback';
  confidence: number;
  basePattern?: RetrievedPattern;
  explanation: string;
  parameters: Record<string, any>;
  warnings: string[];
}

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  suggestedFixes: string[];
}

const TEMPLATE_CONFIDENCE_THRESHOLD = 0.75;
const LLM_MODEL = 'openai/gpt-4o-mini';

export class SQLSynthesisOrchestrator {
  
  /**
   * Main entry point: Generate SQL from natural language query
   */
  static async synthesize(query: string): Promise<SQLGenerationResult> {
    console.log(`[SQLSynthesisOrchestrator] Synthesizing SQL for: "${query.substring(0, 50)}..."`);
    
    // Step 1: Retrieve context
    const context = await ContextToolkit.retrieveContext(query);
    
    // Step 2: Check for high-confidence pattern match
    const bestPattern = context.matchedPatterns[0];
    if (bestPattern && bestPattern.similarity >= TEMPLATE_CONFIDENCE_THRESHOLD && bestPattern.sqlTemplate) {
      console.log(`[SQLSynthesisOrchestrator] High-confidence pattern match: ${bestPattern.patternName} (${(bestPattern.similarity * 100).toFixed(1)}%)`);
      return this.adaptTemplate(query, context, bestPattern);
    }
    
    // Step 3: Generate SQL with LLM using full context
    console.log('[SQLSynthesisOrchestrator] Using LLM generation with context');
    return this.generateWithLLM(query, context);
  }
  
  /**
   * Adapt a template to the current query
   */
  private static async adaptTemplate(
    query: string, 
    context: RuntimeContext,
    pattern: RetrievedPattern
  ): Promise<SQLGenerationResult> {
    const warnings: string[] = [];
    
    // Extract parameters from the query that differ from the template
    const parameters = this.extractParameters(query, context);
    
    // Adapt the SQL template
    let adaptedSQL = pattern.sqlTemplate;
    
    // Replace year placeholders
    const yearEntity = context.detectedEntities.find(e => e.type === 'time_period' && /20\d{2}/.test(e.value));
    if (yearEntity) {
      adaptedSQL = adaptedSQL.replace(/year\s*=\s*['"]?\d{4}['"]?/gi, `year = '${yearEntity.value.replace('FY', '')}'`);
      adaptedSQL = adaptedSQL.replace(/\$\{?year\}?/gi, yearEntity.value.replace('FY', ''));
      parameters.year = yearEntity.value.replace('FY', '');
    }
    
    // Replace entity placeholders
    const entityMatch = context.detectedEntities.find(e => e.type === 'dimension');
    if (entityMatch) {
      adaptedSQL = adaptedSQL.replace(/hfm_entity\s*(=|ILIKE)\s*['"]?[^'"]+['"]?/gi, `hfm_entity ILIKE '%${entityMatch.value}%'`);
      adaptedSQL = adaptedSQL.replace(/\$\{?entity\}?/gi, entityMatch.value);
      parameters.entity = entityMatch.value;
    }
    
    // Replace LIMIT if a number is specified
    const topNMatch = query.match(/\b(top|bottom)\s+(\d+)\b/i);
    if (topNMatch) {
      const limit = parseInt(topNMatch[2]);
      adaptedSQL = adaptedSQL.replace(/LIMIT\s+\d+/gi, `LIMIT ${limit}`);
      parameters.limit = limit;
    }
    
    // Validate the adapted SQL
    const validation = this.validateSQL(adaptedSQL, context);
    if (!validation.isValid) {
      warnings.push(...validation.warnings);
      // Fall back to LLM generation if template adaptation fails validation
      if (validation.errors.length > 0) {
        console.log('[SQLSynthesisOrchestrator] Template adaptation failed validation, falling back to LLM');
        return this.generateWithLLM(query, context);
      }
    }
    
    return {
      sql: adaptedSQL,
      strategy: 'template_adaptation',
      confidence: pattern.similarity * 0.9, // Slight penalty for adaptation uncertainty
      basePattern: pattern,
      explanation: `Adapted from pattern "${pattern.patternName}" with ${(pattern.similarity * 100).toFixed(1)}% similarity`,
      parameters,
      warnings
    };
  }
  
  /**
   * Generate SQL using LLM with full context
   */
  private static async generateWithLLM(
    query: string, 
    context: RuntimeContext
  ): Promise<SQLGenerationResult> {
    const warnings: string[] = [];
    
    // Format context for the prompt
    const contextPrompt = ContextToolkit.formatContextForPrompt(context);
    
    // Build the generation prompt
    const systemPrompt = this.buildSystemPrompt();
    const userPrompt = this.buildUserPrompt(query, contextPrompt, context);
    
    try {
      // Use Claude Sonnet 4 for SQL generation
      const result = await streamText({
        model: openrouter(LLM_MODEL),
        system: systemPrompt,
        prompt: userPrompt,
        temperature: 0.1,
        maxOutputTokens: 2000,
      });
      
      // Collect the full response
      let fullResponse = '';
      for await (const chunk of result.textStream) {
        fullResponse += chunk;
      }
      
      // Extract SQL from the response
      const sql = this.extractSQLFromResponse(fullResponse);
      
      if (!sql) {
        warnings.push('Could not extract valid SQL from LLM response');
        return {
          sql: '',
          strategy: 'fallback',
          confidence: 0,
          explanation: 'Failed to generate valid SQL',
          parameters: {},
          warnings
        };
      }
      
      // Extract explanation if present
      const explanationMatch = fullResponse.match(/EXPLANATION:\s*([\s\S]*?)(?:```|$)/);
      const explanation = explanationMatch ? explanationMatch[1].trim() : 'Generated using LLM with context';
      
      // Validate the generated SQL
      const validation = this.validateSQL(sql, context);
      warnings.push(...validation.warnings);
      
      // Calculate confidence based on context match and validation
      let confidence = 0.6; // Base confidence for LLM generation
      if (context.matchedPatterns.length > 0) {
        confidence += context.matchedPatterns[0].similarity * 0.2;
      }
      if (validation.isValid) {
        confidence += 0.1;
      }
      if (context.relevantMetrics.length > 0) {
        confidence += 0.05;
      }
      
      return {
        sql,
        strategy: 'llm_generation',
        confidence: Math.min(confidence, 0.95),
        basePattern: context.matchedPatterns[0],
        explanation,
        parameters: this.extractParameters(query, context),
        warnings
      };
      
    } catch (error) {
      console.error('[SQLSynthesisOrchestrator] LLM generation error:', error);
      warnings.push(`LLM generation failed: ${error}`);
      
      return {
        sql: '',
        strategy: 'fallback',
        confidence: 0,
        explanation: 'LLM generation failed',
        parameters: {},
        warnings
      };
    }
  }
  
  /**
   * Build the system prompt for SQL generation
   */
  private static buildSystemPrompt(): string {
    return `You are an expert SQL generator for a manufacturing procurement analytics platform.

Your task is to generate PostgreSQL queries based on natural language questions about procurement spend, suppliers, and cost analysis.

## Database Tables

### baanspending (Primary for supplier/commodity analysis)
- supplier: Vendor name
- commodity: Procurement category
- reporting_total: USD amount (IMPORTANT: use this column name)
- year, quarter: Time dimensions
- cost_center: Cost center code

### coupaspending (Primary for total spend and HFM hierarchy)
- hfm_entity: HFM entity code (e.g., LEAsheville)
- hfm_cost_group: Cost group (Manufacturing Overhead, Service Overhead, etc.)
- fim_account: Financial account name
- amount: USD amount (IMPORTANT: use "amount" NOT "reporting_total" for this table)
- fiscal_year_number: Year (use this for filtering, e.g., WHERE fiscal_year_number = '2024')
- fiscal_year_month, fiscal_year_week: Time dimensions

### baan_coupa_matched (Cross-dimensional analysis)
- Links baanspending and coupaspending for cross-system queries
- baan_reporting_total: Amount from Baan side
- coupa_amount: Amount from Coupa side
- Use for: supplier by entity, commodity by cost group

## Critical Column Names (VERY IMPORTANT!)

| Table           | Spend Column      | Year Column          |
|-----------------|-------------------|----------------------|
| baanspending    | reporting_total   | year                 |
| coupaspending   | amount            | fiscal_year_number   |
| baan_coupa_matched | baan_reporting_total OR coupa_amount | year |

## Critical Rules

1. **Table Selection**:
   - Total/overall spend → coupaspending (use SUM(amount))
   - Supplier analysis → baanspending (use SUM(reporting_total))
   - Commodity analysis → baanspending (use SUM(reporting_total))
   - Cross-dimensional (supplier + entity) → baan_coupa_matched

2. **Professional Services vs Professional Fees**:
   - "Professional Services" is a COMMODITY in baanspending
   - "Professional Fees" is a FIM_ACCOUNT in coupaspending

3. **Always include**:
   - LIMIT clause (default 100 unless specified)
   - Proper aggregation with GROUP BY
   - ORDER BY for rankings

## Response Format

Return ONLY the SQL query wrapped in \`\`\`sql code blocks.
After the SQL, include a brief EXPLANATION: of your approach.

Example for baanspending:
\`\`\`sql
SELECT supplier, SUM(reporting_total) as total_spend
FROM baanspending
WHERE year = '2024'
GROUP BY supplier
ORDER BY total_spend DESC
LIMIT 10
\`\`\`

Example for coupaspending:
\`\`\`sql
SELECT hfm_cost_group, SUM(amount) as total_spend
FROM coupaspending
WHERE fiscal_year_number = '2024'
GROUP BY hfm_cost_group
ORDER BY total_spend DESC
LIMIT 100
\`\`\`

EXPLANATION: Query retrieves aggregated data with proper column names for the selected table.`;
  }
  
  /**
   * Build the user prompt with context
   */
  private static buildUserPrompt(
    query: string, 
    contextPrompt: string,
    context: RuntimeContext
  ): string {
    let prompt = `## User Question
"${query}"

## Retrieved Context
${contextPrompt}`;
    
    // Add gotchas prominently
    if (context.gotchas.length > 0) {
      prompt += `

## ⚠️ Important Gotchas to Consider
${context.gotchas.map(g => `- ${g}`).join('\n')}`;
    }
    
    // Add mandatory constraints
    if (context.constraints.length > 0) {
      prompt += `

## Mandatory Constraints
${context.constraints.map(c => `- ${c}`).join('\n')}`;
    }
    
    prompt += `

Generate the SQL query that best answers this question. Follow the rules and patterns provided in the context.`;
    
    return prompt;
  }
  
  /**
   * Extract SQL from LLM response
   */
  private static extractSQLFromResponse(response: string): string | null {
    // Look for SQL in code blocks
    const sqlBlockMatch = response.match(/```sql\n?([\s\S]*?)\n?```/i);
    if (sqlBlockMatch) {
      return sqlBlockMatch[1].trim();
    }
    
    // Look for any code block
    const codeBlockMatch = response.match(/```\n?([\s\S]*?)\n?```/);
    if (codeBlockMatch && codeBlockMatch[1].toLowerCase().includes('select')) {
      return codeBlockMatch[1].trim();
    }
    
    // Look for standalone SELECT statement
    const selectMatch = response.match(/(SELECT[\s\S]*?(?:;|$))/i);
    if (selectMatch) {
      return selectMatch[1].trim();
    }
    
    return null;
  }
  
  /**
   * Extract parameters from query based on detected entities
   */
  private static extractParameters(query: string, context: RuntimeContext): Record<string, any> {
    const params: Record<string, any> = {};
    
    for (const entity of context.detectedEntities) {
      switch (entity.type) {
        case 'time_period':
          if (/20\d{2}/.test(entity.value)) {
            params.year = entity.value.replace('FY', '');
          } else if (/Q[1-4]/i.test(entity.value)) {
            params.quarter = entity.value.toUpperCase();
          }
          break;
        case 'dimension':
          params.entity = entity.value;
          break;
        case 'value':
          params.amount = entity.value;
          break;
      }
    }
    
    // Extract limit/top N
    const topNMatch = query.match(/\b(top|bottom)\s+(\d+)\b/i);
    if (topNMatch) {
      params.limit = parseInt(topNMatch[2]);
      params.order = topNMatch[1].toLowerCase() === 'top' ? 'DESC' : 'ASC';
    }
    
    return params;
  }
  
  /**
   * Validate generated SQL
   */
  private static validateSQL(sql: string, context: RuntimeContext): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    const suggestedFixes: string[] = [];
    
    if (!sql || sql.trim() === '') {
      errors.push('Empty SQL query');
      return { isValid: false, errors, warnings, suggestedFixes };
    }
    
    const sqlLower = sql.toLowerCase();
    
    // Check for dangerous operations
    if (/\b(drop|truncate|delete|update|insert|alter)\b/i.test(sql)) {
      errors.push('SQL contains mutating operations (DROP, DELETE, UPDATE, etc.)');
    }
    
    // Check for SELECT
    if (!sqlLower.includes('select')) {
      errors.push('SQL does not contain a SELECT statement');
    }
    
    // Check for LIMIT
    if (!sqlLower.includes('limit')) {
      warnings.push('SQL does not include a LIMIT clause');
      suggestedFixes.push('Add LIMIT 100 to prevent excessive results');
    }
    
    // Check table references are valid
    const validTables = SCHEMA_REGISTRY.map(t => t.tableName.toLowerCase());
    const tablePattern = /\b(FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi;
    let match;
    while ((match = tablePattern.exec(sql)) !== null) {
      const table = match[2].toLowerCase();
      if (!validTables.includes(table) && !['select', 'where', 'and', 'or', 'on'].includes(table)) {
        warnings.push(`Unknown table: ${table}`);
      }
    }
    
    // Check for proper aggregation
    if (/\b(sum|avg|count|max|min)\s*\(/i.test(sql) && !sqlLower.includes('group by')) {
      const hasNonAggregatedColumns = /select\s+.*?(?!sum|avg|count|max|min)[a-z_]+.*?from/i.test(sql);
      if (hasNonAggregatedColumns) {
        warnings.push('Aggregation functions used without GROUP BY');
        suggestedFixes.push('Add GROUP BY for non-aggregated columns');
      }
    }
    
    // Apply constraint checks from context
    for (const rule of context.applicableRules.filter(r => r.isMandatory)) {
      if (rule.sqlSnippet && !sqlLower.includes(rule.sqlSnippet.toLowerCase())) {
        warnings.push(`Missing mandatory: ${rule.description}`);
      }
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      suggestedFixes
    };
  }
  
  /**
   * Enhanced synthesis with feedback from previous run
   */
  static async resynthesize(
    query: string, 
    previousResult: SQLGenerationResult,
    feedback: string
  ): Promise<SQLGenerationResult> {
    const context = await ContextToolkit.retrieveContext(query);
    
    // Build enhanced prompt with feedback
    const systemPrompt = this.buildSystemPrompt();
    const contextPrompt = ContextToolkit.formatContextForPrompt(context);
    
    const userPrompt = `## User Question
"${query}"

## Previous Attempt
\`\`\`sql
${previousResult.sql}
\`\`\`

## Feedback on Previous Attempt
${feedback}

## Retrieved Context
${contextPrompt}

Please generate an improved SQL query that addresses the feedback while following all the rules and patterns.`;
    
    try {
      const result = await streamText({
        model: openrouter(LLM_MODEL),
        system: systemPrompt,
        prompt: userPrompt,
        temperature: 0.2,
        maxOutputTokens: 2000,
      });
      
      let fullResponse = '';
      for await (const chunk of result.textStream) {
        fullResponse += chunk;
      }
      
      const sql = this.extractSQLFromResponse(fullResponse);
      
      if (!sql) {
        return {
          ...previousResult,
          warnings: [...previousResult.warnings, 'Resynthesis failed to generate valid SQL']
        };
      }
      
      const validation = this.validateSQL(sql, context);
      
      return {
        sql,
        strategy: 'llm_generation',
        confidence: previousResult.confidence * 0.95, // Slight confidence reduction for retry
        basePattern: previousResult.basePattern,
        explanation: `Resynthesized based on feedback: ${feedback.substring(0, 100)}...`,
        parameters: this.extractParameters(query, context),
        warnings: validation.warnings
      };
      
    } catch (error) {
      console.error('[SQLSynthesisOrchestrator] Resynthesis error:', error);
      return previousResult;
    }
  }
}
