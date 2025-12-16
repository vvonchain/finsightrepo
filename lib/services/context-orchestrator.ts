/**
 * Context Orchestrator Service
 * 
 * Centralized session state management for chat context:
 * - Tiered memory (recent turns + episodic summaries)
 * - Entity resolution caching
 * - Query context stacking for follow-ups
 * - Token budget management
 */

import Database from '@/lib/database';
import {
  SessionState,
  SessionStateSchema,
  ResolvedEntity,
  QueryContext,
  ActiveInsightContext,
  ExtractedEntities,
} from '@/lib/types/pipeline-types';

// Configuration
const MAX_RECENT_TURNS = 10;
const MAX_EPISODIC_SUMMARIES = 5;
const ENTITY_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const QUERY_CONTEXT_STALENESS_MS = 5 * 60 * 1000; // 5 minutes for follow-up inheritance

// Token budgets per model (approximate)
const MODEL_TOKEN_BUDGETS: Record<string, number> = {
  'gpt-4o-mini': 128000,
  'claude-sonnet-4-20250514': 200000,
  'gemini-2.5-flash': 1000000,
  'default': 32000,
};

// Follow-up query patterns - MUST require explicit referential language
// These patterns only match when user explicitly refers back to prior context
const FOLLOWUP_PATTERNS = [
  // Explicit referential language (pronouns, demonstratives referring to prior results)
  /^(what about|how about) (that|those|these|this|them|it)\b/i,
  /^(and |also |additionally )(for |show |break|filter)/i,
  /^(show me more|more details|break (it|that|this) down)/i,
  /^(the same|same thing|that data|those results|these numbers) (for|by|in|with)/i,
  
  // Explicit continuation language
  /^(now |ok |okay |alright |great |thanks,?) (show|tell|give|break|filter|focus) (me )?(the same|that|those|it)/i,
  
  // Explicit drill-down requests (must reference prior context)
  /^(drill|focus|narrow|zoom) (down|in|into) (on )?(that|those|this|these|it)/i,
  
  // Explicit prior query references
  /\b(previous|last|earlier|above|prior)\b.{0,20}\b(query|question|data|results?|analysis)\b/i,
  
  // Short dimensional requests that imply continuation (e.g., "by supplier" after a spend query)
  // Only matches when starting with "by" AND no other context provided
  /^by (supplier|commodity|entity)$/i,
];

export class ContextOrchestrator {
  /**
   * Load session state from database
   * Creates new session if not found
   */
  async loadSession(threadId: string, userId?: string): Promise<SessionState> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `SELECT * FROM chat_session_context WHERE thread_id = $1`,
        [threadId]
      );
      
      if (result.rows.length > 0) {
        const row = result.rows[0];
        console.log(`[ContextOrchestrator] Loaded session for thread ${threadId}`);
        
        return SessionStateSchema.parse({
          threadId: row.thread_id,
          userId: row.user_id,
          recentTurns: row.recent_turns || [],
          episodicSummaries: row.episodic_summaries || [],
          resolvedEntities: row.resolved_entities || {},
          lastQueryContext: row.last_query_context,
          activeInsight: row.active_insight,
          defaultFilters: row.default_filters || { years: [2023, 2024] },
          tokenUsage: row.token_usage || {},
          createdAt: new Date(row.created_at).getTime(),
          updatedAt: new Date(row.updated_at).getTime(),
        });
      }
      
      // Create new session
      console.log(`[ContextOrchestrator] Creating new session for thread ${threadId}`);
      const newSession = SessionStateSchema.parse({
        threadId,
        userId,
      });
      
      await this.saveSession(newSession);
      return newSession;
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Save session state to database
   */
  async saveSession(session: SessionState): Promise<void> {
    const client = await Database.getClient();
    
    try {
      await client.query(
        `INSERT INTO chat_session_context (
          thread_id, user_id, resolved_entities, last_query_context,
          episodic_summaries, recent_turns, default_filters, active_insight,
          token_usage, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
        ON CONFLICT (thread_id) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          resolved_entities = EXCLUDED.resolved_entities,
          last_query_context = EXCLUDED.last_query_context,
          episodic_summaries = EXCLUDED.episodic_summaries,
          recent_turns = EXCLUDED.recent_turns,
          default_filters = EXCLUDED.default_filters,
          active_insight = EXCLUDED.active_insight,
          token_usage = EXCLUDED.token_usage,
          updated_at = NOW()`,
        [
          session.threadId,
          session.userId || null,
          JSON.stringify(session.resolvedEntities),
          session.lastQueryContext ? JSON.stringify(session.lastQueryContext) : null,
          JSON.stringify(session.episodicSummaries),
          JSON.stringify(session.recentTurns),
          JSON.stringify(session.defaultFilters),
          session.activeInsight ? JSON.stringify(session.activeInsight) : null,
          JSON.stringify(session.tokenUsage),
        ]
      );
      
      console.log(`[ContextOrchestrator] Saved session for thread ${session.threadId}`);
    } finally {
      client.release();
    }
  }
  
  /**
   * Update specific fields of session state
   */
  async updateSession(threadId: string, updates: Partial<SessionState>): Promise<SessionState> {
    const session = await this.loadSession(threadId);
    
    const updatedSession: SessionState = {
      ...session,
      ...updates,
      updatedAt: Date.now(),
    };
    
    await this.saveSession(updatedSession);
    return updatedSession;
  }
  
  /**
   * Append a conversation turn and auto-trim old turns
   */
  async appendInteraction(
    threadId: string,
    userMessage: string,
    assistantMessage: string
  ): Promise<SessionState> {
    const session = await this.loadSession(threadId);
    
    const newTurns = [
      ...session.recentTurns,
      { role: 'user' as const, content: userMessage, timestamp: Date.now() },
      { role: 'assistant' as const, content: assistantMessage, timestamp: Date.now() },
    ];
    
    // Trim to max recent turns
    const trimmedTurns = newTurns.slice(-MAX_RECENT_TURNS * 2);
    
    // If we trimmed, consider generating episodic summary (future enhancement)
    const needsSummarization = newTurns.length > trimmedTurns.length;
    if (needsSummarization) {
      console.log(`[ContextOrchestrator] Turns trimmed, consider generating episodic summary`);
    }
    
    return this.updateSession(threadId, {
      recentTurns: trimmedTurns,
    });
  }
  
  /**
   * Cache a resolved entity for future turns
   */
  async cacheEntity(
    threadId: string,
    entityType: 'suppliers' | 'commodities' | 'entities' | 'costGroups' | 'costCenters',
    rawInput: string,
    resolvedValue: string,
    confidence: number = 1.0,
    matchType: 'exact' | 'fuzzy' | 'inferred' = 'exact'
  ): Promise<void> {
    const session = await this.loadSession(threadId);
    
    const normalizedKey = rawInput.toLowerCase().trim();
    
    const updatedEntities = {
      ...session.resolvedEntities,
      [entityType]: {
        ...session.resolvedEntities[entityType],
        [normalizedKey]: {
          value: resolvedValue,
          confidence,
          matchType,
          resolvedAt: Date.now(),
        },
      },
    };
    
    await this.updateSession(threadId, {
      resolvedEntities: updatedEntities,
    });
    
    console.log(`[ContextOrchestrator] Cached ${entityType} resolution: "${rawInput}" -> "${resolvedValue}"`);
  }
  
  /**
   * Get cached entity resolution
   */
  getCachedEntity(
    session: SessionState,
    entityType: 'suppliers' | 'commodities' | 'entities' | 'costGroups' | 'costCenters',
    rawInput: string
  ): ResolvedEntity | null {
    const normalizedKey = rawInput.toLowerCase().trim();
    const cached = session.resolvedEntities[entityType]?.[normalizedKey];
    
    if (!cached) {
      return null;
    }
    
    // Check TTL
    const age = Date.now() - cached.resolvedAt;
    if (age > ENTITY_CACHE_TTL_MS) {
      console.log(`[ContextOrchestrator] Cached entity expired: ${entityType}/${normalizedKey}`);
      return null;
    }
    
    console.log(`[ContextOrchestrator] Cache hit: ${entityType}/${normalizedKey} -> "${cached.value}"`);
    return cached;
  }
  
  /**
   * Store query context for follow-up queries
   */
  async storeQueryContext(
    threadId: string,
    context: QueryContext
  ): Promise<void> {
    await this.updateSession(threadId, {
      lastQueryContext: {
        ...context,
        executedAt: Date.now(),
      },
    });
    
    console.log(`[ContextOrchestrator] Stored query context for table: ${context.table}`);
  }
  
  /**
   * Set active insight context
   */
  async setActiveInsight(
    threadId: string,
    insight: ActiveInsightContext | null
  ): Promise<void> {
    await this.updateSession(threadId, {
      activeInsight: insight,
    });
    
    if (insight) {
      console.log(`[ContextOrchestrator] Set active insight: #${insight.id} - ${insight.title}`);
    } else {
      console.log(`[ContextOrchestrator] Cleared active insight`);
    }
  }
  
  /**
   * Update default filters for session
   */
  async updateDefaultFilters(
    threadId: string,
    filters: Partial<SessionState['defaultFilters']>
  ): Promise<void> {
    const session = await this.loadSession(threadId);
    
    await this.updateSession(threadId, {
      defaultFilters: {
        ...session.defaultFilters,
        ...filters,
      },
    });
    
    console.log(`[ContextOrchestrator] Updated default filters:`, filters);
  }
  
  /**
   * Get conversation context string for LLM
   */
  buildConversationContext(session: SessionState): string {
    const parts: string[] = [];
    
    // Add episodic summaries
    if (session.episodicSummaries.length > 0) {
      parts.push('**Prior Conversation Summary:**');
      session.episodicSummaries.forEach((summary, i) => {
        parts.push(`${i + 1}. ${summary}`);
      });
      parts.push('');
    }
    
    // Add recent turns
    if (session.recentTurns.length > 0) {
      parts.push('**Recent Conversation:**');
      session.recentTurns.slice(-6).forEach(turn => {
        const prefix = turn.role === 'user' ? 'User' : 'Assistant';
        // Truncate long messages
        const content = turn.content.length > 500 
          ? turn.content.substring(0, 500) + '...' 
          : turn.content;
        parts.push(`${prefix}: ${content}`);
      });
      parts.push('');
    }
    
    // Add last query context
    if (session.lastQueryContext) {
      parts.push('**Last Query Context:**');
      parts.push(`- Table: ${session.lastQueryContext.table}`);
      parts.push(`- Filters: ${JSON.stringify(session.lastQueryContext.filters)}`);
      if (session.lastQueryContext.keyMetrics.length > 0) {
        parts.push(`- Key Metrics: ${session.lastQueryContext.keyMetrics.map(m => `${m.label}: ${m.value}`).join(', ')}`);
      }
      parts.push('');
    }
    
    // Add active insight context
    if (session.activeInsight) {
      parts.push('**Active Insight:**');
      parts.push(`- #${session.activeInsight.id}: ${session.activeInsight.title}`);
      parts.push(`- Category: ${session.activeInsight.category}`);
      if (session.activeInsight.commodities?.length) {
        parts.push(`- Commodities: ${session.activeInsight.commodities.join(', ')}`);
      }
      if (session.activeInsight.suppliers?.length) {
        parts.push(`- Suppliers: ${session.activeInsight.suppliers.join(', ')}`);
      }
      parts.push('');
    }
    
    return parts.join('\n');
  }
  
  // ============================================================
  // PHASE 2: Query Context Stacking & Filter Inheritance
  // ============================================================
  
  /**
   * Detect if a query is a follow-up to previous context
   * REQUIRES: Recent context (< 5 min) + explicit referential language
   * EXCLUDES: Queries with their own complete context (years, entities, comparisons)
   * 
   * CONSERVATIVE APPROACH: Only pattern-matched queries are follow-ups.
   * No blanket short-query heuristics that could misclassify standalone requests.
   */
  isFollowUpQuery(query: string, session: SessionState): boolean {
    // CRITICAL: Must have recent, non-stale context to be a follow-up
    if (!session.lastQueryContext) {
      return false;
    }
    
    const age = Date.now() - session.lastQueryContext.executedAt;
    if (age > QUERY_CONTEXT_STALENESS_MS) {
      console.log(`[ContextOrchestrator] Context too stale (${Math.round(age/1000)}s) - not a follow-up`);
      return false;
    }
    
    const normalizedQuery = query.toLowerCase().trim();
    
    // CRITICAL: Exclude queries that provide their own complete context
    // These are standalone queries even if they occur after a prior query
    const hasOwnContext = 
      /\b20\d{2}\b/.test(query) ||                                    // Has explicit year
      /\b(overall|total|all|entire|complete)\b/i.test(normalizedQuery) || // Scope markers
      /\bvs\.?\s*20\d{2}\b/i.test(query) ||                          // Year comparison
      /\b(compare|comparison)\b.{0,30}\b20\d{2}\b/i.test(query) ||   // Compare with year
      /^(what|show|tell|give|list|find)\s+(is|are|me|us)\s+/i.test(normalizedQuery) || // Question starters
      /^show\s+(top|me|all|the)/i.test(normalizedQuery);             // Show commands
    
    if (hasOwnContext) {
      console.log(`[ContextOrchestrator] Query has its own context - not a follow-up`);
      return false;
    }
    
    // ONLY explicit referential patterns qualify as follow-ups
    // NO blanket short-query heuristics - they cause false positives
    const matchesPattern = FOLLOWUP_PATTERNS.some(pattern => pattern.test(normalizedQuery));
    if (matchesPattern) {
      console.log(`[ContextOrchestrator] Follow-up detected by explicit referential pattern`);
      return true;
    }
    
    // Not a follow-up - treat as standalone query
    return false;
  }
  
  /**
   * Get inherited filters from previous query context
   * Returns filters that should be carried over to follow-up queries
   * CRITICAL: Only returns filters from valid, recent query context - never defaults
   */
  getInheritedFilters(session: SessionState): Partial<ExtractedEntities> {
    // CRITICAL: No query context = no inheritance (empty object)
    // This prevents stale defaults from bleeding into new queries
    if (!session.lastQueryContext) {
      console.log(`[ContextOrchestrator] No prior query context - no filter inheritance`);
      return {};
    }
    
    const ctx = session.lastQueryContext;
    const age = Date.now() - ctx.executedAt;
    
    // Only inherit from fresh context (within 5 minutes)
    // Stale context = empty object (not defaults)
    if (age > QUERY_CONTEXT_STALENESS_MS) {
      console.log(`[ContextOrchestrator] Query context stale (${Math.round(age/1000)}s) - no filter inheritance`);
      return {};
    }
    
    // Inherit filters from previous query
    const inherited: Partial<ExtractedEntities> = {};
    const filters = ctx.filters as Record<string, any>;
    
    if (filters.entity) inherited.entity = filters.entity;
    if (filters.costGroup) inherited.costGroup = filters.costGroup;
    if (filters.supplier) inherited.supplier = filters.supplier;
    if (filters.commodity) inherited.commodity = filters.commodity;
    if (filters.costCenter) inherited.costCenter = filters.costCenter;
    if (filters.years) inherited.years = filters.years;
    if (filters.year) inherited.year = filters.year;
    
    const inheritedCount = Object.keys(inherited).filter(k => (inherited as any)[k]).length;
    if (inheritedCount > 0) {
      console.log(`[ContextOrchestrator] Inherited ${inheritedCount} filters from prior query`);
    }
    return inherited;
  }
  
  /**
   * Merge new entities with inherited filters
   * New entities take precedence over inherited ones
   */
  mergeWithInheritedFilters(
    newEntities: ExtractedEntities,
    inherited: Partial<ExtractedEntities>
  ): ExtractedEntities {
    const merged: ExtractedEntities = { ...newEntities };
    
    // Only inherit if new entity is not explicitly set
    if (!merged.entity && inherited.entity) {
      merged.entity = inherited.entity;
      console.log(`[ContextOrchestrator] Inherited entity: ${inherited.entity}`);
    }
    if (!merged.costGroup && inherited.costGroup) {
      merged.costGroup = inherited.costGroup;
      console.log(`[ContextOrchestrator] Inherited costGroup: ${inherited.costGroup}`);
    }
    if (!merged.supplier && inherited.supplier) {
      merged.supplier = inherited.supplier;
      console.log(`[ContextOrchestrator] Inherited supplier: ${inherited.supplier}`);
    }
    if (!merged.commodity && inherited.commodity) {
      merged.commodity = inherited.commodity;
      console.log(`[ContextOrchestrator] Inherited commodity: ${inherited.commodity}`);
    }
    if (!merged.costCenter && inherited.costCenter) {
      merged.costCenter = inherited.costCenter;
      console.log(`[ContextOrchestrator] Inherited costCenter: ${inherited.costCenter}`);
    }
    // Years: prefer new, fall back to inherited, then default
    if (!merged.years?.length && !merged.year) {
      if (inherited.years?.length) {
        merged.years = inherited.years;
      } else if (inherited.year) {
        merged.year = inherited.year;
      }
    }
    
    return merged;
  }
  
  /**
   * Get previous query's data table for context
   */
  getPreviousQueryTable(session: SessionState): string | null {
    if (!session.lastQueryContext) return null;
    return session.lastQueryContext.table || null;
  }
  
  /**
   * Get previous query's top results for comparison context
   */
  getPreviousTopResults(session: SessionState): any[] {
    if (!session.lastQueryContext) return [];
    return session.lastQueryContext.topResults || [];
  }
  
  // ============================================================
  // PHASE 3: Memory Tiering & Episodic Summarization
  // ============================================================
  
  /**
   * Generate an episodic summary from conversation turns
   * Uses simple extraction without LLM to keep it fast
   */
  generateEpisodicSummary(turns: SessionState['recentTurns']): string {
    if (turns.length === 0) return '';
    
    // Extract key information from turns
    const topics: string[] = [];
    const entities: Set<string> = new Set();
    const amounts: string[] = [];
    
    for (const turn of turns) {
      const content = turn.content.toLowerCase();
      
      // Extract topics mentioned
      if (content.includes('spend') || content.includes('spending')) topics.push('spending analysis');
      if (content.includes('supplier')) topics.push('supplier analysis');
      if (content.includes('commodity') || content.includes('professional services')) topics.push('commodity analysis');
      if (content.includes('savings') || content.includes('opportunity')) topics.push('cost savings');
      if (content.includes('compare') || content.includes('versus')) topics.push('comparison');
      if (content.includes('trend') || content.includes('year')) topics.push('temporal analysis');
      
      // Extract entity names (simple pattern matching)
      const entityPatterns = [
        /\b(fisher|thermo|life sciences|biosciences)\b/gi,
        /\b(r&d|manufacturing|admin|overhead)\b/gi,
      ];
      for (const pattern of entityPatterns) {
        const matches = turn.content.match(pattern);
        if (matches) matches.forEach(m => entities.add(m));
      }
      
      // Extract dollar amounts mentioned
      const amountMatches = turn.content.match(/\$[\d,]+(?:\.\d{2})?(?:\s*(?:million|M|thousand|K))?/g);
      if (amountMatches) amounts.push(...amountMatches.slice(0, 2));
    }
    
    // Build summary
    const uniqueTopics = [...new Set(topics)].slice(0, 3);
    const summary = [
      `Topics: ${uniqueTopics.join(', ') || 'general inquiry'}`,
      entities.size > 0 ? `Entities: ${[...entities].slice(0, 3).join(', ')}` : '',
      amounts.length > 0 ? `Amounts: ${amounts.slice(0, 2).join(', ')}` : '',
    ].filter(Boolean).join('. ');
    
    return summary;
  }
  
  /**
   * Compress old turns into episodic summaries when memory exceeds threshold
   * Gated behind actual token pressure to avoid premature compression
   */
  async compressMemoryIfNeeded(threadId: string): Promise<SessionState> {
    try {
      const session = await this.loadSession(threadId);
      
      // Check if we need to compress (more than 2x max turns)
      if (session.recentTurns.length < MAX_RECENT_TURNS * 2) {
        return session;
      }
      
      // Additional check: estimate token usage before compressing
      const tokenUsage = this.calculateContextTokens(session);
      const contextThreshold = 8000; // Only compress if context > 8k tokens
      
      if (tokenUsage.total < contextThreshold) {
        console.log(`[ContextOrchestrator] Memory below threshold (${tokenUsage.total} tokens) - skipping compression`);
        return session;
      }
      
      console.log(`[ContextOrchestrator] Compressing memory: ${session.recentTurns.length} turns, ${tokenUsage.total} tokens`);
      
      // Take oldest half of turns for summarization
      const turnsToSummarize = session.recentTurns.slice(0, MAX_RECENT_TURNS);
      const turnsToKeep = session.recentTurns.slice(MAX_RECENT_TURNS);
      
      // Generate summary with error handling
      let summary: string;
      try {
        summary = this.generateEpisodicSummary(turnsToSummarize);
        if (!summary || summary.length < 10) {
          console.log(`[ContextOrchestrator] Generated summary too short - skipping compression`);
          return session;
        }
      } catch (summaryError) {
        console.error(`[ContextOrchestrator] Summary generation failed:`, summaryError);
        return session; // Return unchanged session on error
      }
      
      // Add to episodic summaries (with timestamp)
      const newSummaries = [
        ...session.episodicSummaries,
        `[${new Date().toISOString().split('T')[0]}] ${summary}`,
      ].slice(-MAX_EPISODIC_SUMMARIES);
      
      return this.updateSession(threadId, {
        recentTurns: turnsToKeep,
        episodicSummaries: newSummaries,
      });
    } catch (error) {
      console.error(`[ContextOrchestrator] Memory compression failed:`, error);
      // Return a minimal session on complete failure
      return this.loadSession(threadId);
    }
  }
  
  /**
   * Get tiered memory context with token awareness
   */
  getTieredMemoryContext(session: SessionState, maxTokens: number = 4000): string {
    const parts: string[] = [];
    let estimatedTokens = 0;
    
    // Priority 1: Episodic summaries (compressed, low token cost)
    if (session.episodicSummaries.length > 0) {
      const summaryText = session.episodicSummaries.join('\n');
      const summaryTokens = this.estimateTokens(summaryText);
      
      if (estimatedTokens + summaryTokens < maxTokens * 0.2) { // 20% budget for summaries
        parts.push('**Conversation History Summary:**');
        parts.push(summaryText);
        parts.push('');
        estimatedTokens += summaryTokens;
      }
    }
    
    // Priority 2: Recent turns (most relevant, higher token cost)
    if (session.recentTurns.length > 0) {
      const remainingBudget = maxTokens - estimatedTokens;
      const recentContext = this.buildRecentTurnsContext(session.recentTurns, remainingBudget);
      if (recentContext) {
        parts.push('**Recent Conversation:**');
        parts.push(recentContext);
        parts.push('');
      }
    }
    
    // Priority 3: Query context (structured, medium token cost)
    if (session.lastQueryContext) {
      const queryContextText = this.formatQueryContext(session.lastQueryContext);
      const queryTokens = this.estimateTokens(queryContextText);
      
      if (estimatedTokens + queryTokens < maxTokens) {
        parts.push(queryContextText);
      }
    }
    
    return parts.join('\n');
  }
  
  /**
   * Build recent turns context within token budget
   */
  private buildRecentTurnsContext(
    turns: SessionState['recentTurns'],
    maxTokens: number
  ): string {
    const formattedTurns: string[] = [];
    let estimatedTokens = 0;
    
    // Work backwards from most recent
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      const prefix = turn.role === 'user' ? 'User' : 'Assistant';
      
      // Truncate long messages
      let content = turn.content;
      if (content.length > 500) {
        content = content.substring(0, 500) + '...';
      }
      
      const formatted = `${prefix}: ${content}`;
      const turnTokens = this.estimateTokens(formatted);
      
      if (estimatedTokens + turnTokens > maxTokens) break;
      
      formattedTurns.unshift(formatted);
      estimatedTokens += turnTokens;
    }
    
    return formattedTurns.join('\n');
  }
  
  /**
   * Format query context for LLM
   */
  private formatQueryContext(ctx: QueryContext): string {
    const parts = ['**Last Query Context:**'];
    parts.push(`- Data Source: ${ctx.table}`);
    
    const filters = ctx.filters as Record<string, any>;
    const filterStrs = Object.entries(filters)
      .filter(([_, v]) => v !== undefined && v !== null)
      .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`);
    
    if (filterStrs.length > 0) {
      parts.push(`- Filters: ${filterStrs.join(', ')}`);
    }
    
    if (ctx.keyMetrics?.length > 0) {
      const metrics = ctx.keyMetrics.slice(0, 3)
        .map(m => `${m.label}: $${Number(m.value).toLocaleString()}`)
        .join(', ');
      parts.push(`- Key Results: ${metrics}`);
    }
    
    return parts.join('\n');
  }
  
  // ============================================================
  // PHASE 4: Token Management & Model-Aware Budgets
  // ============================================================
  
  /**
   * Estimate token count for text (rough approximation: ~4 chars per token)
   */
  estimateTokens(text: string): number {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }
  
  /**
   * Get token budget for a specific model
   */
  getTokenBudget(model: string): number {
    return MODEL_TOKEN_BUDGETS[model] || MODEL_TOKEN_BUDGETS['default'];
  }
  
  /**
   * Calculate context token usage for session
   */
  calculateContextTokens(session: SessionState): {
    recentTurns: number;
    episodicSummaries: number;
    queryContext: number;
    entities: number;
    total: number;
  } {
    const recentTurns = this.estimateTokens(
      session.recentTurns.map(t => t.content).join('\n')
    );
    
    const episodicSummaries = this.estimateTokens(
      session.episodicSummaries.join('\n')
    );
    
    const queryContext = session.lastQueryContext
      ? this.estimateTokens(JSON.stringify(session.lastQueryContext))
      : 0;
    
    const entities = this.estimateTokens(
      JSON.stringify(session.resolvedEntities)
    );
    
    return {
      recentTurns,
      episodicSummaries,
      queryContext,
      entities,
      total: recentTurns + episodicSummaries + queryContext + entities,
    };
  }
  
  /**
   * Track token usage for a query
   */
  async trackTokenUsage(
    threadId: string,
    model: string,
    inputTokens: number,
    outputTokens: number
  ): Promise<void> {
    const session = await this.loadSession(threadId);
    
    const currentUsage = session.tokenUsage[model] || { input: 0, output: 0, queries: 0 };
    
    const updatedUsage = {
      ...session.tokenUsage,
      [model]: {
        input: currentUsage.input + inputTokens,
        output: currentUsage.output + outputTokens,
        queries: currentUsage.queries + 1,
      },
    };
    
    await this.updateSession(threadId, { tokenUsage: updatedUsage });
    console.log(`[ContextOrchestrator] Token usage tracked: ${model} +${inputTokens}/${outputTokens}`);
  }
  
  /**
   * Get optimized context for a specific model's budget
   */
  getOptimizedContext(
    session: SessionState,
    model: string,
    reserveForResponse: number = 4000
  ): string {
    const totalBudget = this.getTokenBudget(model);
    const contextBudget = Math.floor((totalBudget - reserveForResponse) * 0.3); // 30% of remaining for context
    
    console.log(`[ContextOrchestrator] Context budget for ${model}: ${contextBudget} tokens`);
    
    return this.getTieredMemoryContext(session, contextBudget);
  }
  
  /**
   * Check if session is approaching token limits
   */
  isApproachingLimit(session: SessionState, model: string): boolean {
    const usage = this.calculateContextTokens(session);
    const budget = this.getTokenBudget(model);
    
    // Warn at 70% of budget
    const threshold = budget * 0.7;
    const isApproaching = usage.total > threshold;
    
    if (isApproaching) {
      console.log(`[ContextOrchestrator] Approaching token limit: ${usage.total}/${budget} (${Math.round(usage.total/budget*100)}%)`);
    }
    
    return isApproaching;
  }
  
  /**
   * Clean up old sessions (for maintenance)
   */
  async cleanupOldSessions(maxAgeDays: number = 30): Promise<number> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(
        `DELETE FROM chat_session_context 
         WHERE updated_at < NOW() - INTERVAL '${maxAgeDays} days'
         RETURNING thread_id`
      );
      
      console.log(`[ContextOrchestrator] Cleaned up ${result.rowCount} old sessions`);
      return result.rowCount || 0;
    } finally {
      client.release();
    }
  }
}

// Singleton instance
export const contextOrchestrator = new ContextOrchestrator();
