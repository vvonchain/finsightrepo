/**
 * Query Intent Ruleset
 * 
 * Explicit business rules for query routing that override LLM-based routing.
 * These rules enforce correct table selection and filter application.
 * 
 * PURPOSE: Prevent routing errors for known query patterns by applying
 * deterministic rules BEFORE LLM routing kicks in.
 * 
 * RULE PRIORITY:
 * 1. Explicit rules in this file (highest priority)
 * 2. FactTableRouter dimension-based routing
 * 3. MetadataTableClassifier domain detection
 * 4. LLM-based routing (fallback)
 */

import { normalizeCommodity } from '@/lib/config/commodity-normalization';

export interface QueryIntentRule {
  id: string;
  description: string;
  patterns: RegExp[];
  table: 'baanspending' | 'coupaspending' | 'baan_coupa_matched' | 'coupa_directspend';
  filters: {
    field: string;
    extractFrom?: 'pattern' | 'resolved';
    patternGroup?: number;
    defaultValue?: string;
  }[];
  dimensions: string[];
  priority: number;
}

export interface AppliedRule {
  rule: QueryIntentRule;
  table: string;
  extractedFilters: Record<string, string>;
  confidence: number;
}

/**
 * Explicit routing rules for known query patterns
 * Rules are evaluated in priority order (highest first)
 */
export const QUERY_INTENT_RULES: QueryIntentRule[] = [
  // === DIRECT SPEND ORDER RULES ===
  // CRITICAL: Order/PO queries must use coupa_directspend table (separate from spending tables)
  {
    id: 'direct_spend_orders',
    description: 'Direct spend purchase order queries',
    patterns: [
      /(?:show|list|what|find).*(?:purchase\s+)?orders?/i,
      /(?:PO|P\.O\.|purchase\s+order).*(?:list|show|data|details)/i,
      /direct\s+spend.*orders?/i,
      /order\s+(?:lines?|items?|details)/i,
      /(?:who|what).*ordered/i,
      /orders?\s+(?:from|by|for)/i,
      /(?:recent|latest|pending|issued).*orders?/i
    ],
    table: 'coupa_directspend',
    filters: [],
    dimensions: ['po_number', 'supplier', 'item', 'requested_by'],
    priority: 105
  },
  {
    id: 'direct_spend_by_supplier',
    description: 'Direct spend orders by supplier',
    patterns: [
      /orders?\s+(?:from|for)\s+(?:supplier\s+)?[A-Z]/i,
      /(?:supplier|vendor).*orders?/i,
      /what.*order(?:ed|s)?\s+from/i
    ],
    table: 'coupa_directspend',
    filters: [
      { field: 'supplier', extractFrom: 'resolved' }
    ],
    dimensions: ['supplier', 'po_number', 'item'],
    priority: 104
  },
  {
    id: 'direct_spend_by_requester',
    description: 'Direct spend orders by requester',
    patterns: [
      /orders?\s+(?:by|from)\s+(?:person|employee|staff|user)/i,
      /(?:who|what)\s+(?:has\s+)?(?:ordered|requested)/i,
      /orders?\s+requested\s+by/i
    ],
    table: 'coupa_directspend',
    filters: [
      { field: 'requested_by', extractFrom: 'resolved' }
    ],
    dimensions: ['requested_by', 'po_number', 'item'],
    priority: 103
  },
  {
    id: 'po_lookup',
    description: 'Specific PO number lookup',
    patterns: [
      /(?:PO|P\.O\.|order)\s*(?:#|number|num)?\s*(?:CP-?)?\d+/i,
      /CP-\d+/i,
      /(?:look\s*up|find|show|details\s+for)\s+(?:PO|order)/i
    ],
    table: 'coupa_directspend',
    filters: [
      { field: 'po_number', extractFrom: 'pattern' }
    ],
    dimensions: ['po_number', 'item', 'supplier', 'line_total'],
    priority: 106
  },

  // === PROFESSIONAL SERVICES RULES ===
  // CRITICAL: "Professional Services" is a COMMODITY in baanspending, NOT a FIM Account
  {
    id: 'professional_services_by_supplier',
    description: 'Professional Services commodity breakdown by supplier',
    patterns: [
      /professional\s+services?\s+(?:by\s+)?supplier/i,
      /break\s*down\s+professional\s+services?\s+(?:by\s+)?supplier/i,
      /supplier.*professional\s+services/i,
      /who\s+(?:are|do)\s+(?:we|our)\s+(?:use|buy)\s+professional\s+services\s+from/i
    ],
    table: 'baanspending',
    filters: [
      { field: 'commodity', defaultValue: 'Professional Services' }
    ],
    dimensions: ['supplier', 'commodity'],
    priority: 100
  },
  {
    id: 'professional_services_spending',
    description: 'Professional Services commodity spending queries',
    patterns: [
      /(?:show|what|how\s+much).*professional\s+services.*(?:spend|spending|cost)/i,
      /professional\s+services.*(?:spend|spending|cost)/i,
      /(?:spend|spending).*professional\s+services/i,
      /compare.*professional\s+services.*(?:20\d{2})/i
    ],
    table: 'baanspending',
    filters: [
      { field: 'commodity', defaultValue: 'Professional Services' }
    ],
    dimensions: ['commodity'],
    priority: 95
  },
  {
    id: 'professional_services_account_disambiguation',
    description: 'Disambiguate Professional Services account queries - route to commodity',
    patterns: [
      /(?:show|spending\s+for).*professional\s+(?:services|fees)\s+account/i,
      /professional\s+(?:services|fees)\s+account\s+(?:spend|spending)/i
    ],
    table: 'baanspending',
    filters: [
      { field: 'commodity', defaultValue: 'Professional Services' }
    ],
    dimensions: ['commodity', 'supplier'],
    priority: 90
  },

  // === SUPPLIER COMPARISON RULES ===
  // CRITICAL: Supplier comparison queries must use baanspending (has supplier column)
  // NOTE: These rules ONLY match when entities.supplier is already resolved by entity resolution
  // The patterns are intentionally specific to avoid misrouting generic spend questions
  {
    id: 'supplier_yoy_comparison',
    description: 'Supplier year-over-year spending comparison (requires resolved supplier)',
    patterns: [
      // Very specific patterns - only match when comparing a named supplier across years
      /compare\s+(?:the\s+)?(?:supplier\s+)?[A-Z][A-Za-z0-9\s,\.]+?\s+(?:spending\s+)?(?:FY|fy)?20\d{2}/i,
      /[A-Z][A-Za-z0-9\s,\.]+?\s+(?:spending\s+)?(?:FY|fy)?20\d{2}\s+(?:vs|versus|compared?\s+to)/i
    ],
    table: 'baanspending',
    filters: [
      { field: 'supplier', extractFrom: 'resolved' }
    ],
    dimensions: ['supplier'],
    priority: 93
  },

  // === COST GROUP BY ENTITY RULES ===
  // CRITICAL: Cost group breakdown by entity MUST use coupaspending
  // This prevents false "no data" responses for queries like "R&D by entity"
  {
    id: 'cost_group_by_entity',
    description: 'Cost group spending by HFM entity (Manufacturing Overhead, R&D, etc by entity)',
    patterns: [
      /(?:cost\s+group|overhead|r&?d|g&?a|marketing|selling)\s+(?:spend|spending)?\s*(?:by|for\s+each|across)\s+(?:hfm\s+)?entit/i,
      /(?:hfm\s+)?entit.*?(?:cost\s+group|overhead|r&?d)/i,
      /show\s+(?:the\s+)?(?:cost\s+group|r&?d|manufacturing\s+overhead).*(?:by|for)\s+(?:each\s+)?(?:hfm\s+)?entit/i,
      /(?:break\s*down|compare)\s+(?:cost\s+group|r&?d|overhead).*(?:by\s+)?entit/i
    ],
    table: 'coupaspending',
    filters: [
      { field: 'hfm_cost_group', extractFrom: 'resolved' }
    ],
    dimensions: ['hfm_entity', 'hfm_cost_group', 'fiscal_year_number'],
    priority: 88
  },

  // === R&D BY SUPPLIER RULES ===
  // R&D cost group + supplier analysis = baan_coupa_matched
  {
    id: 'rd_by_supplier',
    description: 'R&D spending by supplier (cross-dimensional)',
    patterns: [
      /r&?d\s+(?:spend|spending)?\s*(?:by\s+)?supplier/i,
      /analyze\s+r&?d\s+(?:spend|spending)?\s*(?:by\s+)?supplier/i,
      /supplier.*r&?d/i,
      /r&?d.*supplier.*(?:analysis|breakdown)/i
    ],
    table: 'baan_coupa_matched',
    filters: [
      { field: 'coupa_hfm_cost_group', defaultValue: 'R&D' }
    ],
    dimensions: ['baan_supplier', 'coupa_hfm_cost_group'],
    priority: 85
  },

  // === COST CENTER + SUPPLIER RULES ===
  // Cost center + supplier = baan_coupa_matched
  {
    id: 'cost_center_supplier_count',
    description: 'Cost centers with supplier counts (cross-dimensional)',
    patterns: [
      /cost\s+center.*(?:most|highest).*supplier/i,
      /which\s+cost\s+center.*(?:most|highest).*supplier/i,
      /supplier.*(?:by|across)\s+cost\s+center/i,
      /cost\s+center.*supplier.*(?:count|number)/i
    ],
    table: 'baan_coupa_matched',
    filters: [],
    dimensions: ['coupa_cost_center', 'baan_supplier'],
    priority: 80
  },

  // === HFM ENTITY RULES ===
  // Entity queries should ALWAYS use coupaspending (authoritative source for entity-level data)
  // CRITICAL FIX: Entity-specific queries must never return total Coupa data
  {
    id: 'entity_total_spend_explicit',
    description: 'Total spend for explicitly named HFM entity (LEAsheville, LEGroupOffice, etc)',
    patterns: [
      // Match explicit entity names in queries - these MUST route to coupaspending with entity filter
      /(?:total|what|how\s+much).*(?:spend|spending).*(?:for|at|in|by)\s+le[a-z]+/i,
      /le[a-z]+(?:other|svc|dist)?.*(?:spend|spending|total)/i,
      /(?:show|what|how).*(?:spend|spending).*le[a-z]+/i,
      /(?:our|the)\s+le[a-z]+.*(?:spend|spending)/i
    ],
    table: 'coupaspending',
    filters: [
      { field: 'hfm_entity', extractFrom: 'resolved' }
    ],
    dimensions: ['hfm_entity'],
    priority: 75
  },
  {
    id: 'entity_total_spend',
    description: 'Total spend for specific HFM entity (generic patterns)',
    patterns: [
      /(?:total|what\s+is).*spend.*(?:for|at|in)\s+([A-Za-z]+)/i,
      /([A-Za-z]+)\s+(?:total\s+)?spend/i,
      /(?:show|what).*(?:our|the)\s+(?:total\s+)?spend.*([A-Za-z]+)/i
    ],
    table: 'coupaspending',
    filters: [
      { field: 'hfm_entity', extractFrom: 'resolved' }
    ],
    dimensions: ['hfm_entity'],
    priority: 70
  },
  {
    id: 'entity_comparison',
    description: 'Compare spending between HFM entities',
    patterns: [
      /compare\s+(?:spend|spending)\s+(?:between|for|of)\s+([A-Za-z]+)\s+(?:and|with|vs|to)\s+(?:other\s+)?entit/i,
      /compare\s+([A-Za-z]+)\s+(?:spend|spending)?\s*(?:to|with|vs|and)\s+(?:other\s+)?entit/i,
      /(?:spend|spending)\s+(?:by|across|between)\s+(?:hfm\s+)?entit/i,
      /(?:entity|entities)\s+(?:spend|spending)\s+(?:comparison|breakdown)/i,
      /(?:how\s+does|what\s+is)\s+([A-Za-z]+)\s+(?:compare|stack\s+up)/i,
      /([A-Za-z]+)\s+(?:vs|versus|compared\s+to)\s+(?:other\s+)?entit/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['hfm_entity'],
    priority: 75
  },
  {
    id: 'entity_by_year',
    description: 'Entity spending by fiscal year',
    patterns: [
      /(?:hfm\s+)?(?:entity|entities)\s+(?:spend|spending)?\s*(?:by\s+)?(?:year|fiscal)/i,
      /(?:year|fiscal).*(?:by\s+)?(?:hfm\s+)?(?:entity|entities)/i,
      /(?:spend|spending)\s+(?:for\s+)?(?:entity|entities).*(?:20\d{2})/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['hfm_entity', 'fiscal_year_number'],
    priority: 60
  },

  // === ENTITY + SUPPLIER RULES (CROSS-DIMENSIONAL) ===
  // Entity-specific supplier queries = baan_coupa_matched (requires both dimensions)
  {
    id: 'entity_top_suppliers',
    description: 'Top suppliers for specific entity (LEAsheville top 10 suppliers)',
    patterns: [
      /le[a-z]+(?:other|svc|dist)?\s+(?:top\s+)?\d*\s*suppliers?/i,
      /top\s+\d*\s*suppliers?\s+(?:for|at|in)\s+le[a-z]+/i,
      /(?:who|which)\s+(?:are\s+)?(?:the\s+)?suppliers?\s+(?:for|at)\s+le[a-z]+/i,
      /le[a-z]+\s+supplier\s+(?:breakdown|list|ranking)/i
    ],
    table: 'baan_coupa_matched',
    filters: [
      { field: 'coupa_hfm_entity', extractFrom: 'resolved' }
    ],
    dimensions: ['baan_supplier', 'coupa_hfm_entity'],
    priority: 92
  },

  // === MULTI-COST-GROUP COMPARISON RULES ===
  // Comparing two or more cost groups = coupaspending with IN clause
  {
    id: 'multi_cost_group_compare',
    description: 'Compare Manufacturing vs Service Overhead or multiple cost groups',
    patterns: [
      /manufacturing.*(?:vs|versus|and|compared?\s+to).*service/i,
      /service.*(?:vs|versus|and|compared?\s+to).*manufacturing/i,
      /cost\s+group.*comparison/i,
      /compare.*cost\s+groups?/i,
      /(?:manufacturing|service)\s+overhead.*(?:vs|and|compared?\s+to).*(?:manufacturing|service)/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['hfm_cost_group', 'fiscal_year_number'],
    priority: 91
  },

  // === YOY COMPARISON RULES ===
  // Year-over-year total spend comparisons
  {
    id: 'yoy_total_spend',
    description: 'FY2023 vs FY2024 total spend comparison',
    patterns: [
      /(?:fy)?20\d{2}\s+(?:vs|versus|and|compared?\s+to)\s+(?:fy)?20\d{2}\s+(?:total\s+)?spend/i,
      /(?:total\s+)?spend.*(?:fy)?20\d{2}\s+(?:vs|versus|and)\s+(?:fy)?20\d{2}/i,
      /compare.*(?:fy)?20\d{2}.*(?:vs|versus|to|and).*(?:fy)?20\d{2}/i,
      /yoy\s+(?:total\s+)?spend/i,
      /year.over.year.*(?:total\s+)?spend/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['fiscal_year_number'],
    priority: 89
  },

  // === FIM ACCOUNT RULES ===
  // Professional Fees and other FIM Account queries
  {
    id: 'fim_account_professional_fees',
    description: 'Professional Fees FIM Account queries (NOT commodity)',
    patterns: [
      /professional\s+fees?\s+(?:total\s+)?spend/i,
      /(?:total\s+)?spend.*professional\s+fees?/i,
      /fim\s+account.*professional\s+fees?/i,
      /professional\s+fees?\s+(?:fy)?20\d{2}/i
    ],
    table: 'coupaspending',
    filters: [
      { field: 'fim_account', defaultValue: 'Professional Fees' }
    ],
    dimensions: ['fim_account', 'fiscal_year_number'],
    priority: 94
  },

  // === SUPPLIER + ENTITY RULES ===
  // Supplier breakdown BY entity = baan_coupa_matched
  {
    id: 'supplier_by_entity',
    description: 'Supplier spending by HFM entity (cross-dimensional)',
    patterns: [
      /(?:supplier|suppliers)\s+(?:by\s+)?(?:hfm\s+)?entit/i,
      /(?:hfm\s+)?entit.*(?:supplier|suppliers)/i,
      /supplier.*spend.*(?:by\s+)?(?:hfm\s+)?entit/i
    ],
    table: 'baan_coupa_matched',
    filters: [],
    dimensions: ['baan_supplier', 'coupa_hfm_entity'],
    priority: 75
  },

  // === COMMODITY + ENTITY RULES ===
  // Commodity breakdown BY entity = baan_coupa_matched
  {
    id: 'commodity_by_entity',
    description: 'Commodity spending by HFM entity (cross-dimensional)',
    patterns: [
      /commodit.*(?:by\s+)?(?:hfm\s+)?entit/i,
      /(?:hfm\s+)?entit.*commodit/i,
      /commodit.*spend.*(?:by\s+)?(?:hfm\s+)?entit/i
    ],
    table: 'baan_coupa_matched',
    filters: [],
    dimensions: ['baan_commodity', 'coupa_hfm_entity'],
    priority: 75
  },

  // === TOTAL REVENUE / OVERALL SPEND RULES ===
  // CRITICAL: Total revenue and overall spend MUST use coupaspending
  // coupaspending is the authoritative source for total spend figures
  {
    id: 'total_revenue_overall',
    description: 'Total revenue or overall spending queries - use coupaspending',
    patterns: [
      /(?:total|overall|aggregate|enterprise)\s+(?:revenue|spend|spending|expenditure)/i,
      /what\s+(?:is|was)\s+(?:our|the)\s+total\s+(?:spend|spending|revenue)/i,
      /how\s+much\s+(?:did|do|have)\s+we\s+spend\s+(?:overall|total|in\s+total)/i,
      /(?:grand|sum)\s+total\s+(?:spend|spending)/i,
      /all\s+(?:spend|spending)\s+(?:combined|together)/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['hfm_entity', 'fiscal_year_number'],
    priority: 92
  },

  // === TEMPORAL / QUARTERLY / MONTHLY RULES ===
  // CRITICAL: All temporal aggregations (quarterly, monthly totals) MUST use coupaspending
  // coupaspending has authoritative fiscal_year_number, fiscal_quarter_number, fiscal_year_month
  {
    id: 'quarterly_spend_totals',
    description: 'Quarterly spend totals and breakdowns - use coupaspending',
    patterns: [
      /(?:q[1-4]|quarter(?:ly)?)\s+(?:20\d{2}\s+)?(?:spend|spending|total)/i,
      /(?:spend|spending|total).*(?:by\s+)?quarter/i,
      /(?:break\s*down|show).*(?:by\s+)?quarter/i,
      /quarterly\s+(?:trend|comparison|breakdown)/i,
      /(?:spend|spending)\s+(?:for|in|during)\s+q[1-4]/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['fiscal_year_number', 'fiscal_quarter_number'],
    priority: 88
  },
  {
    id: 'monthly_spend_totals',
    description: 'Monthly spend totals and breakdowns - use coupaspending',
    patterns: [
      /(?:month(?:ly)?|january|february|march|april|may|june|july|august|september|october|november|december)\s+(?:20\d{2}\s+)?(?:spend|spending|total)/i,
      /(?:spend|spending|total).*(?:by\s+)?month/i,
      /monthly\s+(?:trend|comparison|breakdown)/i,
      /(?:break\s*down|show).*(?:by\s+)?month/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['fiscal_year_number', 'fiscal_year_month'],
    priority: 87
  },
  {
    id: 'fiscal_year_totals',
    description: 'Fiscal year total spend queries - use coupaspending',
    patterns: [
      /(?:fy|fiscal\s+year)\s*20\d{2}\s+total\s+(?:spend|spending)/i,
      /total\s+(?:spend|spending)\s+(?:for|in)\s+(?:fy|fiscal\s+year)\s*20\d{2}/i,
      /20\d{2}\s+(?:annual|full\s+year|year)\s+(?:spend|spending|total)/i,
      /what\s+(?:was|is)\s+(?:our|the)\s+(?:spend|spending)\s+(?:for|in)\s+20\d{2}/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['fiscal_year_number'],
    priority: 86
  },
  {
    id: 'hierarchical_spend',
    description: 'HFM hierarchical analysis (cost group, account) - use coupaspending',
    patterns: [
      /(?:spend|spending)\s+(?:by\s+)?(?:hfm\s+)?cost\s+group/i,
      /(?:cost\s+group|hfm\s+hierarchy)\s+(?:breakdown|analysis)/i,
      /(?:fim|hfm)\s+account\s+(?:spend|spending|breakdown)/i,
      /(?:manufacturing\s+overhead|r&d|g&a)\s+(?:total\s+)?(?:spend|spending)/i
    ],
    table: 'coupaspending',
    filters: [],
    dimensions: ['hfm_entity', 'hfm_cost_group'],
    priority: 85
  }
];

/**
 * Apply query intent rules to determine optimal routing
 * Returns the highest-priority matching rule or null if no rules match
 */
export function applyQueryIntentRules(
  query: string,
  resolvedEntities?: Record<string, string>
): AppliedRule | null {
  const normalizedQuery = query.toLowerCase().trim();
  
  // Sort rules by priority (descending)
  const sortedRules = [...QUERY_INTENT_RULES].sort((a, b) => b.priority - a.priority);
  
  for (const rule of sortedRules) {
    for (const pattern of rule.patterns) {
      const match = pattern.exec(normalizedQuery);
      if (match) {
        console.log(`[QueryIntentRuleset] Matched rule: ${rule.id} (priority: ${rule.priority})`);
        console.log(`[QueryIntentRuleset] Pattern: ${pattern.source}`);
        
        // Extract filters based on rule configuration
        const extractedFilters: Record<string, string> = {};
        let hasRequiredFilters = true;
        
        for (const filter of rule.filters) {
          if (filter.extractFrom === 'pattern' && filter.patternGroup !== undefined && match[filter.patternGroup]) {
            extractedFilters[filter.field] = match[filter.patternGroup].trim();
          } else if (filter.extractFrom === 'resolved' && resolvedEntities?.[filter.field]) {
            extractedFilters[filter.field] = resolvedEntities[filter.field];
          } else if (filter.defaultValue) {
            extractedFilters[filter.field] = filter.defaultValue;
          } else if (filter.extractFrom === 'resolved') {
            // Required resolved entity is missing - skip this rule
            console.log(`[QueryIntentRuleset] Rule ${rule.id} requires resolved ${filter.field} but not found - skipping`);
            hasRequiredFilters = false;
            break;
          }
        }
        
        // Skip rules that require resolved entities but don't have them
        if (!hasRequiredFilters) {
          continue;
        }
        
        console.log(`[QueryIntentRuleset] Routed to table: ${rule.table}`);
        console.log(`[QueryIntentRuleset] Extracted filters:`, extractedFilters);
        
        return {
          rule,
          table: rule.table,
          extractedFilters,
          confidence: 0.95 // High confidence for explicit rule match
        };
      }
    }
  }
  
  console.log(`[QueryIntentRuleset] No explicit rule matched for: "${query.substring(0, 50)}..."`);
  return null;
}

/**
 * DEFAULT YEAR FILTER RULE
 * Queries default to FY2023-2024 unless user explicitly mentions 2025
 * This prevents partial-year 2025 data from skewing results
 */
export function getDefaultYearFilter(query: string): number[] {
  const queryLower = query.toLowerCase();
  
  // Check if user explicitly mentions 2025
  const mentions2025 = /2025|fy25|fiscal\s*year\s*25|this\s*year|current\s*year|ytd/i.test(query);
  
  if (mentions2025) {
    // Include 2025 if explicitly requested
    return [2023, 2024, 2025];
  }
  
  // Default to 2023-2024 only (complete fiscal years)
  return [2023, 2024];
}

/**
 * Check if query is asking for exact entity match vs fuzzy match
 * Returns 'exact' for specific entity names, 'fuzzy' for wildcards
 */
export function getEntityMatchType(query: string): 'exact' | 'fuzzy' {
  const queryLower = query.toLowerCase();
  
  // Fuzzy match indicators
  const fuzzyPatterns = [
    /all\s+\w+\s+entities/i,
    /\*$/,
    /like\s+/i,
    /similar\s+to/i,
    /related\s+to/i
  ];
  
  for (const pattern of fuzzyPatterns) {
    if (pattern.test(query)) {
      return 'fuzzy';
    }
  }
  
  // Default to exact match for specific entity names
  return 'exact';
}

/**
 * Check if a query mentions Professional Services
 * Returns normalized commodity name and preferred table
 */
export function checkProfessionalServicesQuery(query: string): {
  isProfessionalServices: boolean;
  preferredTable: 'baanspending' | null;
  commodityFilter: string | null;
} {
  const patterns = [
    /professional\s+services?/i,
    /prof\s+services?/i,
    /consulting\s+services?/i
  ];
  
  for (const pattern of patterns) {
    if (pattern.test(query)) {
      const normalized = normalizeCommodity('Professional Services');
      return {
        isProfessionalServices: true,
        preferredTable: 'baanspending',
        commodityFilter: normalized.canonical
      };
    }
  }
  
  return {
    isProfessionalServices: false,
    preferredTable: null,
    commodityFilter: null
  };
}

/**
 * Get table for R&D + supplier combination
 */
export function getRDBySupplierTable(): 'baan_coupa_matched' {
  return 'baan_coupa_matched';
}

/**
 * Get table for cost center + supplier combination
 */
export function getCostCenterSupplierTable(): 'baan_coupa_matched' {
  return 'baan_coupa_matched';
}
