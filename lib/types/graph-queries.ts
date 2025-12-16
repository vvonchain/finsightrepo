/**
 * Graph Query Type Definitions
 * 
 * Phase 4: Graph Relationship & Hierarchy Navigation System
 */

export interface RelationshipResult {
  relationships: Relationship[]
  total_found: number
  query_type: 'supplier_commodity' | 'account_costcenter'
  execution_time_ms: number
}

export interface Relationship {
  from_entity: {
    type: 'Supplier' | 'Commodity' | 'Account' | 'CostCenter'
    name: string
  }
  to_entity: {
    type: 'Supplier' | 'Commodity' | 'Account' | 'CostCenter'
    name: string
  }
  relationship_type: string
  strength: {
    amount: number
    frequency: number
  }
  confidence: number
  dataset: 'baan' | 'coupa'
}

export interface HierarchyPath {
  path_type: 'entity_only' | 'entity_costgroup' | 'entity_costgroup_account' | 'full_path' | 'hfm_entity_path'
  full_path: string
  path_level: number
  entities: {
    hfm_entity?: string
    hfm_cost_group?: string
    fim_account?: string
    cost_center?: string
  }
  confidence: number
}

export interface HierarchyElement {
  element_type: 'hfm_entity' | 'hfm_cost_group' | 'fim_account' | 'cost_center'
  element_name: string
  level: number
}

export interface HierarchyResult {
  paths: HierarchyPath[]
  total_found: number
  execution_time_ms: number
}

export interface GraphQueryRequest {
  query_type: 'relationship' | 'hierarchy'
  entity_type?: string
  entity_name: string
  direction?: 'from' | 'to' | 'up' | 'down'
  relationship_type?: 'supplier_commodity' | 'account_costcenter'
}
