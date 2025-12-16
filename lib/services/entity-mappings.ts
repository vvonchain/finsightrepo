/**
 * Entity Mappings Service
 * Handles fuzzy entity name resolution for suppliers, cost centers, commodities, etc.
 */

export interface EntityMapping {
  canonical: string
  synonyms: string[]
  type: 'supplier' | 'cost_center' | 'commodity' | 'entity'
}

export const entityMappings: EntityMapping[] = [
  // Entity mappings for Asheville facilities
  {
    canonical: 'Asheville',
    synonyms: ['LEAsheville', 'LEAshevilleother', 'LEAshevillesvc', 'LE Asheville', 'Asheville NC'],
    type: 'entity'
  },
  
  // Supplier name variations
  {
    canonical: 'FASTENAL CO',
    synonyms: ['FASTENAL', 'FASTENAL COMPANY', 'FASTENAL CO_US', 'FASTENAL CO_US_323253'],
    type: 'supplier'
  },
  {
    canonical: 'ILENSYS TECHNOLOGIES',
    synonyms: ['ILENSYS', 'ILENSYS TECH', 'ILENSYS TECHNOLOGIES PRIVATE LIMITED'],
    type: 'supplier'
  },
  {
    canonical: 'CYIENT INC',
    synonyms: ['CYIENT', 'CYIENT, INC.', 'CYIENT INC_US'],
    type: 'supplier'
  },
  
  // Cost center mappings
  {
    canonical: 'Production',
    synonyms: ['Manufacturing', 'MOH - Plant Administration', 'Plant Admin', 'Manufacturing Overhead'],
    type: 'cost_center'
  },
  {
    canonical: 'Maintenance',
    synonyms: ['Avl - Maintenance', 'Plant Maintenance', 'Facility Maintenance'],
    type: 'cost_center'
  },
  
  // Commodity mappings
  {
    canonical: 'Professional Services',
    synonyms: ['Professional', 'Consulting Services', 'Professional Consulting', 'Management Professional'],
    type: 'commodity'
  },
  {
    canonical: 'IT Services',
    synonyms: ['IT', 'Information Technology', 'Technology Services'],
    type: 'commodity'
  },
  {
    canonical: 'Industrial Gases',
    synonyms: ['Gases', 'Industrial Gas', 'Gas Supply'],
    type: 'commodity'
  },
]

/**
 * Resolve entity name to canonical form
 */
export function resolveEntityName(
  query: string, 
  entityType?: 'supplier' | 'cost_center' | 'commodity' | 'entity'
): string | null {
  const queryUpper = query.toUpperCase()
  
  const relevantMappings = entityType 
    ? entityMappings.filter(m => m.type === entityType)
    : entityMappings
  
  for (const mapping of relevantMappings) {
    // Check if query contains canonical name
    if (queryUpper.includes(mapping.canonical.toUpperCase())) {
      return mapping.canonical
    }
    
    // Check if query contains any synonym
    for (const synonym of mapping.synonyms) {
      if (queryUpper.includes(synonym.toUpperCase())) {
        return mapping.canonical
      }
    }
  }
  
  return null
}

/**
 * Get all possible name variations for an entity
 */
export function getEntityVariations(entityName: string): string[] {
  const entityUpper = entityName.toUpperCase()
  
  for (const mapping of entityMappings) {
    if (mapping.canonical.toUpperCase() === entityUpper) {
      return [mapping.canonical, ...mapping.synonyms]
    }
    
    for (const synonym of mapping.synonyms) {
      if (synonym.toUpperCase() === entityUpper) {
        return [mapping.canonical, ...mapping.synonyms]
      }
    }
  }
  
  // If no mapping found, return the original name with common variations
  return [
    entityName,
    entityName.toUpperCase(),
    entityName.toLowerCase(),
  ]
}

/**
 * Resolve cost center to category (Production/Maintenance/etc)
 */
export function resolveCostCenterCategory(costCenter: string): string | null {
  const costCenterUpper = costCenter.toUpperCase()
  
  const categoryMappings: Record<string, string[]> = {
    'Production': ['MOH - PLANT ADMINISTRATION', 'PLANT ADMIN', 'MANUFACTURING', 'PRODUCTION'],
    'Maintenance': ['AVL - MAINTENANCE', 'MAINTENANCE', 'FACILITY MAINTENANCE', 'PLANT MAINTENANCE'],
    'R&D': ['R&D', 'RESEARCH', 'DEVELOPMENT', 'R&D - CE'],
    'Procurement': ['PROCUREMENT', 'PURCHASING', 'SUPPLY CHAIN'],
    'Quality': ['QUALITY', 'QA', 'QC', 'QUALITY CONTROL'],
    'Warehouse': ['WAREHOUSE', 'LOGISTICS', 'DISTRIBUTION'],
  }
  
  for (const [category, patterns] of Object.entries(categoryMappings)) {
    for (const pattern of patterns) {
      if (costCenterUpper.includes(pattern)) {
        return category
      }
    }
  }
  
  return null
}

/**
 * Detect consolidation opportunities
 * Returns true if query is asking for supplier consolidation analysis
 */
export function isConsolidationQuery(query: string): boolean {
  const queryLower = query.toLowerCase()
  return queryLower.includes('consolidat') || 
         queryLower.includes('multiple supplier') ||
         queryLower.includes('supplier overlap') ||
         queryLower.includes('vendor consolidation') ||
         queryLower.includes('consolidation opportunit')
}

/**
 * Detect dependency/single-source queries
 * Returns true if query is asking about supplier dependencies
 */
export function isDependencyQuery(query: string): boolean {
  const queryLower = query.toLowerCase()
  return queryLower.includes('single-source') ||
         queryLower.includes('single source') ||
         queryLower.includes('dependenc') ||
         queryLower.includes('concentration risk') ||
         queryLower.includes('supplier risk') ||
         queryLower.includes('sole source')
}
