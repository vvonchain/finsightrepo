/**
 * Entity Resolution Service
 * 
 * 3-tier lookup strategy for resolving user query terms to canonical database values:
 * 1. Exact match (case-insensitive)
 * 2. Fuzzy match (pg_trgm trigram similarity)
 * 3. Semantic match (pgvector embedding similarity)
 * 
 * Uses dimension_values table with LRU caching for performance.
 */

import Database from '@/lib/database';

export type DimensionType = 
  | 'supplier' 
  | 'commodity' 
  | 'cost_center' 
  | 'hfm_entity' 
  | 'hfm_cost_group' 
  | 'fim_account' 
  | 'account';

export interface ResolvedEntity {
  inputValue: string;
  dimension: DimensionType;
  canonicalValue: string;
  normalizedValue: string;
  matchType: 'exact' | 'fuzzy' | 'semantic' | 'none';
  confidence: number;
  similarity?: number;
  totalSpend?: number;
  transactionCount?: number;
  alternatives?: Array<{
    value: string;
    similarity: number;
  }>;
}

export interface ResolutionConfig {
  fuzzyThreshold?: number;
  semanticThreshold?: number;
  maxAlternatives?: number;
  enableSemanticSearch?: boolean;
}

interface CacheEntry {
  result: ResolvedEntity;
  timestamp: number;
}

const DEFAULT_CONFIG: Required<ResolutionConfig> = {
  fuzzyThreshold: 0.3,
  semanticThreshold: 0.7,
  maxAlternatives: 3,
  enableSemanticSearch: true
};

const DIMENSION_FUZZY_THRESHOLDS: Record<DimensionType, number> = {
  supplier: 0.35,
  commodity: 0.4,
  cost_center: 0.5,
  hfm_entity: 0.6,
  hfm_cost_group: 0.5,
  fim_account: 0.5,
  account: 0.5
};

export class EntityResolutionService {
  private cache: Map<string, CacheEntry> = new Map();
  private readonly CACHE_SIZE = 1000;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  private getCacheKey(term: string, dimension: DimensionType): string {
    return `${dimension}:${term.toLowerCase().trim()}`;
  }

  private getFromCache(key: string): ResolvedEntity | null {
    const entry = this.cache.get(key);
    if (entry && Date.now() - entry.timestamp < this.CACHE_TTL_MS) {
      return entry.result;
    }
    if (entry) {
      this.cache.delete(key);
    }
    return null;
  }

  private setCache(key: string, result: ResolvedEntity): void {
    if (this.cache.size >= this.CACHE_SIZE) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, { result, timestamp: Date.now() });
  }

  async resolve(
    term: string,
    dimension: DimensionType,
    config: ResolutionConfig = {}
  ): Promise<ResolvedEntity> {
    const mergedConfig = { ...DEFAULT_CONFIG, ...config };
    const cacheKey = this.getCacheKey(term, dimension);
    
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      console.log(`[EntityResolution] Cache hit: ${dimension}:${term}`);
      return cached;
    }

    const startTime = Date.now();
    
    const exactMatch = await this.exactMatch(term, dimension);
    if (exactMatch) {
      console.log(`[EntityResolution] Exact match: ${term} -> ${exactMatch.canonicalValue} (${Date.now() - startTime}ms)`);
      this.setCache(cacheKey, exactMatch);
      return exactMatch;
    }

    const fuzzyThreshold = DIMENSION_FUZZY_THRESHOLDS[dimension] ?? mergedConfig.fuzzyThreshold;
    const fuzzyMatch = await this.fuzzyMatch(term, dimension, fuzzyThreshold, mergedConfig.maxAlternatives);
    if (fuzzyMatch && fuzzyMatch.matchType !== 'none') {
      console.log(`[EntityResolution] Fuzzy match: ${term} -> ${fuzzyMatch.canonicalValue} (sim: ${fuzzyMatch.similarity?.toFixed(2)}, ${Date.now() - startTime}ms)`);
      this.setCache(cacheKey, fuzzyMatch);
      return fuzzyMatch;
    }

    if (mergedConfig.enableSemanticSearch) {
      const semanticMatch = await this.semanticMatch(term, dimension, mergedConfig.semanticThreshold, mergedConfig.maxAlternatives);
      if (semanticMatch && semanticMatch.matchType !== 'none') {
        console.log(`[EntityResolution] Semantic match: ${term} -> ${semanticMatch.canonicalValue} (sim: ${semanticMatch.similarity?.toFixed(2)}, ${Date.now() - startTime}ms)`);
        this.setCache(cacheKey, semanticMatch);
        return semanticMatch;
      }
    }

    const noMatch: ResolvedEntity = {
      inputValue: term,
      dimension,
      canonicalValue: term,
      normalizedValue: term.toLowerCase().trim(),
      matchType: 'none',
      confidence: 0,
      alternatives: fuzzyMatch?.alternatives || []
    };
    
    console.log(`[EntityResolution] No match: ${term} in ${dimension} (${Date.now() - startTime}ms)`);
    this.setCache(cacheKey, noMatch);
    return noMatch;
  }

  async resolveMultiple(
    terms: string[],
    dimension: DimensionType,
    config: ResolutionConfig = {}
  ): Promise<ResolvedEntity[]> {
    return Promise.all(terms.map(term => this.resolve(term, dimension, config)));
  }

  async resolveFromQuery(
    query: string,
    config: ResolutionConfig = {}
  ): Promise<Map<DimensionType, ResolvedEntity[]>> {
    const results = new Map<DimensionType, ResolvedEntity[]>();
    const normalizedQuery = query.toLowerCase();
    
    // STOPWORDS: Common query words that should NOT be matched to dimension values
    // These words appear in queries but don't represent specific entities
    const STOPWORDS = new Set([
      'spend', 'spending', 'cost', 'costs', 'total', 'amount', 'amounts',
      'top', 'highest', 'lowest', 'best', 'worst', 'most', 'least',
      'show', 'get', 'list', 'display', 'find', 'what', 'which', 'how',
      'all', 'the', 'and', 'for', 'from', 'with', 'year', 'quarter', 'month',
      'by', 'analysis', 'breakdown', 'summary', 'report', 'data', 'info',
      'supplies', 'office', 'other', // Common generic terms
      'overhead', 'entity', 'entities', 'account', 'accounts', // Dimension keywords that are too generic
      'compare', 'comparison', 'versus', 'between', // Comparison keywords
      'diversity', 'consolidation', 'opportunities', 'opportunity', // Analysis keywords
      'centers', 'groups', 'suppliers', 'commodities', // Plural forms of dimension names
      'group', 'center', 'supplier', 'commodity', // Singular forms (often part of query syntax)
      'breakdown', 'trends', 'pattern', 'patterns', 'analysis', 'analyze',
      'under', 'over', 'across', // Relational keywords
      'employee', 'quality', 'service' // Common words in dimension values that cause false matches
    ]);
    
    const dimensionKeywords: Record<DimensionType, string[]> = {
      supplier: ['supplier', 'vendor', 'from'],
      commodity: ['commodity', 'category', 'type', 'for'],
      cost_center: ['cost center', 'department', 'center'],
      hfm_entity: ['entity', 'site', 'location', 'asheville', 'tiger'],
      hfm_cost_group: ['r&d', 'manufacturing', 'marketing', 'selling', 'g&a', 'service', 'overhead'],
      fim_account: ['fim', 'professional', 'supplies', 'travel', 'utilities'],
      account: ['account', 'office', 'maintenance', 'equipment']
    };
    
    // SPAN-BASED CROSS-CONTAMINATION FILTER V3:
    // Track which query spans (character positions) have been matched to prevent reuse
    // Example: "LEAsheville" uses chars 28-38, "IT - Asheville" trying to use chars 31-40 → blocked (overlap)
    // Example: "LEAsheville cost center IT - Asheville" → no overlap → both allowed
    
    // Track matched spans as [start, end] tuples
    const matchedSpans: Array<[number, number]> = [];
    
    // Helper: Check if two spans overlap
    const spansOverlap = (span1: [number, number], span2: [number, number]): boolean => {
      const [start1, end1] = span1;
      const [start2, end2] = span2;
      // Spans overlap if one starts before the other ends
      return (start1 < end2 && end1 > start2);
    };
    
    // Process dimensions in priority order (more specific first)
    const dimensionPriorityOrder: DimensionType[] = [
      'hfm_entity',        // Highest priority - most specific organizational units
      'hfm_cost_group',    // Cost group classifications
      'fim_account',       // Account codes  - relatively specific
      'account',           // Account names - less specific than codes
      'commodity',         // Product/service categories
      'supplier',          // Vendor names
      'cost_center'        // Lowest priority - often shares words with entities (e.g., "asheville")
    ];

    // AGGREGATE QUERY DETECTION: Prevent matching dimension values when query is asking for aggregates
    // Example: "top suppliers" should NOT match "Supplies - Office" because it's asking for TOP suppliers
    const aggregatePatterns = [
      /top\s+(suppliers?|vendors?|commodit|accounts?|cost\s*centers?)/i,
      /breakdown\s+by\s+(supplier|commodity|account|cost\s*center|cost\s*group)/i,
      /all\s+(suppliers?|commodit|accounts?|cost\s*centers?|cost\s*groups?)/i,
      /(compare|comparison)\s+(supplier|commodity|account)/i,
      /(diversity|consolidation|opportunities)\s+(by|for|across)/i
    ];
    
    const isAggregateQuery = aggregatePatterns.some(pattern => pattern.test(normalizedQuery));
    
    // If it's an aggregate query, skip dimension resolution for the aggregate dimension
    const skipDimensions = new Set<DimensionType>();
    if (isAggregateQuery) {
      if (/top\s+suppliers?|all\s+suppliers?|supplier\s+(diversity|consolidation)/i.test(normalizedQuery)) {
        skipDimensions.add('supplier');
        // Also skip 'account' for supplier queries because "Supplies - Office" matches "supplier"
        skipDimensions.add('account');
        skipDimensions.add('fim_account');
      }
      if (/top\s+commodit|all\s+commodit|commodity\s+(spending|breakdown|comparison)|compare\s+commodity/i.test(normalizedQuery)) {
        skipDimensions.add('commodity');
      }
      if (/top\s+cost\s*centers?|all\s+cost\s*centers?/i.test(normalizedQuery)) {
        skipDimensions.add('cost_center');
      }
      if (/all\s+accounts?|breakdown\s+by\s+account/i.test(normalizedQuery)) {
        skipDimensions.add('account');
        skipDimensions.add('fim_account');
      }
      if (/breakdown\s+by\s+(hfm\s*)?cost\s*group/i.test(normalizedQuery)) {
        skipDimensions.add('hfm_cost_group');
      }
    }
    
    const client = await Database.getClient();
    try {
      for (const dimType of dimensionPriorityOrder) {
        // Skip dimension if query is asking for aggregates of that dimension
        if (skipDimensions.has(dimType)) {
          console.log(`[EntityResolution] Skipping ${dimType} - aggregate query detected`);
          continue;
        }
        
        const keywords = dimensionKeywords[dimType];
        
        const dimensionResult = await client.query(`
          SELECT value, normalized_value, total_spend, transaction_count
          FROM dimension_values
          WHERE dimension = $1
          ORDER BY total_spend DESC NULLS LAST
          LIMIT 50
        `, [dimType]);
        
        const matches: ResolvedEntity[] = [];
        
        for (const row of dimensionResult.rows) {
          const valueLower = row.normalized_value.toLowerCase();
          const valueWords = valueLower.split(/[\s\-_]+/);
          
          let matched = false;
          let matchedSpan: [number, number] | null = null;
          
          for (const word of valueWords) {
            // Skip matching if the word is a stopword or too short (minimum 6 characters)
            if (word.length < 6 || STOPWORDS.has(word)) {
              continue;
            }
            
            // V3: Find ALL occurrences of the word in the query (not just first!)
            // Example: "LEAsheville cost center IT - Asheville" has "asheville" at positions 28 AND ~50
            const allOccurrences: number[] = [];
            let searchStart = 0;
            while (true) {
              const wordIndex = normalizedQuery.indexOf(word, searchStart);
              if (wordIndex === -1) break;
              allOccurrences.push(wordIndex);
              searchStart = wordIndex + 1;
            }
            
            if (allOccurrences.length === 0) {
              continue; // Word not found in query
            }
            
            // Try each occurrence - find one that doesn't overlap
            for (const wordIndex of allOccurrences) {
              const currentSpan: [number, number] = [wordIndex, wordIndex + word.length];
              
              // Check if this span overlaps with any previously matched span
              let spanOverlaps = false;
              for (const prevSpan of matchedSpans) {
                if (spansOverlap(currentSpan, prevSpan)) {
                  spanOverlaps = true;
                  break;
                }
              }
              
              if (!spanOverlaps) {
                // Found a non-overlapping occurrence - this is a valid match!
                matched = true;
                matchedSpan = currentSpan;
                break;
              }
            }
            
            if (matched) {
              break; // Found valid match for this word, stop checking other words
            }
          }
          
          // Stricter prefix matching - require at least 6 chars minimum and no stopword overlap
          if (!matched && valueLower.length >= 8) {
            const prefix = valueLower.substring(0, 6);
            
            if (!STOPWORDS.has(prefix)) {
              // V3: Find ALL occurrences of the prefix (not just first!)
              const allPrefixOccurrences: number[] = [];
              let searchStart = 0;
              while (true) {
                const prefixIndex = normalizedQuery.indexOf(prefix, searchStart);
                if (prefixIndex === -1) break;
                allPrefixOccurrences.push(prefixIndex);
                searchStart = prefixIndex + 1;
              }
              
              // Try each occurrence - find one that doesn't overlap
              for (const prefixIndex of allPrefixOccurrences) {
                const currentSpan: [number, number] = [prefixIndex, prefixIndex + prefix.length];
                
                // Check if this span overlaps with any previously matched span
                let spanOverlaps = false;
                for (const prevSpan of matchedSpans) {
                  if (spansOverlap(currentSpan, prevSpan)) {
                    spanOverlaps = true;
                    break;
                  }
                }
                
                if (!spanOverlaps) {
                  matched = true;
                  matchedSpan = currentSpan;
                  break;
                }
              }
            }
          }
          
          if (matched) {
            // Track the matched span to prevent cross-dimension contamination
            if (matchedSpan) {
              matchedSpans.push(matchedSpan);
            }
            
            matches.push({
              inputValue: row.value,
              dimension: dimType,
              canonicalValue: row.value,
              normalizedValue: row.normalized_value,
              matchType: 'fuzzy',
              confidence: 85,
              totalSpend: parseFloat(row.total_spend),
              transactionCount: parseInt(row.transaction_count)
            });
          }
        }
        
        if (matches.length > 0) {
          results.set(dimType, matches);
        }
      }
    } finally {
      client.release();
    }
    
    return results;
  }

  private async exactMatch(
    term: string,
    dimension: DimensionType
  ): Promise<ResolvedEntity | null> {
    const normalized = term.toLowerCase().trim();
    
    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT value, normalized_value, total_spend, transaction_count
        FROM dimension_values
        WHERE dimension = $1 
        AND (normalized_value = $2 OR LOWER(value) = $2)
        LIMIT 1
      `, [dimension, normalized]);
      
      if (result.rows.length > 0) {
        const row = result.rows[0];
        return {
          inputValue: term,
          dimension,
          canonicalValue: row.value,
          normalizedValue: row.normalized_value,
          matchType: 'exact',
          confidence: 100,
          similarity: 1.0,
          totalSpend: parseFloat(row.total_spend),
          transactionCount: parseInt(row.transaction_count)
        };
      }
      
      return null;
    } finally {
      client.release();
    }
  }

  private async fuzzyMatch(
    term: string,
    dimension: DimensionType,
    threshold: number,
    maxAlternatives: number
  ): Promise<ResolvedEntity | null> {
    const normalized = term.toLowerCase().trim();
    
    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT 
          value, 
          normalized_value, 
          total_spend, 
          transaction_count,
          similarity(normalized_value, $2) as sim,
          word_similarity($2, normalized_value) as word_sim
        FROM dimension_values
        WHERE dimension = $1
        AND (
          similarity(normalized_value, $2) > $3
          OR word_similarity($2, normalized_value) > $3
          OR normalized_value ILIKE '%' || $2 || '%'
        )
        ORDER BY 
          GREATEST(similarity(normalized_value, $2), word_similarity($2, normalized_value)) DESC,
          total_spend DESC NULLS LAST
        LIMIT $4
      `, [dimension, normalized, threshold, maxAlternatives + 1]);
      
      if (result.rows.length === 0) {
        return null;
      }
      
      const bestMatch = result.rows[0];
      const alternatives = result.rows.slice(1).map(row => ({
        value: row.value,
        similarity: Math.max(parseFloat(row.sim), parseFloat(row.word_sim))
      }));
      
      const similarity = Math.max(parseFloat(bestMatch.sim), parseFloat(bestMatch.word_sim));
      const confidence = Math.round(similarity * 100);
      
      return {
        inputValue: term,
        dimension,
        canonicalValue: bestMatch.value,
        normalizedValue: bestMatch.normalized_value,
        matchType: 'fuzzy',
        confidence,
        similarity,
        totalSpend: parseFloat(bestMatch.total_spend),
        transactionCount: parseInt(bestMatch.transaction_count),
        alternatives
      };
    } finally {
      client.release();
    }
  }

  private async semanticMatch(
    term: string,
    dimension: DimensionType,
    threshold: number,
    maxAlternatives: number
  ): Promise<ResolvedEntity | null> {
    const client = await Database.getClient();
    try {
      const embeddingResult = await client.query(`
        SELECT COUNT(*) as count FROM dimension_values 
        WHERE dimension = $1 AND embedding IS NOT NULL
      `, [dimension]);
      
      if (parseInt(embeddingResult.rows[0].count) === 0) {
        return null;
      }

      const termEmbedding = await this.generateEmbedding(term);
      if (!termEmbedding) {
        return null;
      }

      const result = await client.query(`
        SELECT 
          value, 
          normalized_value, 
          total_spend, 
          transaction_count,
          1 - (embedding <=> $2::vector) as similarity
        FROM dimension_values
        WHERE dimension = $1 
        AND embedding IS NOT NULL
        AND 1 - (embedding <=> $2::vector) > $3
        ORDER BY embedding <=> $2::vector
        LIMIT $4
      `, [dimension, `[${termEmbedding.join(',')}]`, threshold, maxAlternatives + 1]);
      
      if (result.rows.length === 0) {
        return null;
      }
      
      const bestMatch = result.rows[0];
      const alternatives = result.rows.slice(1).map(row => ({
        value: row.value,
        similarity: parseFloat(row.similarity)
      }));
      
      const similarity = parseFloat(bestMatch.similarity);
      const confidence = Math.round(similarity * 100);
      
      return {
        inputValue: term,
        dimension,
        canonicalValue: bestMatch.value,
        normalizedValue: bestMatch.normalized_value,
        matchType: 'semantic',
        confidence,
        similarity,
        totalSpend: parseFloat(bestMatch.total_spend),
        transactionCount: parseInt(bestMatch.transaction_count),
        alternatives
      };
    } finally {
      client.release();
    }
  }

  private async generateEmbedding(text: string): Promise<number[] | null> {
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const apiKey = process.env.GEMINI_API_KEY || process.env.AI_INTEGRATIONS_GEMINI_API_KEY;
      
      if (!apiKey) {
        console.warn('[EntityResolution] No Gemini API key available for embeddings');
        return null;
      }
      
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      
      const result = await model.embedContent(text);
      return result.embedding.values;
    } catch (error) {
      console.error('[EntityResolution] Embedding generation failed:', error);
      return null;
    }
  }

  async getDimensionValues(
    dimension: DimensionType,
    limit: number = 100
  ): Promise<Array<{ value: string; totalSpend: number; transactionCount: number }>> {
    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT value, total_spend, transaction_count
        FROM dimension_values
        WHERE dimension = $1
        ORDER BY total_spend DESC NULLS LAST
        LIMIT $2
      `, [dimension, limit]);
      
      return result.rows.map(row => ({
        value: row.value,
        totalSpend: parseFloat(row.total_spend) || 0,
        transactionCount: parseInt(row.transaction_count) || 0
      }));
    } finally {
      client.release();
    }
  }

  async searchDimension(
    dimension: DimensionType,
    searchTerm: string,
    limit: number = 10
  ): Promise<ResolvedEntity[]> {
    const normalized = searchTerm.toLowerCase().trim();
    
    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT 
          value, 
          normalized_value, 
          total_spend, 
          transaction_count,
          similarity(normalized_value, $2) as sim
        FROM dimension_values
        WHERE dimension = $1
        AND (
          normalized_value ILIKE '%' || $2 || '%'
          OR similarity(normalized_value, $2) > 0.2
        )
        ORDER BY 
          similarity(normalized_value, $2) DESC,
          total_spend DESC NULLS LAST
        LIMIT $3
      `, [dimension, normalized, limit]);
      
      return result.rows.map(row => ({
        inputValue: searchTerm,
        dimension,
        canonicalValue: row.value,
        normalizedValue: row.normalized_value,
        matchType: 'fuzzy' as const,
        confidence: Math.round(parseFloat(row.sim) * 100),
        similarity: parseFloat(row.sim),
        totalSpend: parseFloat(row.total_spend),
        transactionCount: parseInt(row.transaction_count)
      }));
    } finally {
      client.release();
    }
  }

  clearCache(): void {
    this.cache.clear();
  }

  getCacheStats(): { size: number; maxSize: number; ttlMs: number } {
    return {
      size: this.cache.size,
      maxSize: this.CACHE_SIZE,
      ttlMs: this.CACHE_TTL_MS
    };
  }
}

export const entityResolutionService = new EntityResolutionService();
