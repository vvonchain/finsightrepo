/**
 * Entity Validator
 * 
 * Validates suppliers, commodities, and accounts against semantic_ontology
 * Provides canonical entity names and synonym matching
 */

import { Database } from '../../database';

export interface EntityValidationResult {
  entity_type: 'supplier' | 'commodity' | 'account' | 'cost_center';
  input_value: string;
  is_valid: boolean;
  canonical_name: string | null;
  matched_via: 'exact' | 'synonym' | 'embedding' | 'none';
  confidence: number; // 0-100
  synonyms_found: string[];
  suggestions: string[];
  ontology_definition?: string;
}

export interface BulkEntityValidationResult {
  total_entities: number;
  valid_entities: number;
  invalid_entities: number;
  avg_confidence: number;
  entities: EntityValidationResult[];
}

export class EntityValidator {
  
  /**
   * Validate a single entity against semantic ontology
   */
  static async validateEntity(
    entityType: 'supplier' | 'commodity' | 'account' | 'cost_center',
    entityValue: string
  ): Promise<EntityValidationResult> {
    if (!entityValue || entityValue.trim() === '') {
      return {
        entity_type: entityType,
        input_value: entityValue,
        is_valid: false,
        canonical_name: null,
        matched_via: 'none',
        confidence: 0,
        synonyms_found: [],
        suggestions: []
      };
    }

    const normalizedValue = entityValue.trim().toLowerCase();

    // Step 1: Check for exact term match
    const exactMatch = await Database.query(`
      SELECT 
        term,
        definition,
        synonyms,
        hierarchy_level
      FROM semantic_ontology
      WHERE LOWER(term) = $1
      LIMIT 1
    `, [normalizedValue]);

    if (exactMatch.rows.length > 0) {
      const match = exactMatch.rows[0];
      return {
        entity_type: entityType,
        input_value: entityValue,
        is_valid: true,
        canonical_name: match.term,
        matched_via: 'exact',
        confidence: 100,
        synonyms_found: match.synonyms || [],
        suggestions: [],
        ontology_definition: match.definition
      };
    }

    // Step 2: Check for synonym match
    const synonymMatch = await Database.query(`
      SELECT 
        term,
        definition,
        synonyms,
        hierarchy_level
      FROM semantic_ontology
      WHERE $1 = ANY(LOWER(synonyms::text)::text[])
      LIMIT 1
    `, [normalizedValue]);

    if (synonymMatch.rows.length > 0) {
      const match = synonymMatch.rows[0];
      return {
        entity_type: entityType,
        input_value: entityValue,
        is_valid: true,
        canonical_name: match.term,
        matched_via: 'synonym',
        confidence: 95,
        synonyms_found: match.synonyms || [],
        suggestions: [],
        ontology_definition: match.definition
      };
    }

    // Step 3: Fuzzy text match using similarity
    const fuzzyMatch = await Database.query(`
      SELECT 
        term,
        definition,
        synonyms,
        hierarchy_level,
        similarity(LOWER(term), $1) as score
      FROM semantic_ontology
      WHERE similarity(LOWER(term), $1) > 0.5
      ORDER BY score DESC
      LIMIT 5
    `, [normalizedValue]);

    if (fuzzyMatch.rows.length > 0 && fuzzyMatch.rows[0].score > 0.7) {
      const match = fuzzyMatch.rows[0];
      return {
        entity_type: entityType,
        input_value: entityValue,
        is_valid: true,
        canonical_name: match.term,
        matched_via: 'embedding',
        confidence: Math.round(match.score * 100),
        synonyms_found: match.synonyms || [],
        suggestions: fuzzyMatch.rows.slice(1, 4).map(r => r.term),
        ontology_definition: match.definition
      };
    }

    // Step 4: No match - provide suggestions
    return {
      entity_type: entityType,
      input_value: entityValue,
      is_valid: false,
      canonical_name: null,
      matched_via: 'none',
      confidence: 0,
      synonyms_found: [],
      suggestions: fuzzyMatch.rows.map(r => r.term)
    };
  }

  /**
   * Validate multiple entities in bulk
   */
  static async validateEntitiesBulk(
    entities: Array<{ type: 'supplier' | 'commodity' | 'account' | 'cost_center', value: string }>
  ): Promise<BulkEntityValidationResult> {
    const results: EntityValidationResult[] = [];

    for (const entity of entities) {
      const result = await this.validateEntity(entity.type, entity.value);
      results.push(result);
    }

    const validCount = results.filter(r => r.is_valid).length;
    const avgConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length;

    return {
      total_entities: results.length,
      valid_entities: validCount,
      invalid_entities: results.length - validCount,
      avg_confidence: Math.round(avgConfidence),
      entities: results
    };
  }

  /**
   * Get canonical entity name with synonyms
   */
  static async getCanonicalEntity(entityValue: string): Promise<{
    canonical_name: string;
    synonyms: string[];
    definition: string;
  } | null> {
    const result = await Database.query(`
      SELECT 
        term as canonical_name,
        synonyms,
        definition
      FROM semantic_ontology
      WHERE LOWER(term) = $1 
         OR $1 = ANY(LOWER(synonyms::text)::text[])
      LIMIT 1
    `, [entityValue.toLowerCase()]);

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  }

  /**
   * Validate suppliers from an insight claim
   */
  static async validateSuppliers(suppliers: string[]): Promise<BulkEntityValidationResult> {
    return this.validateEntitiesBulk(
      suppliers.map(s => ({ type: 'supplier' as const, value: s }))
    );
  }

  /**
   * Validate commodities from an insight claim
   */
  static async validateCommodities(commodities: string[]): Promise<BulkEntityValidationResult> {
    return this.validateEntitiesBulk(
      commodities.map(c => ({ type: 'commodity' as const, value: c }))
    );
  }

  /**
   * Validate accounts from an insight claim
   */
  static async validateAccounts(accounts: string[]): Promise<BulkEntityValidationResult> {
    return this.validateEntitiesBulk(
      accounts.map(a => ({ type: 'account' as const, value: a }))
    );
  }
}
