/**
 * Site-Level Filtering Service
 * Provides default entity filtering (LEAsheville) with override capability
 * Detects enterprise-wide queries and applies appropriate filters
 */

export interface EntityPreference {
  entity: string
  setAt: Date
  source: 'default' | 'user' | 'override'
}

export interface SiteFilterOptions {
  userQuery?: string
  explicitEntity?: string
  skipFilter?: boolean
}

export interface FilterResult {
  entity: string
  shouldFilter: boolean
  isEnterpriseWide: boolean
  sqlCondition?: string
  reason: string
}

/**
 * In-memory storage for user entity preferences
 * In production, this could be stored in session, cookies, or database
 */
const entityPreferences = new Map<string, EntityPreference>()

/**
 * Default entity for all queries unless overridden
 */
const DEFAULT_ENTITY = 'LEAsheville'

/**
 * Keywords that indicate enterprise-wide query (no entity filter)
 */
const ENTERPRISE_KEYWORDS = [
  'all entities',
  'all sites',
  'enterprise-wide',
  'enterprise wide',
  'across all',
  'all locations',
  'company-wide',
  'company wide',
  'entire company',
  'entire organization',
  'organization-wide',
  'all facilities',
  'global',
  'worldwide',
  'compare entities',
  'compare sites',
  'entity comparison',
  'site comparison',
  'each entity',
  'each site',
  'by entity',
  'by site',
  'breakdown by entity',
  'breakdown by site'
]

/**
 * Get the default entity for a user
 * @param userId - Optional user ID for personalized defaults
 * @returns Default entity code (LEAsheville)
 */
export function getUserDefaultEntity(userId?: string): string {
  if (userId && entityPreferences.has(userId)) {
    return entityPreferences.get(userId)!.entity
  }
  return DEFAULT_ENTITY
}

/**
 * Set user entity preference (override default)
 * @param userId - User ID
 * @param entity - Entity code to set as default
 */
export function setUserEntityPreference(userId: string, entity: string): void {
  entityPreferences.set(userId, {
    entity,
    setAt: new Date(),
    source: 'user'
  })
}

/**
 * Clear user entity preference (revert to system default)
 * @param userId - User ID
 */
export function clearUserEntityPreference(userId?: string): void {
  if (userId) {
    entityPreferences.delete(userId)
  }
}

/**
 * Get current entity preference for a user
 * @param userId - Optional user ID
 * @returns EntityPreference object or null
 */
export function getUserEntityPreference(userId?: string): EntityPreference | null {
  if (userId && entityPreferences.has(userId)) {
    return entityPreferences.get(userId)!
  }
  return {
    entity: DEFAULT_ENTITY,
    setAt: new Date(),
    source: 'default'
  }
}

/**
 * Detect if query is asking for enterprise-wide data
 * @param query - User query text
 * @returns true if query contains enterprise-wide keywords
 */
export function isEnterpriseWideQuery(query: string): boolean {
  if (!query) return false
  
  const normalizedQuery = query.toLowerCase().trim()
  
  return ENTERPRISE_KEYWORDS.some(keyword => 
    normalizedQuery.includes(keyword)
  )
}

/**
 * Determine if a query should filter by entity
 * @param options - Filter options including query text and explicit entity
 * @returns FilterResult with entity and filtering decision
 */
export function determineSiteFilter(options: SiteFilterOptions = {}): FilterResult {
  const { userQuery, explicitEntity, skipFilter } = options
  
  // If explicitly told to skip filter
  if (skipFilter) {
    return {
      entity: '',
      shouldFilter: false,
      isEnterpriseWide: true,
      reason: 'Filter explicitly skipped'
    }
  }
  
  // If explicit entity provided in query parameters
  if (explicitEntity) {
    return {
      entity: explicitEntity,
      shouldFilter: true,
      isEnterpriseWide: false,
      sqlCondition: `hfm_entity = '${explicitEntity.replace(/'/g, "''")}'`,
      reason: `Explicit entity: ${explicitEntity}`
    }
  }
  
  // Check if query is enterprise-wide
  const isEnterprise = userQuery ? isEnterpriseWideQuery(userQuery) : false
  
  if (isEnterprise) {
    return {
      entity: '',
      shouldFilter: false,
      isEnterpriseWide: true,
      reason: 'Enterprise-wide query detected'
    }
  }
  
  // Default: apply LEAsheville filter
  const defaultEntity = getUserDefaultEntity()
  return {
    entity: defaultEntity,
    shouldFilter: true,
    isEnterpriseWide: false,
    sqlCondition: `hfm_entity = '${defaultEntity}'`,
    reason: `Default entity filter: ${defaultEntity}`
  }
}

/**
 * Apply site filter to SQL WHERE clause
 * @param existingWhere - Existing WHERE conditions
 * @param options - Filter options
 * @returns Updated WHERE clause with entity filter
 */
export function applySiteFilter(
  existingWhere: string = '',
  options: SiteFilterOptions = {}
): string {
  const filterResult = determineSiteFilter(options)
  
  if (!filterResult.shouldFilter || !filterResult.sqlCondition) {
    return existingWhere
  }
  
  // Add entity filter to existing WHERE clause
  if (existingWhere.trim()) {
    return `${existingWhere} AND ${filterResult.sqlCondition}`
  }
  
  return `WHERE ${filterResult.sqlCondition}`
}

/**
 * Get entity parameter for domain agent tools
 * @param userQuery - User query text
 * @param explicitEntity - Explicitly provided entity
 * @param userId - Optional user ID
 * @returns Entity code or undefined for enterprise-wide
 */
export function getEntityParameter(
  userQuery?: string,
  explicitEntity?: string,
  userId?: string
): string | undefined {
  const filterResult = determineSiteFilter({
    userQuery,
    explicitEntity
  })
  
  if (!filterResult.shouldFilter) {
    return undefined // No entity filter for enterprise-wide queries
  }
  
  return filterResult.entity || getUserDefaultEntity(userId)
}

/**
 * Build hierarchy breadcrumb with default entity
 * @param entity - Entity code
 * @param additionalPaths - Additional hierarchy levels
 * @returns Formatted breadcrumb string
 */
export function buildHierarchyBreadcrumb(
  entity?: string,
  ...additionalPaths: (string | undefined | null)[]
): string {
  const defaultEntity = entity || getUserDefaultEntity()
  const parts = [defaultEntity]
  
  additionalPaths.forEach(path => {
    if (path && path !== 'null' && path !== 'NULL' && path.trim() !== '') {
      parts.push(path)
    }
  })
  
  return parts.join(' → ')
}

/**
 * Get SQL snippet for entity filtering with parameterized query
 * @param paramIndex - Parameter index for prepared statement
 * @param options - Filter options
 * @returns Object with SQL condition and parameter value
 */
export function getEntityFilterSQL(
  paramIndex: number,
  options: SiteFilterOptions = {}
): { condition: string; value: string | null } {
  const filterResult = determineSiteFilter(options)
  
  if (!filterResult.shouldFilter) {
    return { condition: '', value: null }
  }
  
  return {
    condition: `hfm_entity = $${paramIndex}`,
    value: filterResult.entity
  }
}

/**
 * Enrich tool parameters with default entity
 * @param toolParams - Tool parameters object
 * @param userQuery - User query text
 * @returns Enriched parameters with hfmEntity set if needed
 */
export function enrichToolParams<T extends Record<string, any>>(
  toolParams: T,
  userQuery?: string
): T & { hfmEntity?: string } {
  // If hfmEntity already provided, don't override
  if (toolParams.hfmEntity) {
    return toolParams
  }
  
  const entity = getEntityParameter(userQuery)
  
  return {
    ...toolParams,
    hfmEntity: entity
  }
}

/**
 * Format entity context for chat responses
 * @param entity - Entity code
 * @param isEnterpriseWide - Whether query is enterprise-wide
 * @returns Formatted context string
 */
export function formatEntityContext(
  entity?: string,
  isEnterpriseWide: boolean = false
): string {
  if (isEnterpriseWide) {
    return '📊 **Scope**: Enterprise-wide (all entities)'
  }
  
  const effectiveEntity = entity || getUserDefaultEntity()
  return `🏢 **Entity**: ${effectiveEntity}`
}

/**
 * SiteFilterService - Singleton service for managing site-level filtering
 */
export class SiteFilterService {
  static getDefaultEntity(userId?: string): string {
    return getUserDefaultEntity(userId)
  }
  
  static setEntityPreference(userId: string, entity: string): void {
    setUserEntityPreference(userId, entity)
  }
  
  static clearPreference(userId?: string): void {
    clearUserEntityPreference(userId)
  }
  
  static isEnterpriseWide(query: string): boolean {
    return isEnterpriseWideQuery(query)
  }
  
  static determineFilter(options: SiteFilterOptions): FilterResult {
    return determineSiteFilter(options)
  }
  
  static applyFilter(existingWhere: string, options: SiteFilterOptions): string {
    return applySiteFilter(existingWhere, options)
  }
  
  static getEntityParam(
    userQuery?: string,
    explicitEntity?: string,
    userId?: string
  ): string | undefined {
    return getEntityParameter(userQuery, explicitEntity, userId)
  }
  
  static buildBreadcrumb(
    entity?: string,
    ...paths: (string | undefined | null)[]
  ): string {
    return buildHierarchyBreadcrumb(entity, ...paths)
  }
  
  static enrichParams<T extends Record<string, any>>(
    params: T,
    userQuery?: string
  ): T & { hfmEntity?: string } {
    return enrichToolParams(params, userQuery)
  }
  
  static formatContext(entity?: string, isEnterpriseWide?: boolean): string {
    return formatEntityContext(entity, isEnterpriseWide)
  }
}

// Export default instance
export default SiteFilterService
