/**
 * Streamlined Query Pipeline (3-Stage Architecture)
 * 
 * Replaces the 5-stage enhanced-pipeline with a simplified flow:
 * 1. CONTEXT INGESTION - Normalize query, extract entities, inject context
 * 2. INTENT GROUNDING - Metadata filter → Graph routing → Pattern match
 * 3. EXECUTION - Run SQL via RetrievalService, format response
 * 
 * Uses Mastra patterns: Zod validation, Chain-of-Thought reasoning, 
 * metadata table filtering, and graph-based routing.
 */

import { 
  QueryDescriptor, 
  QueryDescriptorSchema,
  ExecutionPlan,
  ExecutionPlanSchema,
  QueryResult,
  PipelineStage,
  PipelineExecution,
  Strategy,
  ExtractedEntities,
  SessionState
} from '@/lib/types/pipeline-types';
import { metadataTableClassifier } from '@/lib/services/metadata-table-classifier';
// TODO: Consolidation - graph-table-router service removed
import { retrievalService } from '@/lib/services/retrieval-service';
import { entityResolutionService, DimensionType } from '@/lib/services/entity-resolution-service';
import { findQueryPattern, QueryPattern } from './schema-registry';
import { schemaSemanticSearch } from './schema-semantic-search';
import { insightContextManager, type ActiveInsightContext } from '@/lib/services/insight-context-manager';
import { normalizeCommodity } from '@/lib/config/commodity-normalization';
import { applyQueryIntentRules, AppliedRule, getDefaultYearFilter, getEntityMatchType } from '@/lib/services/query-intent-ruleset';
import { nanoid } from 'nanoid';
import { contextOrchestrator } from '@/lib/services/context-orchestrator';

interface PipelineInput {
  query: string;
  threadId?: string;
  conversationHistory?: Array<{ role: string; content: string }>;
  sessionState?: SessionState;
  sessionContext?: string;
}

interface PipelineOutput {
  result: QueryResult;
  execution: PipelineExecution;
}

interface EntityValidationResult {
  isValid: boolean;
  unresolvedDimensions: string[];
  suggestedAlternatives: Map<string, string[]>;
  clarificationMessage?: string;
}

interface QueryDimensionIntent {
  dimension: 'account' | 'cost_center' | 'commodity' | 'entity' | 'cost_group' | 'supplier' | 'fim_account';
  mentionedValue: string;
  resolved: boolean;
}

// ==================== STAGE 1: CONTEXT INGESTION ====================

class ContextIngestionStage {
  private normalizeQuery(query: string): string {
    return query
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[""]/g, '"')
      .replace(/['']/, "'");
  }

  private async extractEntitiesAsync(query: string, sessionState?: SessionState): Promise<ExtractedEntities> {
    const normalizedQuery = query.toLowerCase();
    const entities: ExtractedEntities = { limit: 10 };
    
    // Apply session default filters if available
    if (sessionState?.defaultFilters) {
      if (sessionState.defaultFilters.entity) {
        entities.entity = sessionState.defaultFilters.entity;
        console.log(`[EntityExtraction] Using session default entity: ${entities.entity}`);
      }
      if (sessionState.defaultFilters.costGroup) {
        entities.costGroup = sessionState.defaultFilters.costGroup;
        console.log(`[EntityExtraction] Using session default costGroup: ${entities.costGroup}`);
      }
    }

    // Extract year - ONLY if explicitly mentioned in query
    // When no year specified, retrieval service defaults to multi-year (2023+2024)
    // FIX: Detect explicit year ranges with two distinct years (e.g., "FY2023-2024", "FY2023 vs FY2024")
    // and skip extraction to allow retrieval service to use multi-year logic
    // NOTE: Only skip when we confirm TWO DIFFERENT years are mentioned to avoid false positives
    const yearRangeMatch = query.match(/(?:FY)?(\d{4})\s*(?:-|to|and|vs|versus)\s*(?:FY)?(\d{4})/i);
    const hasTwoDistinctYears = yearRangeMatch && yearRangeMatch[1] !== yearRangeMatch[2];
    
    if (!hasTwoDistinctYears) {
      // Single year or no range - extract the year if present
      const yearMatch = query.match(/20\d{2}/);
      if (yearMatch) {
        entities.year = parseInt(yearMatch[0]);
      } else {
        // No explicit year mentioned - apply default year filter rule
        // Default to 2023-2024 unless user explicitly mentions 2025
        const defaultYears = getDefaultYearFilter(query);
        entities.years = defaultYears;
        console.log(`[EntityExtraction] No year specified - using default filter: ${defaultYears.join(', ')}`);
      }
    } else {
      // Explicit range with two different years - use both years
      entities.years = [parseInt(yearRangeMatch![1]), parseInt(yearRangeMatch![2])];
      console.log(`[EntityExtraction] Year range detected (${yearRangeMatch![1]}-${yearRangeMatch![2]}) - using multi-year query`);
    }

    // Extract quarter
    const quarterMatch = normalizedQuery.match(/q([1-4])/i);
    if (quarterMatch) {
      entities.quarter = `Q${quarterMatch[1]}`;
    }

    // Extract limit
    const limitMatch = query.match(/top\s+(\d+)/i);
    if (limitMatch) {
      entities.limit = parseInt(limitMatch[1]);
    }

    // Extract cost center by pattern
    const costCenterMatch = normalizedQuery.match(/cost\s+center\s+(\d+)/);
    if (costCenterMatch) {
      entities.costCenter = costCenterMatch[1];
    }

    // CRITICAL FIX: Only skip entity resolution for pure calculation queries WITHOUT entity mentions
    // Queries like "total spend for LEAsheville" or "sum by supplier" need entity resolution!
    // Check if query mentions specific entities that need resolution
    const hasEntityMention = /\b(leasheville|letiger|legroupoffice|manufacturing overhead|service overhead|r&d|g&a|marketing|selling|professional services|it services|accenture|ilensys|cyient|cognizant)\b/i.test(query);
    
    // Only skip for pure aggregation queries without entity mentions
    const isPureCalculationQuery = /\b(ratio|concentration|percentage|rate|average|mean|median|distribution)\b/i.test(query) && !hasEntityMention;
    
    if (isPureCalculationQuery) {
      console.log('[EntityResolution] Skipping entity resolution for pure calculation query (no entity mentions)');
      return entities;
    }
    
    // Always resolve entities for total/sum/count queries that mention specific entities
    if (hasEntityMention) {
      console.log('[EntityResolution] Entity mention detected - proceeding with entity resolution');
    }

    // Use EntityResolutionService for database-backed entity resolution
    // Check session cache BEFORE calling resolution service to avoid redundant DB hits
    const threadId = sessionState?.threadId;
    const entitiesToCache: Array<{ type: 'entities' | 'suppliers' | 'commodities' | 'costGroups' | 'costCenters', raw: string, resolved: string, confidence: number }> = [];
    
    // Helper to check cache before resolution
    const checkCacheFirst = (
      type: 'entities' | 'suppliers' | 'commodities' | 'costGroups' | 'costCenters',
      rawInput: string
    ): string | null => {
      if (!sessionState) return null;
      const cached = contextOrchestrator.getCachedEntity(sessionState, type, rawInput);
      if (cached) {
        console.log(`[EntityCache] Cache hit for ${type}: "${rawInput}" -> "${cached.value}"`);
        return cached.value;
      }
      return null;
    };
    
    try {
      const resolvedEntities = await entityResolutionService.resolveFromQuery(query);
      
      // Map resolved entities to ExtractedEntities format with session caching
      const hfmEntities = resolvedEntities.get('hfm_entity');
      if (hfmEntities && hfmEntities.length > 0) {
        const resolved = hfmEntities[0];
        const cached = checkCacheFirst('entities', resolved.inputValue);
        if (cached) {
          entities.entity = cached;
        } else {
          entities.entity = resolved.canonicalValue;
          if (threadId) {
            entitiesToCache.push({ type: 'entities', raw: resolved.inputValue, resolved: resolved.canonicalValue, confidence: resolved.confidence || 1.0 });
          }
        }
      }

      const costGroups = resolvedEntities.get('hfm_cost_group');
      if (costGroups && costGroups.length > 0) {
        const resolved = costGroups[0];
        const cached = checkCacheFirst('costGroups', resolved.inputValue);
        if (cached) {
          entities.costGroup = cached;
        } else {
          entities.costGroup = resolved.canonicalValue;
          if (threadId) {
            entitiesToCache.push({ type: 'costGroups', raw: resolved.inputValue, resolved: resolved.canonicalValue, confidence: resolved.confidence || 1.0 });
          }
        }
      }

      const suppliers = resolvedEntities.get('supplier');
      if (suppliers && suppliers.length > 0) {
        const resolved = suppliers[0];
        const cached = checkCacheFirst('suppliers', resolved.inputValue);
        if (cached) {
          entities.supplier = cached;
        } else {
          entities.supplier = resolved.canonicalValue;
          if (threadId) {
            entitiesToCache.push({ type: 'suppliers', raw: resolved.inputValue, resolved: resolved.canonicalValue, confidence: resolved.confidence || 1.0 });
          }
        }
      }

      const commodities = resolvedEntities.get('commodity');
      if (commodities && commodities.length > 0) {
        const resolved = commodities[0];
        const normalized = normalizeCommodity(resolved.canonicalValue);
        const cached = checkCacheFirst('commodities', resolved.inputValue);
        if (cached) {
          entities.commodity = cached;
        } else {
          entities.commodity = normalized.canonical;
          if (threadId) {
            entitiesToCache.push({ type: 'commodities', raw: resolved.inputValue, resolved: normalized.canonical, confidence: resolved.confidence || 1.0 });
          }
        }
      }

      const fimAccounts = resolvedEntities.get('fim_account');
      if (fimAccounts && fimAccounts.length > 0) {
        entities.fimAccount = fimAccounts[0].canonicalValue;
      }

      const accounts = resolvedEntities.get('account');
      if (accounts && accounts.length > 0) {
        entities.account = accounts[0].canonicalValue;
      }

      const costCenters = resolvedEntities.get('cost_center');
      if (costCenters && costCenters.length > 0 && !entities.costCenter) {
        const resolved = costCenters[0];
        const cached = checkCacheFirst('costCenters', resolved.inputValue);
        if (cached) {
          entities.costCenter = cached;
        } else {
          entities.costCenter = resolved.canonicalValue;
          if (threadId) {
            entitiesToCache.push({ type: 'costCenters', raw: resolved.inputValue, resolved: resolved.canonicalValue, confidence: resolved.confidence || 1.0 });
          }
        }
      }

      // Batch cache all new entity resolutions (awaited to ensure persistence)
      if (threadId && entitiesToCache.length > 0) {
        await Promise.all(
          entitiesToCache.map(e => 
            contextOrchestrator.cacheEntity(threadId, e.type, e.raw, e.resolved, e.confidence)
          )
        );
        console.log(`[EntityCache] Cached ${entitiesToCache.length} entity resolutions`);
      }

    } catch (error) {
      console.error('[EntityExtraction] Resolution failed, using fallback:', error);
      // Fallback to basic pattern matching for critical entities
      this.fallbackEntityExtraction(normalizedQuery, entities);
    }

    return entities;
  }

  private fallbackEntityExtraction(normalizedQuery: string, entities: ExtractedEntities): void {
    // Fallback cost group extraction
    const costGroups: Record<string, string> = {
      'r&d': 'R&D',
      'manufacturing overhead': 'Manufacturing Overhead',
      'marketing': 'Marketing',
      'selling': 'Selling',
      'g&a': 'G&A',
      'service overhead': 'Service Overhead'
    };
    for (const [pattern, canonical] of Object.entries(costGroups)) {
      if (normalizedQuery.includes(pattern)) {
        entities.costGroup = canonical;
        break;
      }
    }

    // Fallback HFM entity extraction
    const hfmEntities: Record<string, string> = {
      'leasheville': 'LEAsheville',
      'legroupoffice': 'LEGroupOffice',
      'letiger': 'LETiger-SVC'
    };
    for (const [pattern, canonical] of Object.entries(hfmEntities)) {
      if (normalizedQuery.includes(pattern)) {
        entities.entity = canonical;
        break;
      }
    }
  }

  /**
   * Validates that required entities were resolved for dimension-specific queries.
   * Returns clarification guidance when specific dimensions are mentioned but not resolved.
   * Also handles cross-dimension disambiguation (e.g., "Professional Services" exists as commodity but not account).
   */
  async validateEntityResolution(
    query: string, 
    entities: ExtractedEntities
  ): Promise<EntityValidationResult> {
    const normalizedQuery = query.toLowerCase();
    const intendedDimensions: QueryDimensionIntent[] = [];
    const unresolvedDimensions: string[] = [];
    const suggestedAlternatives = new Map<string, string[]>();
    const crossDimensionMatches = new Map<string, { dimension: string; value: string; spend: number }[]>();

    // Detect dimension-specific query patterns with improved regex
    // Enhanced patterns to handle punctuation, quotes, and pluralized terms
    const dimensionPatterns: Array<{
      dimension: QueryDimensionIntent['dimension'];
      patterns: RegExp[];
      entityKey: keyof ExtractedEntities;
      extractValue: (match: RegExpMatchArray | null) => string | null;
    }> = [
      {
        dimension: 'account',
        patterns: [
          /(?:for|spending\s+for|show)\s+["']?([^"'\n]+?)["']?\s+accounts?\b/i,
          /["']?([^"'\n]+?)["']?\s+accounts?\s+spending/i,
          /accounts?\s*:\s*["']?([^"'\n]+?)["']?(?:\s|$)/i,
          /\b(professional\s+services|it\s+services|consulting)\s+accounts?\b/i
        ],
        entityKey: 'account',
        extractValue: (m) => m ? m[1]?.trim() : null
      },
      {
        dimension: 'fim_account',
        patterns: [
          /fim\s+accounts?\s+["']?([^"'\n]+?)["']?(?:\s|$)/i,
          /["']?([^"'\n]+?)["']?\s+fim\s+accounts?\b/i
        ],
        entityKey: 'fimAccount',
        extractValue: (m) => m ? m[1]?.trim() : null
      },
      {
        dimension: 'cost_center',
        patterns: [
          /cost\s+centers?\s+["']?(\d+)["']?/i,
          /\bcc\s*["']?(\d+)["']?/i,
          /department\s+["']?(\d+)["']?/i,
          /cost\s+centers?\s+["']?([^"'\n]+?)["']?(?:\s|$)/i
        ],
        entityKey: 'costCenter',
        extractValue: (m) => m ? m[1]?.trim() : null
      },
      {
        dimension: 'commodity',
        patterns: [
          /["']?([^"'\n]+?)["']?\s+commodity\b/i,
          /commodity\s*:\s*["']?([^"'\n]+?)["']?(?:\s|$)/i,
          /spending\s+on\s+["']?([^"'\n]+?)["']?\s+services\b/i,
          /\b(professional\s+services|it\s+services|mro\s+services)\b(?:\s+commodity)?\b/i
        ],
        entityKey: 'commodity',
        extractValue: (m) => m ? m[1]?.trim() : null
      }
    ];

    // Check each dimension pattern
    for (const { dimension, patterns, entityKey, extractValue } of dimensionPatterns) {
      for (const pattern of patterns) {
        const match = query.match(pattern);
        if (match) {
          const mentionedValue = extractValue(match);
          if (mentionedValue && mentionedValue.length > 2) { // Minimum 3 chars to avoid noise
            const resolvedValue = entities[entityKey] as string | undefined;
            const hasResolution = Boolean(resolvedValue);
            
            // Check if resolved value matches the mentioned value (within similarity threshold)
            const isExactMatch = hasResolution && 
              resolvedValue!.toLowerCase().includes(mentionedValue.toLowerCase());
            const isMismatch = hasResolution && !isExactMatch;
            
            intendedDimensions.push({
              dimension,
              mentionedValue,
              resolved: isExactMatch
            });
            
            // Flag as unresolved if: no resolution OR resolved to a different value
            if (!hasResolution || isMismatch) {
              const mismatchNote = isMismatch 
                ? ` (resolved to "${resolvedValue}" which may not match)` 
                : '';
              unresolvedDimensions.push(`${dimension}: "${mentionedValue}"${mismatchNote}`);
              
              // Get suggestions from the same dimension
              const alternatives = await this.getSimilarDimensionValues(dimension, mentionedValue);
              // Filter out the already-resolved value to avoid redundancy
              const filteredAlternatives = alternatives.filter(
                alt => alt.toLowerCase() !== resolvedValue?.toLowerCase()
              );
              if (filteredAlternatives.length > 0) {
                suggestedAlternatives.set(dimension, filteredAlternatives);
              }
              
              // Check OTHER dimensions for this value (cross-dimension disambiguation)
              const otherDimensions: DimensionType[] = ['account', 'commodity', 'cost_center', 'supplier', 'hfm_entity', 'hfm_cost_group', 'fim_account'];
              for (const otherDim of otherDimensions) {
                if (otherDim !== dimension) {
                  const crossMatch = await this.findExactOrFuzzyMatch(otherDim, mentionedValue);
                  // Only include cross-dimension matches that are EXACT or very high confidence
                  if (crossMatch && crossMatch.value.toLowerCase().includes(mentionedValue.toLowerCase())) {
                    if (!crossDimensionMatches.has(mentionedValue)) {
                      crossDimensionMatches.set(mentionedValue, []);
                    }
                    crossDimensionMatches.get(mentionedValue)!.push(crossMatch);
                  }
                }
              }
            }
            break; // Only match one pattern per dimension
          }
        }
      }
    }

    // If we detected unresolved dimension-specific queries, generate clarification
    if (unresolvedDimensions.length > 0) {
      const clarificationParts: string[] = [];
      
      // Check for cross-dimension matches first - this is the most helpful case
      if (crossDimensionMatches.size > 0) {
        clarificationParts.push(`**Clarification needed:**\n`);
        
        for (const [term, matches] of crossDimensionMatches) {
          const sortedMatches = matches.sort((a, b) => b.spend - a.spend);
          const bestMatch = sortedMatches[0];
          
          clarificationParts.push(`I found "${term}" as a **${this.formatDimensionName(bestMatch.dimension)}** (not an account):`);
          clarificationParts.push(`  - **${bestMatch.value}** with $${(bestMatch.spend / 1000000).toFixed(2)}M spend`);
          
          if (sortedMatches.length > 1) {
            clarificationParts.push(`\n  Also found in other dimensions:`);
            for (const m of sortedMatches.slice(1, 3)) {
              clarificationParts.push(`  - ${this.formatDimensionName(m.dimension)}: ${m.value}`);
            }
          }
          
          clarificationParts.push(`\nWould you like me to show **${bestMatch.dimension}** spending for "${bestMatch.value}" instead?`);
        }
      } else {
        // No cross-dimension matches - standard clarification
        clarificationParts.push(`I couldn't find exact matches for the following in our database:\n`);
        
        for (const unresolved of unresolvedDimensions) {
          clarificationParts.push(`- ${unresolved}`);
        }
        
        // Add suggestions if available
        if (suggestedAlternatives.size > 0) {
          clarificationParts.push(`\n**Did you mean one of these?**`);
          for (const [dimension, alternatives] of suggestedAlternatives) {
            clarificationParts.push(`\n*${this.formatDimensionName(dimension)}:*`);
            for (const alt of alternatives.slice(0, 5)) {
              clarificationParts.push(`  - ${alt}`);
            }
          }
        }
        
        clarificationParts.push(`\n\nPlease clarify which specific ${unresolvedDimensions.length === 1 ? 'item' : 'items'} you'd like to analyze.`);
      }

      return {
        isValid: false,
        unresolvedDimensions,
        suggestedAlternatives,
        clarificationMessage: clarificationParts.join('\n')
      };
    }

    return {
      isValid: true,
      unresolvedDimensions: [],
      suggestedAlternatives
    };
  }

  /**
   * Find exact or fuzzy match in a specific dimension
   */
  private async findExactOrFuzzyMatch(
    dimension: DimensionType,
    searchTerm: string
  ): Promise<{ dimension: string; value: string; spend: number } | null> {
    try {
      const resolved = await entityResolutionService.resolve(
        searchTerm,
        dimension,
        { 
          fuzzyThreshold: 0.6,
          maxAlternatives: 1,
          enableSemanticSearch: false 
        }
      );
      
      if (resolved.matchType !== 'none' && resolved.confidence >= 70) {
        return {
          dimension,
          value: resolved.canonicalValue,
          spend: resolved.totalSpend || 0
        };
      }
      
      return null;
    } catch (error) {
      return null;
    }
  }

  private formatDimensionName(dimension: string): string {
    const names: Record<string, string> = {
      'account': 'Account',
      'fim_account': 'FIM Account',
      'cost_center': 'Cost Center',
      'commodity': 'Commodity',
      'entity': 'HFM Entity',
      'cost_group': 'Cost Group',
      'supplier': 'Supplier'
    };
    return names[dimension] || dimension;
  }

  private async getSimilarDimensionValues(
    dimension: string, 
    searchTerm: string
  ): Promise<string[]> {
    try {
      // Use entity resolution service to find similar values
      const resolved = await entityResolutionService.resolve(
        searchTerm,
        dimension as DimensionType,
        { 
          fuzzyThreshold: 0.3,
          maxAlternatives: 5,
          enableSemanticSearch: true 
        }
      );
      
      if (resolved.alternatives && resolved.alternatives.length > 0) {
        return resolved.alternatives.map(alt => alt.value);
      }
      
      // If no alternatives found, return canonical value if it's different
      if (resolved.matchType !== 'none' && resolved.canonicalValue !== searchTerm) {
        return [resolved.canonicalValue];
      }
      
      return [];
    } catch (error) {
      console.error(`[EntityValidation] Failed to get similar values for ${dimension}:`, error);
      return [];
    }
  }

  private extractEntities(query: string): ExtractedEntities {
    // Synchronous wrapper - basic extraction only
    // Full async extraction happens in execute()
    const normalizedQuery = query.toLowerCase();
    const entities: ExtractedEntities = { limit: 10 };

    // Extract year - ONLY if explicitly mentioned in query
    const yearMatch = query.match(/20\d{2}/);
    if (yearMatch) {
      entities.year = parseInt(yearMatch[0]);
    }
    // No default year - let retrieval service handle multi-year logic

    const quarterMatch = normalizedQuery.match(/q([1-4])/i);
    if (quarterMatch) {
      entities.quarter = `Q${quarterMatch[1]}`;
    }

    const limitMatch = query.match(/top\s+(\d+)/i);
    if (limitMatch) {
      entities.limit = parseInt(limitMatch[1]);
    }

    return entities;
  }

  async execute(input: PipelineInput): Promise<{ 
    descriptor: QueryDescriptor; 
    stage: PipelineStage;
    entityValidation?: EntityValidationResult;
  }> {
    const startTime = Date.now();
    const stage: PipelineStage = {
      stageName: 'CONTEXT_INGESTION',
      status: 'processing',
      startTime
    };

    try {
      const normalizedQuery = this.normalizeQuery(input.query);
      let entities = await this.extractEntitiesAsync(normalizedQuery, input.sessionState);

      // PHASE 2: Follow-up detection and filter inheritance
      if (input.sessionState) {
        const isFollowUp = contextOrchestrator.isFollowUpQuery(input.query, input.sessionState);
        
        if (isFollowUp) {
          console.log(`[Stage1] Follow-up query detected - inheriting filters from previous context`);
          const inherited = contextOrchestrator.getInheritedFilters(input.sessionState);
          entities = contextOrchestrator.mergeWithInheritedFilters(entities, inherited);
          
          // Log inheritance for debugging
          const inheritedKeys = Object.keys(inherited).filter(k => (inherited as any)[k]);
          if (inheritedKeys.length > 0) {
            console.log(`[Stage1] Inherited filters: ${inheritedKeys.join(', ')}`);
          }
        }
      }

      // Validate entity resolution - check if dimension-specific queries resolved correctly
      const entityValidation = await this.validateEntityResolution(input.query, entities);
      
      if (!entityValidation.isValid) {
        console.log(`[Stage1] Entity validation failed:`, entityValidation.unresolvedDimensions);
      }

      // Check for active insight context
      let conversationContext: string | undefined;
      let activeInsightId: number | undefined;

      if (input.threadId && insightContextManager.hasActiveInsight(input.threadId)) {
        const activeInsight = insightContextManager.getActiveInsightContext(input.threadId);
        if (activeInsight) {
          activeInsightId = activeInsight.id;
          conversationContext = `Active insight: ${activeInsight.title}`;
        }
      }
      
      // Build conversation context from history for followup queries
      // Priority: sessionContext (from ContextOrchestrator) > conversationHistory (from request)
      if (input.sessionContext) {
        conversationContext = conversationContext 
          ? `${conversationContext}\n\n${input.sessionContext}`
          : input.sessionContext;
        console.log(`[Stage1] Injected session context: ${input.sessionContext.length} chars`);
      } else if (input.conversationHistory && input.conversationHistory.length > 0) {
        const historyContext = input.conversationHistory
          .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content.substring(0, 500)}`)
          .join('\n\n');
        conversationContext = conversationContext 
          ? `${conversationContext}\n\nConversation History:\n${historyContext}`
          : `Conversation History:\n${historyContext}`;
        console.log(`[Stage1] Injected conversation context from ${input.conversationHistory.length} messages`);
      }

      const descriptor: QueryDescriptor = {
        originalQuery: input.query,
        normalizedQuery,
        entities,
        conversationContext,
        activeInsightId,
        timestamp: Date.now()
      };

      // Validate with Zod
      QueryDescriptorSchema.parse(descriptor);

      stage.status = 'completed';
      stage.endTime = Date.now();
      stage.durationMs = stage.endTime - startTime;
      stage.output = { 
        entities, 
        normalizedQuery,
        entityValidationValid: entityValidation.isValid,
        unresolvedDimensions: entityValidation.unresolvedDimensions
      };

      console.log(`[Stage1] Context ingested in ${stage.durationMs}ms:`, entities);

      return { descriptor, stage, entityValidation };
    } catch (error: any) {
      stage.status = 'failed';
      stage.error = error.message;
      stage.endTime = Date.now();
      stage.durationMs = stage.endTime - startTime;
      throw error;
    }
  }
}

// ==================== STAGE 2: INTENT GROUNDING ====================

class IntentGroundingStage {
  async execute(descriptor: QueryDescriptor): Promise<{ plan: ExecutionPlan; stage: PipelineStage }> {
    const startTime = Date.now();
    const stage: PipelineStage = {
      stageName: 'INTENT_GROUNDING',
      status: 'processing',
      startTime
    };

    try {
      const reasoningSteps: string[] = [];

      // === STEP 0: EXPLICIT QUERY INTENT RULES (Highest Priority) ===
      // Check if query matches explicit business rules before any other routing
      // This prevents routing errors for known patterns like "Professional Services"
      const resolvedEntitiesForRules: Record<string, string> = {};
      if (descriptor.entities.entity) resolvedEntitiesForRules.hfm_entity = descriptor.entities.entity;
      if (descriptor.entities.commodity) resolvedEntitiesForRules.commodity = descriptor.entities.commodity;
      if (descriptor.entities.supplier) resolvedEntitiesForRules.supplier = descriptor.entities.supplier;
      if (descriptor.entities.costGroup) resolvedEntitiesForRules.hfm_cost_group = descriptor.entities.costGroup;
      
      const appliedRule = applyQueryIntentRules(descriptor.normalizedQuery, resolvedEntitiesForRules);
      
      if (appliedRule) {
        // Explicit rule matched - use rule-defined routing
        reasoningSteps.push(`QueryIntentRule: ${appliedRule.rule.id} (priority ${appliedRule.rule.priority})`);
        console.log(`[Stage2] Using explicit rule: ${appliedRule.rule.id} -> ${appliedRule.table}`);
        
        // Apply extracted filters to descriptor entities
        for (const [field, value] of Object.entries(appliedRule.extractedFilters)) {
          if (field === 'commodity' && !descriptor.entities.commodity) {
            descriptor.entities.commodity = value;
          } else if (field === 'coupa_hfm_cost_group' && !descriptor.entities.costGroup) {
            descriptor.entities.costGroup = value;
          }
        }
        
        // CRITICAL: Use ORDER_LIST strategy for coupa_directspend table (order queries)
        // coupa_directspend has different schema and needs list-style results, not spend aggregation
        const isOrderTable = appliedRule.table === 'coupa_directspend';
        const strategy = isOrderTable ? 'ORDER_LIST' : 'SPEND_AGGREGATION';
        
        console.log(`[Stage2] Strategy: ${strategy} for table: ${appliedRule.table}`);
        
        const plan: ExecutionPlan = {
          planType: 'dynamic',
          strategy,
          candidateTables: [appliedRule.table],
          primaryTable: appliedRule.table,
          joinPath: undefined,
          sqlTemplate: undefined,
          executionHints: {
            aggregationType: isOrderTable ? undefined : 'sum',
            groupByFields: appliedRule.rule.dimensions,
            filterConditions: { ...descriptor.entities, _ruleApplied: appliedRule.rule.id }
          },
          confidence: appliedRule.confidence,
          reasoning: reasoningSteps.join(' | ')
        };
        
        // Validate with Zod
        ExecutionPlanSchema.parse(plan);
        
        stage.status = 'completed';
        stage.endTime = Date.now();
        stage.durationMs = stage.endTime - startTime;
        stage.output = { plan, tableUsed: appliedRule.table, ruleApplied: appliedRule.rule.id };
        
        console.log(`[Stage2] Intent grounded via explicit rule in ${stage.durationMs}ms`);
        
        return { plan, stage };
      }

      // Step 1: Metadata Table Classification (only if no explicit rule matched)
      const tableClassification = await metadataTableClassifier.classifyTables(descriptor);
      reasoningSteps.push(`Tables: ${tableClassification.reasoning}`);

      // Step 2: Simplified routing (graph router consolidated)
      // Tables are already classified by metadata classifier above
      reasoningSteps.push('Table routing: Using metadata classifier results');

      // Step 3: Pattern Matching with Cost Group/Entity/Supplier/Commodity Override
      // CRITICAL: Bypass PATTERN_SQL for filtered queries requiring specific supplier/commodity handling
      // These require sophisticated filter handling only available in SPEND_AGGREGATION
      const queryLower = descriptor.normalizedQuery.toLowerCase();
      const hasCostGroupFilter = descriptor.entities.costGroup || 
        queryLower.includes('manufacturing overhead') || 
        queryLower.includes('service overhead') ||
        (queryLower.includes('overhead') && (queryLower.includes('by account') || queryLower.includes('by entity')));
      
      // FIX: Entity filter should trigger SPEND_AGGREGATION whenever entity is present
      // Previous logic only triggered for "cost center" queries, causing simple entity queries to bypass proper aggregation
      const hasEntityFilter = !!descriptor.entities.entity;
      
      // CRITICAL: Detect specific supplier/commodity even if entity resolution didn't find them
      // Look for patterns like "for X supplier", "supplier X", "X vendor", "spend with X"
      const supplierPatterns = [
        /(?:for|from|with|spend\s+(?:for|with|from)?)\s+([A-Z][A-Z0-9\s&\-]+?)(?:\s+supplier|\s+vendor)?(?:\s|$)/i,
        /(?:supplier|vendor)\s+([A-Z][A-Z0-9\s&\-]+?)(?:\s|$)/i,
        /spend\s+(?:for|with|from)\s+([A-Z][A-Z0-9\s&\-]+)/i
      ];
      const commodityPatterns = [
        /(?:for|on)\s+([A-Z][A-Za-z\s\-]+?)\s+commodity/i,
        /commodity\s+([A-Z][A-Za-z\s\-]+)/i
      ];
      
      // Check if query has a specific supplier mentioned (either resolved or pattern-matched)
      const hasResolvedSupplier = descriptor.entities.supplier && descriptor.entities.supplier.length > 0;
      const hasPatternSupplier = (queryLower.includes('supplier') || queryLower.includes('vendor')) && 
        supplierPatterns.some(p => p.test(descriptor.normalizedQuery));
      const hasSpecificSupplier = hasResolvedSupplier || hasPatternSupplier;
      
      // Check if query has a specific commodity mentioned (either resolved or pattern-matched)
      const hasResolvedCommodity = descriptor.entities.commodity && descriptor.entities.commodity.length > 0;
      const hasPatternCommodity = queryLower.includes('commodity') && 
        commodityPatterns.some(p => p.test(descriptor.normalizedQuery));
      const hasSpecificCommodity = hasResolvedCommodity || hasPatternCommodity;
      
      // CRITICAL: Detect "top suppliers" and "top commodities" aggregate queries
      // These need SPEND_AGGREGATION for proper multi-year handling even without specific names
      const isTopSuppliersQuery = (queryLower.includes('top') || queryLower.includes('highest') || queryLower.includes('largest')) && 
        (queryLower.includes('supplier') || queryLower.includes('vendor'));
      const isTopCommoditiesQuery = (queryLower.includes('top') || queryLower.includes('highest') || queryLower.includes('largest')) && 
        (queryLower.includes('commodit') || queryLower.includes('categor'));
      
      const requiresSpendAggregation = hasCostGroupFilter || hasEntityFilter || hasSpecificSupplier || hasSpecificCommodity || isTopSuppliersQuery || isTopCommoditiesQuery;

      const pattern = requiresSpendAggregation ? null : findQueryPattern(descriptor.normalizedQuery);
      let strategy: Strategy;
      let patternId: string | undefined;
      let plan: ExecutionPlan;

      if (requiresSpendAggregation) {
        // Force SPEND_AGGREGATION for cost group/entity/supplier/commodity filtered queries
        strategy = 'SPEND_AGGREGATION';
        const filterReason = hasCostGroupFilter ? 'cost_group filter' : 
                            hasEntityFilter ? 'entity cost_center filter' :
                            hasSpecificSupplier ? 'specific supplier filter' :
                            hasSpecificCommodity ? 'specific commodity filter' :
                            isTopSuppliersQuery ? 'top suppliers aggregation' :
                            'top commodities aggregation';
        reasoningSteps.push(`Pattern: Bypassed for ${filterReason}, using SPEND_AGGREGATION for proper filter handling`);
        console.log(`[Stage2] Forcing SPEND_AGGREGATION: ${filterReason} detected`);

        // Select appropriate table based on filter type
        // Supplier/commodity queries (including top/aggregate queries) need baanspending
        // Cost group/entity queries need coupaspending
        const targetTable = (hasSpecificSupplier || hasSpecificCommodity || isTopSuppliersQuery || isTopCommoditiesQuery) ? 'baanspending' : 'coupaspending';
        
        plan = {
          planType: 'dynamic',
          strategy,
          candidateTables: [targetTable],
          primaryTable: targetTable,
          joinPath: undefined,
          sqlTemplate: undefined,
          executionHints: {
            aggregationType: 'sum',
            groupByFields: descriptor.entities.costGroup ? ['hfm_cost_group'] : undefined,
            filterConditions: descriptor.entities
          },
          confidence: 0.9,
          reasoning: reasoningSteps.join(' | ')
        };
      } else if (pattern && !pattern.requiredTables.includes('procurement_to_pay')) {
        // High-confidence pattern match - create STATIC plan with pre-built SQL
        // CRITICAL: Skip patterns that require procurement_to_pay table (use coupaspending/baanspending instead)
        strategy = 'PATTERN_SQL';
        patternId = pattern.patternId;
        
        // Build parameterized SQL from pattern
        const sqlResult = await this.buildParameterizedSQL(pattern, descriptor);
        
        reasoningSteps.push(`Pattern: Matched '${pattern.patternId}' with confidence 0.95`);

        plan = {
          planType: 'static',
          strategy,
          patternId,
          candidateTables: tableClassification.tables.map(t => t.tableName),
          primaryTable: tableClassification.primaryTable,
          joinPath: undefined,
          sql: sqlResult.sql,
          params: sqlResult.params,
          confidence: 0.95,
          reasoning: reasoningSteps.join(' | ')
        };
      } else {
        // Determine strategy from domain - create DYNAMIC plan
        strategy = retrievalService.determineStrategy(
          descriptor.normalizedQuery,
          tableClassification.domain
        );
        
        reasoningSteps.push(`Pattern: No match, using ${strategy} strategy`);

        plan = {
          planType: 'dynamic',
          strategy,
          candidateTables: tableClassification.tables.map(t => t.tableName),
          primaryTable: tableClassification.primaryTable,
          joinPath: undefined,
          sqlTemplate: undefined, // Will be built during execution
          executionHints: {
            aggregationType: strategy === 'SPEND_AGGREGATION' ? 'sum' : undefined,
            groupByFields: descriptor.entities.costGroup ? ['hfm_cost_group'] : undefined,
            filterConditions: descriptor.entities
          },
          confidence: tableClassification.confidence,
          reasoning: reasoningSteps.join(' | ')
        };
      }

      // Validate with Zod discriminated union
      ExecutionPlanSchema.parse(plan);

      stage.status = 'completed';
      stage.endTime = Date.now();
      stage.durationMs = stage.endTime - startTime;
      stage.output = { strategy, patternId, confidence: plan.confidence };

      console.log(`[Stage2] Intent grounded in ${stage.durationMs}ms: ${strategy}`);

      return { plan, stage };
    } catch (error: any) {
      stage.status = 'failed';
      stage.error = error.message;
      stage.endTime = Date.now();
      stage.durationMs = stage.endTime - startTime;
      throw error;
    }
  }

  private async buildParameterizedSQL(
    pattern: QueryPattern,
    descriptor: QueryDescriptor
  ): Promise<{ sql: string; params: any[] }> {
    let sql = pattern.sqlTemplate;
    const params: any[] = [];
    let paramIndex = 1;

    const entities = descriptor.entities;

    // Replace template variables with PostgreSQL placeholders
    for (const param of pattern.requiredParameters) {
      const placeholder = `{{${param}}}`;
      
      if (param === 'year' && entities.year) {
        sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`);
        params.push(entities.year);
        paramIndex++;
      } else if (param === 'limit' && entities.limit) {
        sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`);
        params.push(entities.limit);
        paramIndex++;
      } else if (param === 'commodity' && entities.commodity) {
        sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`);
        params.push(`%${entities.commodity}%`);
        paramIndex++;
      } else if (param === 'cost_group' && entities.costGroup) {
        sql = sql.replace(new RegExp(placeholder, 'g'), `$${paramIndex}`);
        params.push(`%${entities.costGroup}%`);
        paramIndex++;
      }
    }

    // Remove any unhandled placeholders with defaults
    sql = sql.replace(/\{\{year\}\}/g, '2024');
    sql = sql.replace(/\{\{limit\}\}/g, '10');
    
    // Remove conditional WHERE/AND clauses with missing parameters
    // Matches patterns like "WHERE column ILIKE {{placeholder}}" or "AND column ILIKE {{placeholder}}"
    sql = sql.replace(/WHERE\s+\w+\s+ILIKE\s*\{\{[^}]+\}\}\s*/gi, 'WHERE 1=1 ');
    sql = sql.replace(/AND\s+\w+\s+ILIKE\s*\{\{[^}]+\}\}\s*/gi, '');
    sql = sql.replace(/AND\s+\w+\s*=\s*\{\{[^}]+\}\}\s*/gi, '');
    
    // Also handle cases like "AND commodity ILIKE {{commodity}}"
    sql = sql.replace(/AND commodity ILIKE \{\{commodity\}\}/g, '');
    sql = sql.replace(/AND hfm_cost_group ILIKE \{\{cost_group\}\}/g, '');
    sql = sql.replace(/AND supplier ILIKE \{\{supplier\}\}/g, '');
    sql = sql.replace(/AND hfm_entity ILIKE \{\{entity\}\}/g, '');
    
    // Clean up any remaining unhandled placeholders
    sql = sql.replace(/\{\{[^}]+\}\}/g, '');
    
    // Clean up any double spaces, trailing commas, or orphaned WHERE clauses
    sql = sql.replace(/WHERE\s*AND/gi, 'WHERE');
    sql = sql.replace(/WHERE\s*GROUP/gi, 'GROUP');
    sql = sql.replace(/WHERE\s*ORDER/gi, 'ORDER');
    sql = sql.replace(/WHERE\s*LIMIT/gi, 'LIMIT');
    sql = sql.replace(/WHERE\s+$/gi, '');
    sql = sql.replace(/\s+/g, ' ').trim();

    // Apply column name mapping based on target table
    // This fixes mismatches between pattern SQL and actual table column names
    sql = this.applyColumnMapping(sql, pattern.requiredTables);

    return { sql, params };
  }

  private applyColumnMapping(sql: string, requiredTables: string[]): string {
    // Determine the primary table from the SQL or required tables
    const sqlLower = sql.toLowerCase();
    const primaryTable = requiredTables?.[0] || 
      (sqlLower.includes('baanspending') ? 'baanspending' :
       sqlLower.includes('coupaspending') ? 'coupaspending' :
       sqlLower.includes('procurement_to_pay') ? 'procurement_to_pay' :
       sqlLower.includes('commodity_spend_summary') ? 'commodity_spend_summary' : 'baanspending');

    // Column mapping by table
    // NOTE: Each table has different column names for the same concept:
    // - baanspending: year, quarter, reporting_total
    // - coupaspending: fiscal_year_number, fiscal_quarter_number, amount
    // - procurement_to_pay: baan_year, baan_quarter, baan_reporting_total
    // - commodity_spend_summary: fiscal_year, total_spend
    
    if (primaryTable === 'baanspending') {
      // baanspending uses: year (not fiscal_year), quarter, reporting_total
      sql = sql.replace(/\bfiscal_year_number\b/g, 'year');
      sql = sql.replace(/\bfiscal_year\b(?!_)/g, 'year');  // Replace fiscal_year but not fiscal_year_number
      sql = sql.replace(/\bfiscal_quarter_number\b/g, 'quarter');
      sql = sql.replace(/\bfiscal_quarter\b/g, 'quarter');
    } else if (primaryTable === 'procurement_to_pay') {
      // procurement_to_pay uses: baan_year, baan_quarter, baan_reporting_total
      sql = sql.replace(/\bfiscal_year_number\b/g, 'baan_year');
      sql = sql.replace(/\bfiscal_year\b(?!_)/g, 'baan_year');
      sql = sql.replace(/\bfiscal_quarter_number\b/g, 'baan_quarter');
      sql = sql.replace(/\bfiscal_quarter\b/g, 'baan_quarter');
    } else if (primaryTable === 'commodity_spend_summary') {
      // commodity_spend_summary uses: fiscal_year, total_spend
      sql = sql.replace(/\bfiscal_year_number\b/g, 'fiscal_year');
    }
    // coupaspending uses fiscal_year_number, fiscal_quarter_number, amount - no changes needed

    return sql;
  }
}

// ==================== STAGE 3: EXECUTION (with Self-Correction Loop) ====================

class ExecutionStage {
  private readonly MAX_CORRECTION_ATTEMPTS = 2;

  async execute(
    plan: ExecutionPlan,
    descriptor: QueryDescriptor
  ): Promise<{ result: QueryResult; stage: PipelineStage; correctionAttempts?: number }> {
    const startTime = Date.now();
    const stage: PipelineStage = {
      stageName: 'EXECUTION',
      status: 'processing',
      startTime
    };

    let correctionAttempts = 0;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.MAX_CORRECTION_ATTEMPTS; attempt++) {
      try {
        // Execute via RetrievalService
        const result = await retrievalService.execute(plan, descriptor);

        stage.status = 'completed';
        stage.endTime = Date.now();
        stage.durationMs = stage.endTime - startTime;
        stage.output = { 
          rowCount: result.data.length,
          responseType: result.responseType,
          correctionAttempts,
          // CRITICAL FIX: Include SQL from result's sqlEvidence for ALL strategies (not just static/PATTERN_SQL)
          // RetrievalService wraps handler SQL into QueryResult.sqlEvidence
          sql: result.sqlEvidence?.sql || (plan.planType === 'static' && 'sql' in plan ? plan.sql : null)
        };

        const logSuffix = correctionAttempts > 0 ? ` (after ${correctionAttempts} correction(s))` : '';
        console.log(`[Stage3] Executed in ${stage.durationMs}ms: ${result.data.length} rows${logSuffix}`);

        return { result, stage, correctionAttempts };
      } catch (error: any) {
        lastError = error;
        console.log(`[Stage3] Execution attempt ${attempt + 1} failed:`, error.message);

        if (attempt < this.MAX_CORRECTION_ATTEMPTS) {
          // Attempt self-correction
          const correctedPlan = await this.attemptSqlCorrection(plan, error.message, descriptor);
          
          if (correctedPlan) {
            console.log(`[Stage3] Attempting corrected SQL (attempt ${attempt + 2})...`);
            plan = correctedPlan;
            correctionAttempts++;
          } else {
            // Cannot correct, break out of retry loop
            break;
          }
        }
      }
    }

    // All attempts failed
    stage.status = 'failed';
    stage.error = lastError?.message || 'SQL execution failed after all retry attempts';
    stage.endTime = Date.now();
    stage.durationMs = stage.endTime - startTime;
    throw lastError || new Error('SQL execution failed');
  }

  private async attemptSqlCorrection(
    plan: ExecutionPlan,
    errorMessage: string,
    descriptor: QueryDescriptor
  ): Promise<ExecutionPlan | null> {
    try {
      // Only static plans have SQL templates that can be corrected
      if (plan.planType !== 'static' || !('sql' in plan) || !plan.sql) {
        console.log(`[Stage3] Cannot correct ${plan.planType} plan - no static SQL available`);
        return null;
      }

      let correctedSql = plan.sql;

      // Common correction: column not found
      if (errorMessage.includes('column') && errorMessage.includes('does not exist')) {
        // Try to fix common column name issues
        const columnFixes: Record<string, string> = {
          'fiscal_year_number': plan.primaryTable === 'baanspending' ? 'year' : 'fiscal_year',
          'fiscal_quarter_number': plan.primaryTable === 'baanspending' ? 'quarter' : 'fiscal_quarter',
          'amount': plan.primaryTable === 'baanspending' ? 'reporting_total' : 'amount',
          'fiscal_year': plan.primaryTable === 'coupaspending' ? 'fiscal_year_number' : 'fiscal_year'
        };

        for (const [wrongCol, correctCol] of Object.entries(columnFixes)) {
          if (errorMessage.includes(wrongCol)) {
            correctedSql = correctedSql.replace(new RegExp(`\\b${wrongCol}\\b`, 'gi'), correctCol);
            console.log(`[Stage3] Corrected column: ${wrongCol} -> ${correctCol}`);
          }
        }
      }

      // Common correction: GROUP BY issues
      if (errorMessage.includes('GROUP BY') || errorMessage.includes('must appear in the GROUP BY')) {
        // This would need more sophisticated analysis
        console.log(`[Stage3] GROUP BY error detected - cannot auto-correct`);
        return null;
      }

      // If SQL wasn't changed, no correction possible
      if (correctedSql === plan.sql) {
        return null;
      }

      return {
        ...plan,
        sql: correctedSql
      } as ExecutionPlan;
    } catch (error) {
      console.error('[Stage3] SQL correction failed:', error);
      return null;
    }
  }
}

// ==================== MAIN PIPELINE ====================

export class StreamlinedPipeline {
  private contextIngestion = new ContextIngestionStage();
  private intentGrounding = new IntentGroundingStage();
  private execution = new ExecutionStage();

  async execute(input: PipelineInput): Promise<PipelineOutput> {
    const pipelineId = nanoid();
    const pipelineStartTime = Date.now();
    const stages: PipelineStage[] = [];

    console.log(`[Pipeline] Starting ${pipelineId} for query: "${input.query.substring(0, 50)}..."`);

    try {
      // Stage 1: Context Ingestion (includes entity validation)
      const { descriptor, stage: stage1, entityValidation } = await this.contextIngestion.execute(input);
      stages.push(stage1);

      // ENTITY VALIDATION LOGGING: Log validation results for debugging
      // NOTE: Currently disabled as a gate to prevent false-positive blocking of valid queries.
      // Future improvement: Replace regex-based detection with analysis of actual resolution results.
      if (entityValidation && !entityValidation.isValid) {
        console.log(`[Pipeline] Entity validation issues (informational only) for ${pipelineId}:`, entityValidation.unresolvedDimensions);
        // Continue with query execution - logging only, no blocking
      }

      // Stage 2: Intent Grounding
      const { plan, stage: stage2 } = await this.intentGrounding.execute(descriptor);
      stages.push(stage2);

      // Stage 3: Execution
      const { result, stage: stage3 } = await this.execution.execute(plan, descriptor);
      stages.push(stage3);

      const totalDuration = Date.now() - pipelineStartTime;
      console.log(`[Pipeline] Completed ${pipelineId} in ${totalDuration}ms`);

      return {
        result,
        execution: {
          pipelineId,
          stages,
          totalDurationMs: totalDuration,
          success: true,
          finalResult: result
        }
      };
    } catch (error: any) {
      const totalDuration = Date.now() - pipelineStartTime;
      console.error(`[Pipeline] Failed ${pipelineId} after ${totalDuration}ms:`, error.message);

      return {
        result: {
          data: [],
          metadata: {
            rowCount: 0,
            executionTimeMs: totalDuration,
            strategy: 'PATTERN_SQL',
            tablesTouched: []
          },
          formattedResponse: `Error processing query: ${error.message}`,
          responseType: 'generic',
          confidence: 0,
          reasoning: `Pipeline failed: ${error.message}`
        },
        execution: {
          pipelineId,
          stages,
          totalDurationMs: totalDuration,
          success: false
        }
      };
    }
  }
}

// Export singleton instance
export const streamlinedPipeline = new StreamlinedPipeline();
