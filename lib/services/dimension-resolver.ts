/**
 * Dimension Resolver Service
 * 
 * Resolves ambiguous terms to their correct dimension type and table.
 * Critical for distinguishing:
 * - "Professional Services" (commodity in baanspending)
 * - "Professional Fees" (FIM account in coupaspending)
 * - Entity names vs supplier names vs commodity names
 * 
 * Uses database lookups against dimension_values table for accurate resolution.
 */

import Database from '@/lib/database';

export type DimensionType = 
  | 'commodity' 
  | 'fim_account' 
  | 'hfm_entity' 
  | 'hfm_cost_group' 
  | 'cost_center' 
  | 'supplier'
  | 'unknown';

export interface ResolvedDimension {
  term: string;
  dimensionType: DimensionType;
  canonicalValue: string;
  confidence: number;
  table: 'baanspending' | 'coupaspending' | 'baan_coupa_matched';
  filterColumn: string;
}

interface DimensionLookup {
  dimension_type: string;
  value: string;
  canonical_value: string;
}

const DIMENSION_PRIORITY: Record<DimensionType, number> = {
  'fim_account': 100,
  'hfm_cost_group': 90,
  'hfm_entity': 85,
  'commodity': 80,
  'cost_center': 70,
  'supplier': 60,
  'unknown': 0
};

const DIMENSION_TABLE_MAPPING: Record<DimensionType, { table: 'baanspending' | 'coupaspending' | 'baan_coupa_matched'; column: string }> = {
  'fim_account': { table: 'coupaspending', column: 'fim_account' },
  'hfm_cost_group': { table: 'coupaspending', column: 'hfm_cost_group' },
  'hfm_entity': { table: 'coupaspending', column: 'hfm_entity' },
  'commodity': { table: 'baanspending', column: 'commodity' },
  'cost_center': { table: 'coupaspending', column: 'cost_center' },
  'supplier': { table: 'baanspending', column: 'supplier' },
  'unknown': { table: 'coupaspending', column: '' }
};

const KNOWN_FIM_ACCOUNTS = [
  'Professional Fees',
  'Supplies - Office',
  'Supplies - Lab',
  'Travel & Entertainment',
  'Rent',
  'Utilities',
  'Insurance',
  'Depreciation',
  'Consulting Fees'
];

const KNOWN_COMMODITIES = [
  'Professional Services',
  'IT Services',
  'Lab Equipment',
  'Office Supplies',
  'Maintenance & Repair',
  'Travel Services',
  'Shipping & Logistics',
  'Consulting'
];

/**
 * Entity normalization map - fixes case inconsistencies in HFM entity names
 * Maps variant spellings to canonical form
 */
const ENTITY_NORMALIZATION_MAP: Record<string, string> = {
  'leashevillesvc': 'LEAshevilleSvc',
  'leashevillesVC': 'LEAshevilleSvc',
  'LEAshevilleSVC': 'LEAshevilleSvc',
  'leasheville': 'LEAsheville',
  'LEasheville': 'LEAsheville',
  'leashevilledist': 'LEAshevilleDist',
  'LEashevilleDist': 'LEAshevilleDist',
  'leashevilleother': 'LEAshevilleOther',
  'LEashevilleOther': 'LEAshevilleOther',
};

/**
 * Normalizes entity names to canonical form
 * Fixes inconsistencies like LEAshevilleSVC vs LEAshevilleSvc
 */
export function normalizeEntityName(entity: string): string {
  if (!entity) return entity;
  
  // Check direct mapping
  const normalized = ENTITY_NORMALIZATION_MAP[entity] || ENTITY_NORMALIZATION_MAP[entity.toLowerCase()];
  if (normalized) return normalized;
  
  // Default: return as-is for entities not in the map
  return entity;
}

export class DimensionResolver {
  private static instance: DimensionResolver;
  private dimensionCache: Map<string, ResolvedDimension> = new Map();
  private cacheExpiry: number = 30 * 60 * 1000;
  private lastCacheRefresh: number = 0;

  private constructor() {}

  static getInstance(): DimensionResolver {
    if (!DimensionResolver.instance) {
      DimensionResolver.instance = new DimensionResolver();
    }
    return DimensionResolver.instance;
  }

  async resolve(term: string, contextHint?: DimensionType): Promise<ResolvedDimension> {
    const normalizedTerm = term.toLowerCase().trim();
    const cacheKey = `${normalizedTerm}:${contextHint || 'none'}`;

    if (this.dimensionCache.has(cacheKey) && Date.now() - this.lastCacheRefresh < this.cacheExpiry) {
      return this.dimensionCache.get(cacheKey)!;
    }

    const resolved = await this.resolveFromDatabase(term, contextHint);
    this.dimensionCache.set(cacheKey, resolved);
    this.lastCacheRefresh = Date.now();

    return resolved;
  }

  isProfessionalFees(term: string): boolean {
    const normalized = term.toLowerCase().trim();
    return /professional\s+fees?/i.test(normalized) && !/professional\s+services?/i.test(normalized);
  }

  isProfessionalServices(term: string): boolean {
    const normalized = term.toLowerCase().trim();
    return /professional\s+services?/i.test(normalized);
  }

  async resolveFromDatabase(term: string, contextHint?: DimensionType): Promise<ResolvedDimension> {
    const normalizedTerm = term.toLowerCase().trim();

    if (this.isProfessionalFees(term)) {
      console.log(`[DimensionResolver] Fast path: "${term}" → FIM Account "Professional Fees"`);
      return {
        term,
        dimensionType: 'fim_account',
        canonicalValue: 'Professional Fees',
        confidence: 0.98,
        table: 'coupaspending',
        filterColumn: 'fim_account'
      };
    }

    if (this.isProfessionalServices(term)) {
      console.log(`[DimensionResolver] Fast path: "${term}" → Commodity "Professional Services"`);
      return {
        term,
        dimensionType: 'commodity',
        canonicalValue: 'Professional Services',
        confidence: 0.98,
        table: 'baanspending',
        filterColumn: 'commodity'
      };
    }

    const knownFimMatch = KNOWN_FIM_ACCOUNTS.find(acc => 
      acc.toLowerCase() === normalizedTerm || normalizedTerm.includes(acc.toLowerCase())
    );
    if (knownFimMatch) {
      return {
        term,
        dimensionType: 'fim_account',
        canonicalValue: knownFimMatch,
        confidence: 0.95,
        table: 'coupaspending',
        filterColumn: 'fim_account'
      };
    }

    const knownCommodityMatch = KNOWN_COMMODITIES.find(comm => 
      comm.toLowerCase() === normalizedTerm || normalizedTerm.includes(comm.toLowerCase())
    );
    if (knownCommodityMatch) {
      return {
        term,
        dimensionType: 'commodity',
        canonicalValue: knownCommodityMatch,
        confidence: 0.95,
        table: 'baanspending',
        filterColumn: 'commodity'
      };
    }

    try {
      const client = await Database.getClient();
      try {
        const sql = `
          SELECT dimension_type, value, canonical_value
          FROM dimension_values
          WHERE LOWER(value) = $1 OR LOWER(canonical_value) = $1
          ORDER BY 
            CASE 
              WHEN LOWER(canonical_value) = $1 THEN 1
              WHEN LOWER(value) = $1 THEN 2
              ELSE 3
            END
          LIMIT 5
        `;
        const result = await client.query<DimensionLookup>(sql, [normalizedTerm]);

        if (result.rows.length > 0) {
          const bestMatch = result.rows[0];
          const dimensionType = this.mapDimensionType(bestMatch.dimension_type);
          const mapping = DIMENSION_TABLE_MAPPING[dimensionType];

          return {
            term,
            dimensionType,
            canonicalValue: bestMatch.canonical_value || bestMatch.value,
            confidence: 0.9,
            table: mapping.table,
            filterColumn: mapping.column
          };
        }
      } finally {
        client.release();
      }
    } catch (error) {
      console.log(`[DimensionResolver] Database lookup failed, using heuristics: ${error}`);
    }

    return this.resolveByHeuristics(term, contextHint);
  }

  private mapDimensionType(dbType: string): DimensionType {
    const typeMap: Record<string, DimensionType> = {
      'fim_account': 'fim_account',
      'account': 'fim_account',
      'hfm_cost_group': 'hfm_cost_group',
      'cost_group': 'hfm_cost_group',
      'hfm_entity': 'hfm_entity',
      'entity': 'hfm_entity',
      'commodity': 'commodity',
      'cost_center': 'cost_center',
      'supplier': 'supplier'
    };
    return typeMap[dbType.toLowerCase()] || 'unknown';
  }

  private resolveByHeuristics(term: string, contextHint?: DimensionType): ResolvedDimension {
    const normalized = term.toLowerCase();

    if (/^le[a-z]+(?:other|svc|dist)?$/i.test(term)) {
      return {
        term,
        dimensionType: 'hfm_entity',
        canonicalValue: term,
        confidence: 0.85,
        table: 'coupaspending',
        filterColumn: 'hfm_entity'
      };
    }

    if (/overhead|r&d|g&a|selling|marketing/i.test(normalized)) {
      return {
        term,
        dimensionType: 'hfm_cost_group',
        canonicalValue: term,
        confidence: 0.8,
        table: 'coupaspending',
        filterColumn: 'hfm_cost_group'
      };
    }

    if (/fees?$|account/i.test(normalized)) {
      return {
        term,
        dimensionType: 'fim_account',
        canonicalValue: term,
        confidence: 0.7,
        table: 'coupaspending',
        filterColumn: 'fim_account'
      };
    }

    if (/services?$|supplies|equipment|materials/i.test(normalized)) {
      return {
        term,
        dimensionType: 'commodity',
        canonicalValue: term,
        confidence: 0.7,
        table: 'baanspending',
        filterColumn: 'commodity'
      };
    }

    if (contextHint && contextHint !== 'unknown') {
      const mapping = DIMENSION_TABLE_MAPPING[contextHint];
      return {
        term,
        dimensionType: contextHint,
        canonicalValue: term,
        confidence: 0.6,
        table: mapping.table,
        filterColumn: mapping.column
      };
    }

    return {
      term,
      dimensionType: 'unknown',
      canonicalValue: term,
      confidence: 0.3,
      table: 'coupaspending',
      filterColumn: ''
    };
  }

  async resolveMultiple(terms: string[]): Promise<Map<string, ResolvedDimension>> {
    const results = new Map<string, ResolvedDimension>();
    
    await Promise.all(
      terms.map(async (term) => {
        const resolved = await this.resolve(term);
        results.set(term, resolved);
      })
    );
    
    return results;
  }

  clearCache(): void {
    this.dimensionCache.clear();
    this.lastCacheRefresh = 0;
  }
}

export const dimensionResolver = DimensionResolver.getInstance();
