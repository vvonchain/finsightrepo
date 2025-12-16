/**
 * Entity Extraction & Validation Type Definitions
 * 
 * Phase 3: Entity Extraction & Validation System
 */

export interface RawEntityExtraction {
  suppliers: Array<{ name: string; confidence: number }>
  commodities: Array<{ name: string; confidence: number }>
  hfm_entities: Array<{ name: string; confidence: number }>
  hfm_cost_groups: Array<{ name: string; confidence: number }>
  cost_centers: Array<{ name: string; confidence: number }>
  accounts: Array<{ name: string; confidence: number }>
  temporal: Array<{ reference: string; type: string; confidence: number }>
}

export interface ValidatedEntity {
  input_value: string
  is_valid: boolean
  canonical_name: string | null
  matched_via: 'exact' | 'synonym' | 'fuzzy' | 'embedding' | 'none'
  confidence: number
  synonyms: string[]
  suggestions: string[]
}

export interface ExtractedEntities {
  suppliers: ValidatedEntity[]
  commodities: ValidatedEntity[]
  hfm_entities: ValidatedEntity[]
  hfm_cost_groups: ValidatedEntity[]
  cost_centers: ValidatedEntity[]
  accounts: ValidatedEntity[]
  temporal: TemporalReference[]
  extraction_confidence: number
  has_entities: boolean
}

export interface TemporalReference {
  reference: string
  type: 'year' | 'quarter' | 'month' | 'date_range'
  normalized_value: any
  confidence: number
}

export interface EntityValidationRequest {
  entity_type: 'supplier' | 'commodity' | 'hfm_entity' | 'hfm_cost_group' | 'cost_center' | 'account'
  entity_value: string
  raw_confidence: number
}

export interface EntityValidationResponse {
  input_value: string
  is_valid: boolean
  canonical_name: string | null
  matched_via: 'exact' | 'synonym' | 'fuzzy' | 'embedding' | 'none'
  confidence: number
  synonyms: string[]
  suggestions: string[]
  ontology_definition?: string
}
