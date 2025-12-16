/**
 * Retrieval Tools
 * 
 * Core data retrieval functions for the query pipeline.
 * Previously used @mastra/core createTool - now plain TypeScript.
 * 
 * @module lib/mastra/tools/retrieval-tools
 * @dependencies lib/database, lib/cache, lib/services
 */

import { z } from 'zod'

function createTool<T extends z.ZodType>(config: {
  id: string
  description: string
  inputSchema: T
  outputSchema?: z.ZodType
  execute: (context: { input: z.infer<T> }) => Promise<any>
}) {
  return {
    id: config.id,
    description: config.description,
    execute: async (input: z.infer<T>) => {
      const parsed = config.inputSchema.safeParse(input)
      if (!parsed.success) {
        throw new Error(`Invalid input: ${parsed.error.message}`)
      }
      return config.execute({ input: parsed.data })
    }
  }
}
import Database from '@/lib/database'
import { FunctionCache, hashString } from '@/lib/cache/function-cache'
import { 
  resolveEntityName, 
  getEntityVariations, 
  resolveCostCenterCategory,
  isConsolidationQuery,
  isDependencyQuery 
} from '@/lib/services/entity-mappings'
import { TemporalQueryEnhancer, type TemporalContext } from '@/lib/services/temporal-query-enhancer'
import { CacheManager } from '@/lib/services/cache-manager'

// SQL Query Result Cache - 5 minutes TTL for aggregation queries, 10 minutes for static lookups
const sqlQueryCache = new FunctionCache<any>({
  ttl: 5 * 60 * 1000, // 5 minutes default
  maxSize: 500,
  debug: process.env.NODE_ENV === 'development',
  onHit: (key) => {
    console.log(`[SQLCache HIT] ${key.substring(0, 80)}...`)
  },
  onMiss: (key) => {
    console.log(`[SQLCache MISS] ${key.substring(0, 80)}...`)
  }
})

/**
 * Fetch raw transaction records for a specific supplier or commodity
 * Returns individual line items instead of aggregated totals
 */
async function fetchRawTransactions(options: {
  supplierName?: string | null;
  commodityName?: string | null;
  location?: string;
  limit?: number;
  timeframe?: string | null;
}): Promise<{ sql: string; data: any[]; rowCount: number }> {
  const { supplierName, commodityName, location = 'Asheville NC', limit = 25, timeframe } = options;
  
  if (!supplierName && !commodityName) {
    return { sql: '', data: [], rowCount: 0 };
  }
  
  const client = await Database.getClient();
  
  try {
    const whereFilters: string[] = [];
    const params: any[] = [];
    let paramIndex = 0;
    
    if (supplierName) {
      paramIndex++;
      whereFilters.push(`supplier ILIKE $${paramIndex}`);
      params.push(`%${supplierName}%`);
    }
    if (commodityName) {
      paramIndex++;
      whereFilters.push(`commodity ILIKE $${paramIndex}`);
      params.push(`%${commodityName}%`);
    }
    
    const limitParamIndex = paramIndex + 1;
    params.push(limit);
    
    const sql = `
      SELECT 
        supplier,
        commodity,
        reporting_total as amount,
        invoice_number,
        invoice_created_date,
        po_number,
        location,
        year,
        quarter_year
      FROM baanspending
      WHERE ${whereFilters.join(' AND ')}
      ${timeframe ? `AND ${timeframe.replace('fiscal_day', 'invoice_created_date')}` : ''}
      ORDER BY invoice_created_date DESC, reporting_total DESC
      LIMIT $${limitParamIndex}
    `;
    
    console.log(`[RawTransactions] Fetching raw records for ${supplierName || commodityName}`);
    const result = await client.query(sql, params);
    
    console.log(`[RawTransactions] Retrieved ${result.rows.length} raw transaction records`);
    
    return {
      sql,
      data: result.rows,
      rowCount: result.rows.length
    };
  } catch (error: any) {
    console.error('[RawTransactions] Error fetching raw transactions:', error.message);
    return { sql: '', data: [], rowCount: 0 };
  } finally {
    client.release();
  }
}

// Static lookup cache (for schema, metadata) - 10 minutes TTL
const staticLookupCache = new FunctionCache<any>({
  ttl: 10 * 60 * 1000, // 10 minutes
  maxSize: 200,
  debug: process.env.NODE_ENV === 'development',
  onHit: (key) => {
    console.log(`[StaticCache HIT] ${key.substring(0, 80)}...`)
  },
  onMiss: (key) => {
    console.log(`[StaticCache MISS] ${key.substring(0, 80)}...`)
  }
})

// Temporal phrase parser for financial queries - Now uses TemporalQueryEnhancer
function parseTimeframe(timeframe?: string, query?: string): { filter: string | null; context: TemporalContext } {
  // Use TemporalQueryEnhancer for robust temporal detection
  const fullQuery = query || timeframe || ''
  const context = TemporalQueryEnhancer.detectTemporalContext(fullQuery)
  
  // For backwards compatibility, return both filter and context
  return {
    filter: context.timeframeFilter,
    context
  }
}

// Helper function for legacy code that expects just the filter string
function parseTimeframeFilter(timeframe?: string, query?: string): string | null {
  return parseTimeframe(timeframe, query).filter
}

// Department to cost center text pattern mapping (for procurement_to_pay table)
// Returns ILIKE patterns to match actual database values like "Avl - Mfg Engineering", "Avl - Quality", etc.
function getDepartmentCostCenterPattern(department?: string): string | null {
  if (!department) return null
  
  const normalized = department.toLowerCase().trim()
  const mapping: Record<string, string> = {
    'production': '%production%',
    'engineering': '%engineering%',
    'quality': '%quality%',
    'maintenance': '%maintenance%',
    'purchasing': '%purchasing%',
    'warehouse': '%warehouse%',
    'depot': '%depot%',
    'manufacturing': '%mfg%',
    'sales': '%sales%',
    'marketing': '%marketing%',
    'r&d': '%r&d%',
    'research': '%r&d%'
  }
  
  for (const [key, pattern] of Object.entries(mapping)) {
    if (normalized.includes(key)) {
      return pattern
    }
  }
  
  return null
}

// Legacy function - kept for backward compatibility with old Coupa table queries
function getDepartmentCostCenterCode(department?: string): string[] {
  if (!department) return []
  
  const normalized = department.toLowerCase().trim()
  const mapping: Record<string, string[]> = {
    'production': ['100', '101', '102', '103'],
    'quality': ['110', '111', '112'],
    'maintenance': ['120', '121', '122'],
    'purchasing': ['130', '131'],
    'warehouse': ['140', '141', '142'],
    'overhead': ['100', '110', '120', '130', '140'] // All overhead centers
  }
  
  for (const [key, codes] of Object.entries(mapping)) {
    if (normalized.includes(key)) {
      return codes
    }
  }
  
  return []
}

// Entity extraction functions for intelligent filtering
function extractSupplierName(query: string): string | null {
  const queryUpper = query.toUpperCase()
  
  // Known HFM Cost Groups and Entities to EXCLUDE from supplier matching
  const hfmExclusions = [
    'MANUFACTURING OVERHEAD', 'SERVICE OVERHEAD', 'G&A', 'R&D', 'MARKETING', 'SALES',
    'LEASHEVILLEOTHER', 'LEASHEVILLE', 'LEASHEVILLESVC', 'OVERHEAD'
  ]
  
  // Known suppliers (prioritized matching - check first for exact matches)
  const knownSuppliers = [
    'ILENSYS', 'FASTENAL', 'KLOECKNER', 'GRAINGER', 'STAPLES', 
    'MAC PAPERS', 'CINTAS', 'VERTEX', 'THERMO FISHER', 'AIRGAS',
    'JOHNSON CONTROLS', 'WILSON TOOL', 'AMADA', 'WESCO', 'PLEXUS'
  ]
  
  // Check for known suppliers first (highest priority, known valid suppliers)
  for (const supplier of knownSuppliers) {
    if (queryUpper.includes(supplier)) {
      return supplier
    }
  }
  
  // Flexible supplier patterns - extract candidates and validate
  const patterns = [
    // Pattern 1: "supplier/vendor X" or "with/from supplier/vendor X"
    /(?:supplier|vendor)\s+([A-Z][A-Z0-9\s&.\-]+?)(?:\s+(?:spending|spend|in|for|total|payment|reliability)|\s*$)/i,
    // Pattern 2: "with X" or "from X" - more specific supplier context
    /(?:with|from)\s+(?:supplier|vendor)?\s*([A-Z][A-Z0-9\s&.\-]+?)(?:\s+(?:spending|spend|in|for|total)|\s*$)/i,
    // Pattern 3: Quoted names (explicit supplier reference)
    /["']([A-Z][A-Z0-9\s,&.\-]+)["']/,
    // Pattern 4: Company suffixes (high confidence)
    /\b([A-Z][A-Z0-9\s,&.\-]+(?:LLC|INC|CORP|LTD|CO|TECHNOLOGIES|PRIVATE LIMITED))\b/
  ]
  
  for (const pattern of patterns) {
    const match = query.match(pattern)
    if (match && match[1]) {
      const supplierCandidate = match[1].trim().toUpperCase()
      
      // Filter out common false positives
      const falsePositives = ['SPENDING', 'SPEND', 'TOTAL', 'ALL', 'FIND', 'ANALYZE', 'IDENTIFY', 'COMPARE', 'SHOW']
      
      // Check if the CANDIDATE SUPPLIER itself matches an HFM exclusion (not the entire query)
      const isHFMEntity = hfmExclusions.some(excl => supplierCandidate === excl || supplierCandidate.includes(excl))
      
      if (supplierCandidate.length > 2 && !falsePositives.includes(supplierCandidate) && !isHFMEntity) {
        return supplierCandidate
      }
    }
  }
  
  return null
}

function extractCommodityName(query: string): string | null {
  // First try entity name resolution from mappings
  const resolvedCommodity = resolveEntityName(query, 'commodity')
  if (resolvedCommodity) {
    return resolvedCommodity
  }
  
  const queryLower = query.toLowerCase()
  
  // Known Baan commodities from the dataset
  const baanCommodities = [
    'IT Services', 'Professional Services', 'Industrial Gases', 
    'MRO', 'R&D Prototypes', 'Waste Management', 'Consultants',
    'Freight', 'Equipment', 'IT Consultant Services', 
    'Cafe Services', 'MRO Services', 'Production Equipment and Supplies',
    'Software-as-a-Service', 'Pallets', 'Packaging materials'
  ]
  
  for (const commodity of baanCommodities) {
    if (queryLower.includes(commodity.toLowerCase())) {
      return commodity
    }
  }
  
  // Additional fuzzy matching for common partial terms
  if (queryLower.includes('professional') && !queryLower.includes('non-professional')) {
    return 'Professional Services'
  }
  if (queryLower.includes('it service') || (queryLower.includes('it') && queryLower.includes('service'))) {
    return 'IT Services'
  }
  if (queryLower.includes('gas') || queryLower.includes('gases')) {
    return 'Industrial Gases'
  }
  
  return null
}

function extractHFMCostGroup(query: string): string | null {
  const queryLower = query.toLowerCase()
  
  // Known HFM Cost Groups from Coupa dataset
  const hfmCostGroups = [
    'Manufacturing Overhead', 'Service Overhead', 'G&A', 
    'R&D', 'Marketing', 'Sales'
  ]
  
  for (const costGroup of hfmCostGroups) {
    if (queryLower.includes(costGroup.toLowerCase())) {
      return costGroup
    }
  }
  
  return null
}

function extractHFMEntity(query: string): string | null {
  // First try entity name resolution from mappings
  const resolvedEntity = resolveEntityName(query, 'entity')
  if (resolvedEntity) {
    // Return all matching entity variations for ILIKE pattern matching
    return resolvedEntity
  }
  
  // HFM entity patterns - match LEAsheville variants
  const patterns = [
    // Exact matches for known HFM entities
    /\b(LEAshevilleOther|LEAsheville|LEAshevilleSVC|LEAshevilleSvc|LEAshevilleDist)\b/i,
    // Generic LE pattern
    /\b(LE[A-Z][a-z]+(?:Other|SVC|Svc|Dist|[A-Z]+)?)\b/,
    // Entity keyword
    /entity\s+["']?([A-Z][A-Za-z]+(?:Other)?)["']?/i
  ]
  
  for (const pattern of patterns) {
    const match = query.match(pattern)
    if (match && match[1]) {
      return match[1]
    }
  }
  
  return null
}

function extractCostCenter(query: string): string[] {
  const queryLower = query.toLowerCase()
  const costCenters: string[] = []
  
  // Direct cost center code patterns (100-150)
  const codePattern = /\b(1[0-5][0-9])\b/g
  const codeMatches = query.match(codePattern)
  if (codeMatches) {
    costCenters.push(...codeMatches)
  }
  
  // Department name to cost center mapping
  const departmentMap: Record<string, string[]> = {
    'production': ['100', '101', '102', '103'],
    'quality': ['110', '111', '112'],
    'maintenance': ['120', '121', '122'],
    'purchasing': ['130', '131'],
    'warehouse': ['140', '141', '142'],
    'overhead': ['100', '110', '120', '130', '140']
  }
  
  for (const [dept, codes] of Object.entries(departmentMap)) {
    if (queryLower.includes(dept)) {
      costCenters.push(...codes)
      break // Only match first department
    }
  }
  
  return [...new Set(costCenters)] // Remove duplicates
}

function extractDepartment(query: string): string | null {
  const queryLower = query.toLowerCase()
  
  const departments = [
    'Engineering', 'Production', 'Quality', 'Maintenance', 'Purchasing', 
    'Warehouse', 'Depot', 'Manufacturing', 'Sales', 'Marketing', 'R&D', 'Overhead'
  ]
  
  for (const dept of departments) {
    if (queryLower.includes(dept.toLowerCase())) {
      return dept
    }
  }
  
  return null
}

function determineRecordLimit(query: string): number {
  const queryLower = query.toLowerCase()
  
  // Extract specific number from "top N" queries
  const topNMatch = query.match(/top\s+(\d+)/i)
  if (topNMatch) {
    return parseInt(topNMatch[1])
  }
  
  // For "total" or "all" queries, need more data for accuracy
  if (queryLower.includes('total') || queryLower.includes('all')) {
    return 10000 // High limit for complete aggregation
  }
  
  // For specific entity queries, get all matching records
  if (extractSupplierName(query) || extractCommodityName(query) || extractHFMEntity(query) || 
      extractCostCenter(query).length > 0 || extractDepartment(query)) {
    return 5000 // All records for specific entity
  }
  
  // For analysis queries, get comprehensive dataset
  if (queryLower.includes('analyze') || queryLower.includes('detailed')) {
    return 1000
  }
  
  // Default for general queries
  return 500
}

// Retrieval tool schemas
const RetrievalInputSchema = z.object({
  query: z.string().describe('The user query to analyze'),
  location: z.string().default('Asheville NC').describe('Manufacturing facility location'),
  timeframe: z.string().optional().describe('Time period for analysis (e.g., Q1 2024, YTD, Last 12 months)'),
  department: z.string().optional().describe('Department filter (Production, Quality, Maintenance, Purchasing, Warehouse)'),
  costCenter: z.string().optional().describe('Cost center code (100-150 for Overhead)'),
  maxRecords: z.number().default(50).describe('Maximum records to retrieve')
})

const RetrievalOutputSchema = z.object({
  sql: z.string(),
  data: z.array(z.record(z.any())),
  rowCount: z.number(),
  confidence: z.number(),
  appliedFilters: z.object({
    location: z.string(),
    timeframe: z.string().optional(),
    costCenter: z.string().optional(),
    department: z.string().optional()
  }),
  dataSource: z.enum(['baan', 'coupa', 'combined']),
  executionTime: z.number(),
  strategy: z.string(),
  temporalContext: z.any().optional()
})

// Type inference from schemas
type RetrievalInput = z.infer<typeof RetrievalInputSchema>
type RetrievalOutput = z.infer<typeof RetrievalOutputSchema>

// AGGREGATION Tool - For GROUP BY summaries (supplier totals, cost center rollups)
export const aggregationTool = createTool({
  id: 'AGGREGATION',
  description: `Retrieves aggregated summary data using GROUP BY queries. 
  Use for: supplier spending totals, cost center summaries, departmental rollups, overhead rate calculations.
  Returns: Grouped data with SUM, AVG, COUNT aggregations`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    
    // Validate input to prevent crashes
    if (!input || typeof input !== 'object') {
      console.error('[AGGREGATION Tool] Invalid input:', input)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location: 'Asheville NC' },
        dataSource: 'combined' as const,
        executionTime: 0,
        strategy: 'AGGREGATION'
      }
    }
    
    const { query, location = 'Asheville NC', timeframe, department, costCenter } = input
    const startTime = Date.now()
    
    // Validate query parameter
    if (!query || typeof query !== 'string') {
      console.error('[AGGREGATION Tool] Invalid query parameter:', query)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'AGGREGATION'
      }
    }
    
    // Intelligent limit and entity extraction
    const maxRecords = determineRecordLimit(query)
    const supplierName = extractSupplierName(query)
    const commodityName = extractCommodityName(query)
    const hfmEntity = extractHFMEntity(query)
    
    // Generate cache key based on query parameters
    const cacheKeyData = {
      query: query.toLowerCase().trim(),
      location,
      timeframe,
      department,
      costCenter,
      supplier: supplierName,
      commodity: commodityName,
      entity: hfmEntity
    }
    const cacheKey = `agg:${hashString(JSON.stringify(cacheKeyData))}`
    
    // Check cache first
    const cachedResult = sqlQueryCache.get(cacheKey)
    if (cachedResult) {
      console.log(`[AGGREGATION] Cache hit! Returning cached results for query: "${query}"`)
      return {
        ...cachedResult,
        executionTime: Date.now() - startTime // Update execution time to reflect cache lookup
      }
    }
    
    console.log(`[AGGREGATION] Query: "${query}" | Limit: ${maxRecords} | Supplier: ${supplierName} | Commodity: ${commodityName} | Entity: ${hfmEntity}`)
    
    const client = await Database.getClient()
    
    try {
      // Generate aggregation SQL based on query intent
      let sql = ''
      let params: any[] = []
      let dataSource: 'baan' | 'coupa' | 'combined' = 'combined'
      
      const queryLower = query.toLowerCase()
      const { filter: parsedTimeframe, context: temporalContext } = parseTimeframe(query, timeframe)
      const costCenterCodes = costCenter ? [costCenter] : getDepartmentCostCenterCode(department)
      
      // Detect metrics keywords
      const isMetricsQuery = queryLower.includes('yoy growth') || queryLower.includes('year-over-year') ||
                           queryLower.includes('budget variance') || queryLower.includes('variance') ||
                           queryLower.includes('concentration') || queryLower.includes('volatility') ||
                           queryLower.includes('seasonality') || queryLower.includes('mom growth') ||
                           queryLower.includes('month-over-month') || queryLower.includes('recurring po') ||
                           queryLower.includes('commodity alignment') || queryLower.includes('alignment')
      
      // Detect cross-dimensional analysis needs
      // CRITICAL FIX: Distinguish "by category" from "cost center" queries
      const isByCategoryQuery = queryLower.includes('by category') || queryLower.includes('spending by category') || queryLower.includes('spend by category') || (queryLower.includes('category') && (queryLower.includes('breakdown') || queryLower.includes('by') || queryLower.includes('spending') || queryLower.includes('show')))
      const needsCommodity = queryLower.includes('commodity') || queryLower.includes('category') || isByCategoryQuery
      const needsCostCenter = (queryLower.includes('cost center') || queryLower.includes('department')) && !isByCategoryQuery
      const needsSupplier = queryLower.includes('supplier') || queryLower.includes('vendor')
      const needsPeriod = queryLower.includes('quarter') || queryLower.includes('month') || queryLower.includes('trend') || queryLower.includes('time')
      
      // SPECIAL QUERY TYPES: Consolidation and Dependency Detection (highest priority)
      if (isConsolidationQuery(query)) {
        // Supplier consolidation opportunities - find commodities with multiple suppliers
        dataSource = 'baan'
        const commodityFilter = commodityName ? `commodity ILIKE '%${commodityName}%'` : '1=1'
        
        sql = `
          SELECT 
            commodity,
            COUNT(DISTINCT supplier) as supplier_count,
            SUM(reporting_total) as total_spend,
            STRING_AGG(DISTINCT supplier, ', ' ORDER BY supplier) as suppliers,
            ROUND(AVG(reporting_total), 2) as avg_transaction
          FROM baanspending
          WHERE ${commodityFilter}
          ${parsedTimeframe ? `AND ${parsedTimeframe.replace('fiscal_day', 'invoice_created_date')}` : ''}
          GROUP BY commodity
          HAVING COUNT(DISTINCT supplier) > 1
          ORDER BY supplier_count DESC, total_spend DESC
          LIMIT ${maxRecords}
        `
        params = []
        
        // Execute consolidation query and return early
        console.log(`[AGGREGATION-CONSOLIDATION] SQL: ${sql}`)
        const result = await client.query(sql, params)
        client.release()
        
        const consolidationResult = {
          data: result.rows,
          sql,
          strategy: 'CONSOLIDATION_ANALYSIS',
          confidence: 0.95,
          dataSource,
          executionTime: Date.now() - startTime,
          rowCount: result.rows.length,
          appliedFilters: { location },
          temporalContext
        }
        
        // Cache the consolidation result
        sqlQueryCache.set(cacheKey, consolidationResult)
        
        return consolidationResult
      } else if (isDependencyQuery(query)) {
        // Single-source supplier dependencies - suppliers with >80% concentration
        dataSource = 'baan'
        
        sql = `
          WITH supplier_concentration AS (
            SELECT 
              supplier,
              commodity,
              COUNT(*) as txn_count,
              SUM(reporting_total) as commodity_spend,
              SUM(SUM(reporting_total)) OVER (PARTITION BY supplier) as total_supplier_spend,
              ROUND(100.0 * SUM(reporting_total) / 
                SUM(SUM(reporting_total)) OVER (PARTITION BY supplier), 2) as concentration_pct
            FROM baanspending
            ${parsedTimeframe ? `WHERE ${parsedTimeframe.replace('fiscal_day', 'invoice_created_date')}` : ''}
            GROUP BY supplier, commodity
          )
          SELECT 
            supplier,
            commodity,
            concentration_pct,
            commodity_spend,
            total_supplier_spend,
            txn_count
          FROM supplier_concentration
          WHERE concentration_pct > 80
          ORDER BY concentration_pct DESC, total_supplier_spend DESC
          LIMIT ${maxRecords}
        `
        params = []
        
        // Execute dependency query and return early
        console.log(`[AGGREGATION-DEPENDENCY] SQL: ${sql}`)
        const result = await client.query(sql, params)
        client.release()
        
        const dependencyResult = {
          data: result.rows,
          sql,
          strategy: 'DEPENDENCY_ANALYSIS',
          confidence: 0.95,
          dataSource,
          executionTime: Date.now() - startTime,
          rowCount: result.rows.length,
          appliedFilters: { location },
          temporalContext
        }
        
        // Cache the dependency result
        sqlQueryCache.set(cacheKey, dependencyResult)
        
        return dependencyResult
      }
      // PROCUREMENT TO PAY ROUTING: Check for P2P queries first (highest priority)
      const needsP2P = queryLower.includes('procure-to-pay') || queryLower.includes('p2p') || 
                       queryLower.includes('match rate') || queryLower.includes('unmatched') ||
                       queryLower.includes('invoice to payment') || queryLower.includes('cycle time') ||
                       queryLower.includes('payment delay') || queryLower.includes('match confidence')
      
      // METRICS TABLES ROUTING: Check priority order to route to correct metrics table
      // BUG-022 FIX: Prioritize explicit dimensional breakdowns over metrics tables
      // If query asks for specific dimensional breakdown (e.g., "suppliers by quarter"), use detailed GROUP BY instead of metrics
      // Expanded to catch more patterns: "by quarter", "per quarter", "quarterly breakdown", "monthly analysis", etc.
      const hasExplicitDimensionalBreakdown = (needsSupplier && needsPeriod) || 
                                              (needsCommodity && needsPeriod) ||
                                              (queryLower.includes('break down') || queryLower.includes('breakdown')) && needsPeriod ||
                                              // Additional patterns: "by/per quarter|month", "quarterly|monthly breakdown/analysis/spend"
                                              queryLower.match(/\b(by|per)\s+(quarter|month|year|week)/) !== null ||
                                              queryLower.match(/(quarterly|monthly|yearly|weekly)\s+(breakdown|analysis|spend|spending|total)/) !== null
      
      // Priority 1: temporal_spend_trends for time-series metrics
      // Enhanced: Check temporal context to detect year comparisons like "2024 vs 2023"
      // EXCLUDE queries that explicitly ask for dimensional breakdown (e.g., "suppliers by quarter")
      const needsTimeSeries = !hasExplicitDimensionalBreakdown && (queryLower.includes('yoy') || queryLower.includes('mom') || queryLower.includes('growth') || queryLower.includes('volatility') || queryLower.includes('seasonality') || temporalContext.isTemporalQuery && (temporalContext.comparisonType === 'yoy' || temporalContext.comparisonType === 'comparison'))
      
      // Priority 2: cost_center_efficiency_metrics for cost center/alignment metrics  
      const needsCostCenterMetrics = queryLower.includes('commodity alignment') || queryLower.includes('budget variance') || (needsCostCenter && !needsTimeSeries)
      
      // Priority 3: supplier_performance_metrics for supplier-level metrics
      const needsSupplierMetrics = queryLower.includes('recurring') || queryLower.includes('concentration') || queryLower.includes('invoice aging')
      
      if (needsP2P) {
        // Route to procurement_to_pay for P2P cycle analysis, match rates, unmatched transactions
        dataSource = 'combined'
        
        // Extract entities for filtering
        const supplierName = extractSupplierName(query)
        const commodityName = extractCommodityName(query)
        
        // Check if this is a match rate aggregation query
        const isMatchRateQuery = queryLower.includes('match rate') || queryLower.includes('p2p rate') || 
                                  (queryLower.includes('p2p') && (queryLower.includes('total') || queryLower.includes('overall')))
        
        if (isMatchRateQuery) {
          // Aggregated match rate query
          const whereFilters = []
          const additionalParams: string[] = []
          let paramIndex = 0
          
          if (supplierName) {
            paramIndex++
            whereFilters.push(`baan_supplier ILIKE $${paramIndex}`)
            additionalParams.push(`%${supplierName}%`)
          }
          if (commodityName) {
            paramIndex++
            whereFilters.push(`baan_commodity ILIKE $${paramIndex}`)
            additionalParams.push(`%${commodityName}%`)
          }
          
          sql = `
            SELECT 
              COUNT(*) as total_records,
              SUM(CASE WHEN is_matched = true THEN 1 ELSE 0 END) as matched_records,
              SUM(CASE WHEN is_matched = false THEN 1 ELSE 0 END) as unmatched_records,
              ROUND(100.0 * SUM(CASE WHEN is_matched = true THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) as match_rate_percentage,
              SUM(CASE WHEN is_matched = true THEN baan_reporting_total ELSE 0 END) as total_matched_spend,
              SUM(CASE WHEN is_matched = false THEN baan_reporting_total ELSE 0 END) as total_unmatched_spend
            FROM procurement_to_pay
            ${whereFilters.length > 0 ? `WHERE ${whereFilters.join(' AND ')}` : ''}
          `
          params = additionalParams.length > 0 ? additionalParams : []
        } else {
          // Detail query for P2P transactions
          const whereFilters = []
          const additionalParams = []
          let paramIndex = 1 // Start after location
          
          if (supplierName) {
            paramIndex++
            whereFilters.push(`baan_supplier ILIKE $${paramIndex}`)
            additionalParams.push(`%${supplierName}%`)
          }
          if (commodityName) {
            paramIndex++
            whereFilters.push(`baan_commodity ILIKE $${paramIndex}`)
            additionalParams.push(`%${commodityName}%`)
          }
          
          // Unmatched transactions query
          if (queryLower.includes('unmatched')) {
            whereFilters.push(`is_matched = false`)
          }
          // Low match confidence
          else if (queryLower.includes('match confidence') || queryLower.includes('low confidence')) {
            whereFilters.push(`match_confidence < 0.7`)
          }
          
          const limitParamIndex = paramIndex + 1
          
          sql = `
            SELECT 
              baan_supplier,
              baan_commodity,
              baan_invoice_created_date,
              baan_reporting_total,
              coupa_fiscal_day,
              coupa_amount,
              coupa_cost_center,
              is_matched,
              match_type,
              match_confidence,
              date_diff_days,
              supplier_similarity
            FROM procurement_to_pay
            WHERE 1=1
            ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
            ORDER BY ${queryLower.includes('cycle time') ? 'date_diff_days DESC' : 'baan_invoice_created_date DESC'}
            LIMIT $${limitParamIndex}
          `
          params = [maxRecords, ...additionalParams]
        }
      } else if (needsTimeSeries) {
        // Check if temporal context needs YoY aggregation
        if (TemporalQueryEnhancer.needsYoYAggregation(temporalContext)) {
          // Use TemporalQueryEnhancer for YoY comparison queries
          // Determine dimension based on query keywords
          const dimension = queryLower.includes('supplier') ? 'supplier' :
                          queryLower.includes('cost center') || queryLower.includes('cost_center') ? 'cost_center' :
                          queryLower.includes('entity') ? 'hfm_entity' :
                          queryLower.includes('commodity') ? 'commodity' : 'supplier'
          
          dataSource = dimension === 'cost_center' || dimension === 'hfm_entity' ? 'coupa' : 'combined'
          sql = TemporalQueryEnhancer.generateYoYSQLTemplate(dimension, temporalContext)
          params = []
        } else {
          // Route to temporal_spend_trends for time-series metrics (MoM, seasonality, volatility)
          dataSource = 'combined'
          sql = `
            SELECT 
              fiscal_year_month,
              hfm_entity,
              commodity,
              total_spend,
              transaction_count,
              mom_growth,
              seasonality_score,
              top_supplier,
              spend_volatility
            FROM temporal_spend_trends
            WHERE 1=1
            ${queryLower.includes('service') || queryLower.includes('svc') ? `AND hfm_entity LIKE '%SVC%'` : ''}
            ${queryLower.includes('overhead') || queryLower.includes('manufacturing') ? `AND commodity LIKE '%Overhead%'` : ''}
            ${queryLower.includes('q1') ? `AND (fiscal_year_month LIKE '%-01' OR fiscal_year_month LIKE '%-02' OR fiscal_year_month LIKE '%-03')` : ''}
            ${queryLower.includes('prototypes') || queryLower.includes('r&d prototype') ? `AND (commodity LIKE '%R&D%' OR commodity LIKE '%Prototype%')` : ''}
            ORDER BY fiscal_year_month DESC
            LIMIT $1
          `
          params = [maxRecords]
        }
      }
      // NEW: Department/Cost Center Spend Total Queries → procurement_to_pay with text matching
      else if (department || (queryLower.includes('department') && (queryLower.includes('total') || queryLower.includes('spend')))) {
        // Route to procurement_to_pay for department spend total queries
        dataSource = 'combined'
        
        // Extract department name from query or use provided department parameter
        const departmentName = extractDepartment(query) || department
        const departmentPattern = getDepartmentCostCenterPattern(departmentName)
        
        // Build WHERE filters
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 0
        
        // Add year filter if temporal context exists
        if (parsedTimeframe) {
          paramIndex++
          whereFilters.push(`${parsedTimeframe.replaceAll('fiscal_day', 'coupa_fiscal_day')}`)
        }
        
        // Add department filter using ILIKE text matching
        if (departmentPattern) {
          paramIndex++
          whereFilters.push(`coupa_cost_center ILIKE $${paramIndex}`)
          additionalParams.push(departmentPattern)
        }
        
        const limitParamIndex = paramIndex + 1
        
        sql = `
          SELECT 
            coupa_cost_center,
            COUNT(*) as transaction_count,
            SUM(coupa_amount) as total_spend,
            AVG(coupa_amount) as avg_transaction,
            MIN(coupa_fiscal_day) as first_transaction,
            MAX(coupa_fiscal_day) as last_transaction
          FROM procurement_to_pay
          WHERE coupa_amount IS NOT NULL
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          GROUP BY coupa_cost_center
          ORDER BY total_spend DESC
          LIMIT $${limitParamIndex}
        `
        params = [...additionalParams, maxRecords]
        
        console.log(`[AGGREGATION-DEPARTMENT] Routing to procurement_to_pay with department pattern: ${departmentPattern}`)
      } else if (needsCostCenterMetrics || queryLower.includes('maintenance') || queryLower.includes('service setup') || queryLower.includes('production') || queryLower.includes('asheville')) {
        // Route to cost_center_efficiency_metrics for cost center metrics or commodity alignment
        dataSource = 'coupa'
        
        // Extract HFM entity for filtering
        const hfmEntityName = extractHFMEntity(query)
        
        // Check if query uses category terms (Production, Maintenance, etc.)
        const categoryFilters = []
        if (queryLower.includes('production') || queryLower.includes('plant admin') || queryLower.includes('moh')) {
          categoryFilters.push(`cost_center LIKE '%Plant Administration%' OR cost_center LIKE '%MOH%' OR cost_center LIKE '%Production%'`)
        }
        if (queryLower.includes('maintenance') || queryLower.includes('avl')) {
          categoryFilters.push(`cost_center LIKE '%Maintenance%'`)
        }
        if (queryLower.includes('r&d') && !queryLower.includes('prototype')) {
          categoryFilters.push(`cost_center LIKE '%R&D%'`)
        }
        
        const categoryFilter = categoryFilters.length > 0 
          ? `AND (${categoryFilters.join(' OR ')})` 
          : ''
        
        // Build WHERE filters with entity filtering
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 0
        
        if (hfmEntityName) {
          paramIndex++
          whereFilters.push(`hfm_entity ILIKE $${paramIndex}`)
          additionalParams.push(`%${hfmEntityName}%`)
        }
        
        const limitParamIndex = paramIndex + 1
        
        sql = `
          SELECT 
            cost_center,
            fim_account,
            hfm_cost_group,
            hfm_entity,
            total_spend,
            transaction_count,
            spend_per_transaction,
            budget_variance,
            yoy_spend_growth,
            commodity_alignment
          FROM cost_center_efficiency_metrics
          WHERE 1=1
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          ${categoryFilter}
          ${queryLower.includes('service setup') || (queryLower.includes('service') && queryLower.includes('alignment')) ? `AND fim_account LIKE '%Service%'` : ''}
          ORDER BY total_spend DESC
          LIMIT $${limitParamIndex}
        `
        params = [...additionalParams, maxRecords]
      } else if ((needsSupplier && !queryLower.includes('cost center')) || queryLower.includes('industrial gases') || queryLower.includes('mro') || queryLower.includes('waste') || needsSupplierMetrics) {
        // NOTE: Removed needsCommodity from this condition - pure category queries should fall through to line 964
        
        // Extract entities for smart routing
        const supplierName = extractSupplierName(query)
        const commodityName = extractCommodityName(query)
        const hfmCostGroup = extractHFMCostGroup(query)
        
        // Smart routing: HFM Cost Group → Coupa, Commodity → Baan
        if (hfmCostGroup && !commodityName) {
          // Route to Coupa for HFM Cost Group queries
          dataSource = 'coupa'
          
          sql = `
            SELECT 
              cost_center,
              fim_account,
              hfm_cost_group,
              total_spend,
              transaction_count,
              spend_per_transaction,
              budget_variance,
              yoy_spend_growth,
              commodity_alignment
            FROM cost_center_efficiency_metrics
            WHERE hfm_cost_group = $1
            ORDER BY total_spend DESC
            LIMIT $2
          `
          params = [hfmCostGroup, maxRecords]
        } else {
          // Route to Baan for commodity/supplier queries
          dataSource = 'baan'
          
          // Build WHERE filters with parameterization
          const whereFilters = []
          const additionalParams = []
          let paramIndex = 0
          
          if (supplierName) {
            paramIndex++
            whereFilters.push(`supplier ILIKE $${paramIndex}`)
            additionalParams.push(`%${supplierName}%`)
          }
          if (commodityName) {
            paramIndex++
            whereFilters.push(`commodity ILIKE $${paramIndex}`)
            additionalParams.push(`%${commodityName}%`)
          }
          
          // Fallback to keyword-based commodity filters if no entities extracted
          if (whereFilters.length === 0) {
            const commodityFilters = []
            if (queryLower.includes('industrial gases')) commodityFilters.push(`commodity = 'Industrial Gases'`)
            if (queryLower.includes('mro')) commodityFilters.push(`commodity LIKE '%MRO%'`)
            if (queryLower.includes('professional services') || queryLower.includes('professional svc')) commodityFilters.push(`commodity LIKE '%Professional Services%'`)
            if (queryLower.includes('waste management') || queryLower.includes('waste')) commodityFilters.push(`commodity LIKE '%Waste%'`)
            if (queryLower.includes('consultants')) commodityFilters.push(`commodity LIKE '%Consultant%'`)
            
            if (commodityFilters.length > 0) {
              whereFilters.push(`(${commodityFilters.join(' OR ')})`)
            }
          }
          
          const limitParamIndex = paramIndex + 1
          
          sql = `
            SELECT 
              supplier,
              commodity,
              total_spend,
              transaction_count,
              avg_spend_per_transaction,
              invoice_aging_days,
              yoy_spend_growth,
              supplier_concentration,
              recurring_po_rate
            FROM supplier_performance_metrics
            WHERE 1=1
            ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
            ORDER BY total_spend DESC
            LIMIT $${limitParamIndex}
          `
          params = [...additionalParams, maxRecords]
        }
      }
      // Check if query mentions suppliers or procurement (fallback to raw transactions)
      else if (queryLower.includes('supplier') || queryLower.includes('procurement') || queryLower.includes('vendor')) {
        dataSource = 'baan'
        
        // Build multi-dimensional GROUP BY for Baan
        const groupByFields = ['supplier']
        const selectFields = ['supplier']
        
        if (needsCommodity) {
          groupByFields.push('commodity')
          selectFields.push('commodity')
        }
        if (needsCostCenter) {
          groupByFields.push('chart_of_accounts')
          selectFields.push('chart_of_accounts as cost_center')
        }
        if (needsPeriod) {
          groupByFields.push('quarter_year')
          selectFields.push('quarter_year')
        }
        
        // Build WHERE filters for specific entities (with safe parameterization)
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 1 // Start at 1 for location
        
        if (supplierName) {
          paramIndex++
          whereFilters.push(`supplier ILIKE $${paramIndex}`)
          additionalParams.push(`%${supplierName}%`)
        }
        if (commodityName) {
          paramIndex++
          whereFilters.push(`commodity ILIKE $${paramIndex}`)
          additionalParams.push(`%${commodityName}%`)
        }
        // Note: hfm_entity does not exist in baanspending table - skip this filter for Baan data
        
        const limitParamIndex = paramIndex + 1
        
        sql = `
          SELECT 
            ${selectFields.join(', ')},
            COUNT(*) as transaction_count,
            SUM(reporting_total) as total_spend,
            AVG(reporting_total) as avg_transaction,
            MAX(invoice_created_date) as last_transaction_date
          FROM baanspending
          WHERE location = $1
          ${parsedTimeframe ? `AND ${parsedTimeframe.replaceAll('fiscal_day', 'invoice_created_date')}` : 'AND invoice_created_date >= CURRENT_DATE - INTERVAL \'1 year\''}
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          GROUP BY ${groupByFields.join(', ')}
          ORDER BY total_spend DESC
          LIMIT $${limitParamIndex}
        `
        params = [location, ...additionalParams, maxRecords]
      } else if (queryLower.includes('commodity') || queryLower.includes('category')) {
        // Commodity-based queries on Baan with multi-dimensional support
        dataSource = 'baan'
        
        const groupByFields = ['commodity']
        const selectFields = ['commodity']
        
        if (needsSupplier) {
          groupByFields.push('supplier')
          selectFields.push('supplier')
        }
        if (needsCostCenter) {
          groupByFields.push('chart_of_accounts')
          selectFields.push('chart_of_accounts as cost_center')
        }
        if (needsPeriod) {
          groupByFields.push('quarter_year')
          selectFields.push('quarter_year')
        }
        
        // Build WHERE filters for specific entities (with safe parameterization)
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 1 // Start at 1 for location
        
        if (supplierName) {
          paramIndex++
          whereFilters.push(`supplier ILIKE $${paramIndex}`)
          additionalParams.push(`%${supplierName}%`)
        }
        if (commodityName) {
          paramIndex++
          whereFilters.push(`commodity ILIKE $${paramIndex}`)
          additionalParams.push(`%${commodityName}%`)
        }
        // Note: hfm_entity does not exist in baanspending table - skip this filter for Baan data
        
        const limitParamIndex = paramIndex + 1
        
        // Fix timeframe filter to use Baan column name
        const timeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe.replaceAll('fiscal_day', 'invoice_created_date')}` 
          : 'AND invoice_created_date >= CURRENT_DATE - INTERVAL \'1 year\''
        
        sql = `
          SELECT 
            ${selectFields.join(', ')},
            COUNT(*) as transaction_count,
            SUM(reporting_total) as total_spend,
            AVG(reporting_total) as avg_transaction,
            MAX(invoice_created_date) as last_transaction_date
          FROM baanspending
          WHERE location = $1
          AND commodity IS NOT NULL
          ${timeFilter}
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          GROUP BY ${groupByFields.join(', ')}
          ORDER BY total_spend DESC
          LIMIT $${limitParamIndex}
        `
        params = [location, ...additionalParams, maxRecords]
      } else if (queryLower.includes('cost center') || queryLower.includes('overhead') || queryLower.includes('department')) {
        dataSource = 'coupa'
        
        // Extract cost center entities
        const extractedCostCenters = extractCostCenter(query)
        const finalCostCenters = extractedCostCenters.length > 0 ? extractedCostCenters : costCenterCodes
        
        const timeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe}` 
          : 'AND fiscal_day >= CURRENT_DATE - INTERVAL \'1 year\''
        
        // Build multi-dimensional GROUP BY for Coupa
        const groupByFields = ['cost_center_code', 'cost_center', 'account']
        const selectFields = ['cost_center_code', 'cost_center', 'account']
        
        if (needsPeriod) {
          groupByFields.push('fiscal_year_month')
          selectFields.push('fiscal_year_month')
        }
        
        // Build parameterized cost center filter
        let paramIndex = 1
        const costCenterFilter = finalCostCenters.length > 0 
          ? `AND cost_center_code = ANY($${paramIndex + 1})` 
          : ''
        
        const limitParamIndex = finalCostCenters.length > 0 ? 3 : 2
        
        sql = `
          SELECT 
            ${selectFields.join(', ')},
            COUNT(*) as transaction_count,
            SUM(amount) as total_amount,
            AVG(amount) as avg_amount,
            MAX(fiscal_day) as last_transaction_date
          FROM coupaspending
          WHERE location = $1
          ${costCenterFilter}
          ${timeFilter}
          GROUP BY ${groupByFields.join(', ')}
          ORDER BY total_amount DESC
          LIMIT $${limitParamIndex}
        `
        params = finalCostCenters.length > 0 
          ? [location, finalCostCenters, maxRecords]
          : [location, maxRecords]
      } else {
        // Default combined aggregation
        dataSource = 'combined'
        
        // Detect granularity from query for temporal breakdowns
        const isMonthly = queryLower.match(/\b(month|monthly)\b/) !== null
        const isQuarterly = queryLower.match(/\b(quarter|quarterly|q1|q2|q3|q4)\b/) !== null
        const isYearly = queryLower.match(/\b(year|yearly|annual)\b/) !== null
        
        // Build temporal GROUP BY and SELECT fields if period breakdown is requested
        let baanTemporalField = ''
        let baanTemporalSelect = ''
        let coupaTemporalField = ''
        let coupaTemporalSelect = ''
        let orderByClause = 'ORDER BY total_amount DESC'
        
        if (needsPeriod) {
          if (isMonthly) {
            // Monthly breakdown
            baanTemporalField = `, EXTRACT(YEAR FROM invoice_created_date) || '-' || LPAD(EXTRACT(MONTH FROM invoice_created_date)::text, 2, '0')`
            baanTemporalSelect = `, EXTRACT(YEAR FROM invoice_created_date) || '-' || LPAD(EXTRACT(MONTH FROM invoice_created_date)::text, 2, '0') as period`
            coupaTemporalField = ', fiscal_year_month'
            coupaTemporalSelect = ', fiscal_year_month as period'
            orderByClause = 'ORDER BY period ASC, total_amount DESC'
          } else if (isQuarterly) {
            // Quarterly breakdown
            baanTemporalField = ', quarter_year'
            baanTemporalSelect = ', quarter_year as period'
            coupaTemporalField = `, EXTRACT(YEAR FROM fiscal_day) || '-Q' || EXTRACT(QUARTER FROM fiscal_day)`
            coupaTemporalSelect = `, EXTRACT(YEAR FROM fiscal_day) || '-Q' || EXTRACT(QUARTER FROM fiscal_day) as period`
            orderByClause = 'ORDER BY period ASC, total_amount DESC'
          } else if (isYearly) {
            // Yearly breakdown
            baanTemporalField = ', year'
            baanTemporalSelect = ', year as period'
            coupaTemporalField = ', fiscal_year_number'
            coupaTemporalSelect = ', fiscal_year_number as period'
            orderByClause = 'ORDER BY period ASC, total_amount DESC'
          } else {
            // Default to monthly if period is requested but granularity unclear
            baanTemporalField = `, EXTRACT(YEAR FROM invoice_created_date) || '-' || LPAD(EXTRACT(MONTH FROM invoice_created_date)::text, 2, '0')`
            baanTemporalSelect = `, EXTRACT(YEAR FROM invoice_created_date) || '-' || LPAD(EXTRACT(MONTH FROM invoice_created_date)::text, 2, '0') as period`
            coupaTemporalField = ', fiscal_year_month'
            coupaTemporalSelect = ', fiscal_year_month as period'
            orderByClause = 'ORDER BY period ASC, total_amount DESC'
          }
        }
        
        // Apply timeframe filter
        const baanTimeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe.replaceAll('fiscal_day', 'invoice_created_date')}` 
          : 'AND invoice_created_date >= CURRENT_DATE - INTERVAL \'1 year\''
        const coupaTimeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe}` 
          : 'AND fiscal_day >= CURRENT_DATE - INTERVAL \'1 year\''
        
        sql = `
          SELECT 
            'baan' as source,
            supplier as entity${baanTemporalSelect},
            SUM(reporting_total) as total_amount,
            COUNT(*) as transaction_count
          FROM baanspending
          WHERE location = $1
          ${baanTimeFilter}
          GROUP BY supplier${baanTemporalField}
          UNION ALL
          SELECT 
            'coupa' as source,
            cost_center as entity${coupaTemporalSelect},
            SUM(amount) as total_amount,
            COUNT(*) as transaction_count
          FROM coupaspending
          WHERE location = $1
          ${coupaTimeFilter}
          GROUP BY cost_center${coupaTemporalField}
          ${orderByClause}
          LIMIT $2
        `
        params = [location, maxRecords]
      }
      
      const result = await client.query(sql, params)
      const executionTime = Date.now() - startTime
      
      // Enhanced logging with entity extraction and filter details
      const filterDetails = []
      if (supplierName) filterDetails.push(`Supplier: ${supplierName}`)
      if (commodityName) filterDetails.push(`Commodity: ${commodityName}`)
      if (hfmEntity) filterDetails.push(`HFM Entity: ${hfmEntity}`)
      if (parsedTimeframe) filterDetails.push(`Timeframe: ${parsedTimeframe}`)
      
      console.log(`[AGGREGATION Tool] Retrieved ${result.rows.length} records in ${executionTime}ms | Filters: ${filterDetails.length > 0 ? filterDetails.join(', ') : 'None'} | Source: ${dataSource}`)
      
      // Fetch raw transactions when a specific supplier or commodity is queried
      let rawTransactions: any[] = [];
      let rawTransactionsSql = '';
      if (supplierName || commodityName) {
        const rawResult = await fetchRawTransactions({
          supplierName,
          commodityName,
          location,
          limit: 25,
          timeframe: parsedTimeframe
        });
        rawTransactions = rawResult.data;
        rawTransactionsSql = rawResult.sql;
        console.log(`[AGGREGATION Tool] Also fetched ${rawTransactions.length} raw transaction records for evidence`);
      }
      
      const queryResult = {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: result.rows.length > 0 ? 0.9 : 0.3,
        appliedFilters: {
          location,
          timeframe,
          costCenter: costCenterCodes.join(',') || costCenter,
          department
        },
        dataSource,
        executionTime,
        strategy: 'AGGREGATION',
        temporalContext,
        // Include raw transactions for specific supplier/commodity queries
        rawTransactions: rawTransactions.length > 0 ? rawTransactions : undefined,
        rawTransactionsSql: rawTransactionsSql || undefined,
        hasRawTransactions: rawTransactions.length > 0
      }
      
      // Cache the result for future queries
      sqlQueryCache.set(cacheKey, queryResult)
      
      return queryResult
    } catch (error: any) {
      console.error('[AGGREGATION Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'AGGREGATION',
        temporalContext: TemporalQueryEnhancer.detectTemporalContext(query)
      }
    } finally {
      client.release()
    }
  }
})

// SEMANTIC_SEARCH Tool - For pgvector similarity search
export const semanticSearchTool = createTool({
  id: 'SEMANTIC_SEARCH',
  description: `Performs semantic vector similarity search using pgvector embeddings.
  Use for: fuzzy matching, finding similar records, exploratory queries, concept-based search.
  Returns: Records ranked by semantic similarity`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    
    // Validate input
    if (!input || typeof input !== 'object') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location: 'Asheville NC' },
        dataSource: 'combined' as const,
        executionTime: 0,
        strategy: 'SEMANTIC_SEARCH'
      }
    }
    
    const { query, location = 'Asheville NC' } = input
    const maxRecords = determineRecordLimit(query)
    const startTime = Date.now()
    
    if (!query || typeof query !== 'string') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'SEMANTIC_SEARCH'
      }
    }
    
    // Extract entities for precise filtering
    const supplierName = extractSupplierName(query)
    const commodityName = extractCommodityName(query)
    const hfmEntity = extractHFMEntity(query)
    
    const client = await Database.getClient()
    
    try {
      // Build WHERE filters with parameterization
      const whereFilters = []
      const params = [location]
      let paramIndex = 1
      
      if (supplierName) {
        paramIndex++
        whereFilters.push(`supplier ILIKE $${paramIndex}`)
        params.push(`%${supplierName}%`)
      }
      if (commodityName) {
        paramIndex++
        whereFilters.push(`commodity ILIKE $${paramIndex}`)
        params.push(`%${commodityName}%`)
      }
      if (hfmEntity) {
        paramIndex++
        whereFilters.push(`hfm_entity = $${paramIndex}`)
        params.push(hfmEntity)
      }
      
      // If no specific entities, use general text search
      if (whereFilters.length === 0) {
        paramIndex++
        whereFilters.push(`(supplier ILIKE $${paramIndex} OR commodity ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`)
        params.push(`%${query}%`)
      }
      
      const limitParamIndex = paramIndex + 1
      params.push(String(maxRecords))
      
      const sql = `
        SELECT 
          id,
          supplier,
          commodity,
          description,
          reporting_total,
          invoice_created_date,
          quarter_year
        FROM baanspending
        WHERE location = $1
        AND ${whereFilters.join(' AND ')}
        ORDER BY invoice_created_date DESC
        LIMIT $${limitParamIndex}
      `
      
      const result = await client.query(sql, params)
      const executionTime = Date.now() - startTime
      
      console.log(`[SEMANTIC_SEARCH Tool] Retrieved ${result.rows.length} records in ${executionTime}ms`)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: result.rows.length > 0 ? 0.7 : 0.2,
        appliedFilters: { location },
        dataSource: 'baan' as const,
        executionTime,
        strategy: 'SEMANTIC_SEARCH'
      }
    } catch (error: any) {
      console.error('[SEMANTIC_SEARCH Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'SEMANTIC_SEARCH'
      }
    } finally {
      client.release()
    }
  }
})

// TRENDING Tool - For time-series analysis
export const trendingTool = createTool({
  id: 'TRENDING',
  description: `Analyzes trends over time using time-series queries with fiscal_period grouping.
  Use for: YoY comparisons, quarterly trends, spending patterns over time, variance analysis.
  Returns: Time-grouped data with period-over-period calculations`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    
    // Validate input
    if (!input || typeof input !== 'object') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location: 'Asheville NC' },
        dataSource: 'combined' as const,
        executionTime: 0,
        strategy: 'TRENDING'
      }
    }
    
    const { query, location = 'Asheville NC', department, costCenter } = input
    const maxRecords = determineRecordLimit(query)
    const startTime = Date.now()
    
    if (!query || typeof query !== 'string') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'TRENDING'
      }
    }
    
    const client = await Database.getClient()
    
    try {
      let sql = ''
      let params: any[] = []
      let dataSource: 'baan' | 'coupa' | 'combined' = 'combined'
      const queryLower = query.toLowerCase()
      const costCenterCodes = costCenter ? [costCenter] : getDepartmentCostCenterCode(department)
      
      // Extract supplier name first to determine data source
      const supplierName = extractSupplierName(query)
      
      // Trend analysis on Baan procurement (if supplier name found OR query mentions supplier/procurement)
      if (supplierName || queryLower.includes('supplier') || queryLower.includes('procurement')) {
        dataSource = 'baan'
        
        // Build WHERE filters with parameterization
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 1
        
        if (supplierName) {
          paramIndex++
          whereFilters.push(`supplier ILIKE $${paramIndex}`)
          additionalParams.push(`%${supplierName}%`)
        }
        
        const limitParamIndex = paramIndex + 1
        
        sql = `
          SELECT 
            quarter_year,
            DATE_TRUNC('quarter', invoice_created_date) as period,
            COUNT(*) as transaction_count,
            SUM(reporting_total) as total_spend,
            AVG(reporting_total) as avg_spend
          FROM baanspending
          WHERE location = $1
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          AND invoice_created_date >= CURRENT_DATE - INTERVAL '2 years'
          GROUP BY quarter_year, DATE_TRUNC('quarter', invoice_created_date)
          ORDER BY period DESC
          LIMIT $${limitParamIndex}
        `
        params = [location, ...additionalParams, maxRecords]
      } else {
        // Trend analysis on Coupa financials
        dataSource = 'coupa'
        
        // Extract cost center entities
        const extractedCostCenters = extractCostCenter(query)
        const finalCostCenters = extractedCostCenters.length > 0 ? extractedCostCenters : costCenterCodes
        
        // Build parameterized cost center filter
        let paramIndex = 1
        const costCenterFilter = finalCostCenters.length > 0 
          ? `AND cost_center_code = ANY($${paramIndex + 1})` 
          : ''
        
        const limitParamIndex = finalCostCenters.length > 0 ? 3 : 2
        
        sql = `
          SELECT 
            fiscal_year_number,
            fiscal_year_month,
            DATE_TRUNC('month', fiscal_day) as period,
            COUNT(*) as transaction_count,
            SUM(amount) as total_amount,
            AVG(amount) as avg_amount
          FROM coupaspending
          WHERE location = $1
          ${costCenterFilter}
          AND fiscal_day >= CURRENT_DATE - INTERVAL '2 years'
          GROUP BY fiscal_year_number, fiscal_year_month, DATE_TRUNC('month', fiscal_day)
          ORDER BY period DESC
          LIMIT $${limitParamIndex}
        `
        params = finalCostCenters.length > 0 
          ? [location, finalCostCenters, maxRecords]
          : [location, maxRecords]
      }
      
      const result = await client.query(sql, params)
      const executionTime = Date.now() - startTime
      
      console.log(`[TRENDING Tool] Retrieved ${result.rows.length} records in ${executionTime}ms`)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: result.rows.length > 3 ? 0.85 : 0.5,
        appliedFilters: {
          location,
          costCenter: costCenterCodes.join(',') || costCenter,
          department
        },
        dataSource,
        executionTime,
        strategy: 'TRENDING'
      }
    } catch (error: any) {
      console.error('[TRENDING Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'TRENDING'
      }
    } finally {
      client.release()
    }
  }
})

// DETAILED Tool - For granular transaction-level queries
export const detailedTool = createTool({
  id: 'DETAILED',
  description: `Retrieves granular transaction-level records without aggregation.
  Use for: individual transaction details, invoice-level analysis, line-item data, audit trails.
  Returns: Raw transaction records with all fields`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    
    // Validate input
    if (!input || typeof input !== 'object') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location: 'Asheville NC' },
        dataSource: 'combined' as const,
        executionTime: 0,
        strategy: 'DETAILED'
      }
    }
    
    const { query, location = 'Asheville NC', timeframe, department, costCenter } = input
    const maxRecords = determineRecordLimit(query)
    const startTime = Date.now()
    
    if (!query || typeof query !== 'string') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'DETAILED'
      }
    }
    
    const client = await Database.getClient()
    
    try {
      let sql = ''
      let params: any[] = []
      let dataSource: 'baan' | 'coupa' | 'combined' = 'baan'
      const queryLower = query.toLowerCase()
      const { filter: parsedTimeframe, context: temporalContext } = parseTimeframe(query, timeframe)
      const costCenterCodes = costCenter ? [costCenter] : getDepartmentCostCenterCode(department)
      
      // Schema/metadata queries - use information_schema
      const schemaKeywords = ['show tables', 'show all', 'available tables', 'list tables', 'describe', 'schema', 'columns', 'table structure', 'what tables', 'what columns']
      const isSchemaQuery = schemaKeywords.some(keyword => queryLower.includes(keyword))
      
      if (isSchemaQuery) {
        dataSource = 'combined'
        
        // Query information_schema to get table and column information
        sql = `
          SELECT 
            table_name,
            column_name,
            data_type,
            is_nullable,
            column_default
          FROM information_schema.columns
          WHERE table_schema = 'public'
          AND table_name IN ('baanspending', 'coupaspending', 'supplier_performance_metrics', 'procurement_to_pay')
          ORDER BY table_name, ordinal_position
        `
        params = []
        
        const result = await client.query(sql, params)
        const executionTime = Date.now() - startTime
        
        // Group columns by table for better readability
        const tableSchemas: Record<string, any[]> = {}
        result.rows.forEach((row: any) => {
          if (!tableSchemas[row.table_name]) {
            tableSchemas[row.table_name] = []
          }
          tableSchemas[row.table_name].push({
            column: row.column_name,
            type: row.data_type,
            nullable: row.is_nullable === 'YES'
          })
        })
        
        console.log(`[DETAILED Tool] Retrieved schema for ${Object.keys(tableSchemas).length} tables in ${executionTime}ms`)
        
        return {
          sql,
          data: Object.entries(tableSchemas).map(([tableName, columns]) => ({
            table_name: tableName,
            columns: columns,
            column_count: columns.length
          })),
          rowCount: Object.keys(tableSchemas).length,
          confidence: 0.95,
          appliedFilters: { location },
          dataSource,
          executionTime,
          strategy: 'DETAILED'
        }
      }
      
      // Detailed Baan records
      if (queryLower.includes('supplier') || queryLower.includes('invoice') || queryLower.includes('procurement')) {
        dataSource = 'baan'
        
        // Extract entities for precise filtering
        const supplierName = extractSupplierName(query)
        const commodityName = extractCommodityName(query)
        const hfmEntity = extractHFMEntity(query)
        
        const timeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe.replaceAll('fiscal_day', 'invoice_created_date')}` 
          : 'AND invoice_created_date >= CURRENT_DATE - INTERVAL \'6 months\''
        
        // Build WHERE filters with parameterization
        const whereFilters = []
        const additionalParams = []
        let paramIndex = 1
        
        if (supplierName) {
          paramIndex++
          whereFilters.push(`supplier ILIKE $${paramIndex}`)
          additionalParams.push(`%${supplierName}%`)
        }
        if (commodityName) {
          paramIndex++
          whereFilters.push(`commodity ILIKE $${paramIndex}`)
          additionalParams.push(`%${commodityName}%`)
        }
        // Note: hfm_entity does not exist in baanspending table - skip this filter for Baan data
        
        const limitParamIndex = paramIndex + 1
        
        sql = `
          SELECT id, invoice_number, supplier, commodity, description, 
                 reporting_total, invoice_created_date, quarter_year, location
          FROM baanspending
          WHERE location = $1
          ${timeFilter}
          ${whereFilters.length > 0 ? `AND ${whereFilters.join(' AND ')}` : ''}
          ORDER BY invoice_created_date DESC
          LIMIT $${limitParamIndex}
        `
        params = [location, ...additionalParams, maxRecords]
      } else {
        // Detailed Coupa records
        dataSource = 'coupa'
        
        // Extract cost center entities
        const extractedCostCenters = extractCostCenter(query)
        const finalCostCenters = extractedCostCenters.length > 0 ? extractedCostCenters : costCenterCodes
        
        const timeFilter = parsedTimeframe 
          ? `AND ${parsedTimeframe}` 
          : 'AND fiscal_day >= CURRENT_DATE - INTERVAL \'6 months\''
        
        // Build parameterized query
        let paramIndex = 1
        const costCenterFilter = finalCostCenters.length > 0 
          ? `AND cost_center_code = ANY($${paramIndex + 1})` 
          : ''
        
        const limitParamIndex = finalCostCenters.length > 0 ? 3 : 2
        
        sql = `
          SELECT id, supplier, commodity, amount, fiscal_day, 
                 fiscal_year_month, fiscal_year_number, cost_center_code, location
          FROM coupaspending
          WHERE location = $1
          ${costCenterFilter}
          ${timeFilter}
          ORDER BY fiscal_day DESC
          LIMIT $${limitParamIndex}
        `
        params = finalCostCenters.length > 0 
          ? [location, finalCostCenters, maxRecords]
          : [location, maxRecords]
      }
      
      const result = await client.query(sql, params)
      const executionTime = Date.now() - startTime
      
      console.log(`[DETAILED Tool] Retrieved ${result.rows.length} records in ${executionTime}ms`)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: result.rows.length > 0 ? 0.8 : 0.3,
        appliedFilters: {
          location,
          timeframe,
          costCenter: costCenterCodes.join(',') || costCenter,
          department
        },
        dataSource,
        executionTime,
        strategy: 'DETAILED'
      }
    } catch (error: any) {
      console.error('[DETAILED Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'DETAILED'
      }
    } finally {
      client.release()
    }
  }
})

// GRAPH Tool - For entity relationship queries using PostgreSQL
export const graphTool = createTool({
  id: 'GRAPH',
  description: `Queries entity relationships using PostgreSQL entity_relationships table.
  Use for: supplier-commodity connections, supplier networks, account-cost center relationships, 
  "which suppliers provide X", "commodities from Y", "cost center relationships".
  Returns: Graph relationship data with connected entities`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    const { query, location = 'Asheville NC' } = input
    const startTime = Date.now()
    
    // Validate input
    if (!query || typeof query !== 'string') {
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'GRAPH'
      }
    }
    
    // Import dynamically to avoid circular dependencies
    const { PGEntityRelationships } = await import('@/lib/graph/pg-entity-relationships')
    
    try {
      const queryLower = query.toLowerCase()
      let graphResults: any[] = []
      let queryDescription = ''
      let relationships: any[] = []
      
      // Detect relationship query patterns
      
      // Pattern 1: "suppliers providing [commodity]" or "who supplies [commodity]"
      if (queryLower.includes('suppliers providing') || queryLower.includes('who supplies') || 
          queryLower.includes('suppliers for') || queryLower.includes('supplier for')) {
        const commodityName = extractCommodityName(query)
        if (commodityName) {
          relationships = await PGEntityRelationships.findSuppliersForCommodity(commodityName)
          graphResults = relationships.map(r => ({
            entity_type: 'Supplier',
            entity_name: r.entity_from_name,
            relationship: 'PROVIDES',
            related_entity: r.entity_to_name,
            total_amount: r.total_amount,
            frequency: r.frequency,
            relationship_type: 'Supplier→Commodity'
          }))
          queryDescription = `SELECT * FROM entity_relationships WHERE entity_to_name LIKE '%${commodityName}%'`
        }
      }
      
      // Pattern 2: "commodities from [supplier]" or "what does [supplier] supply"
      else if (queryLower.includes('commodities from') || queryLower.includes('what does') ||
               queryLower.includes('commodities for') || queryLower.includes('supplies from')) {
        const supplierName = extractSupplierName(query)
        if (supplierName) {
          relationships = await PGEntityRelationships.findCommoditiesForSupplier(supplierName)
          graphResults = relationships.map(r => ({
            entity_type: 'Commodity',
            entity_name: r.entity_to_name,
            relationship: 'PROVIDED_BY',
            related_entity: r.entity_from_name,
            total_amount: r.total_amount,
            frequency: r.frequency,
            relationship_type: 'Commodity←Supplier'
          }))
          queryDescription = `SELECT * FROM entity_relationships WHERE entity_from_name LIKE '%${supplierName}%'`
        }
      }
      
      // Pattern 3: "cost centers for [account]" or "accounts used by [cost center]"
      else if (queryLower.includes('cost centers for') || queryLower.includes('cost centers using')) {
        const accountMatch = query.match(/(?:account|accounts?)\s+['"]?([A-Za-z0-9\s-]+)['"]?/i)
        if (accountMatch) {
          const accountName = accountMatch[1].trim()
          relationships = await PGEntityRelationships.findCostCentersForAccount(accountName)
          graphResults = relationships.map(r => ({
            entity_type: 'CostCenter',
            entity_name: r.entity_to_name,
            relationship: 'USED_BY',
            related_entity: r.entity_from_name,
            total_amount: r.total_amount,
            frequency: r.frequency,
            relationship_type: 'Account→CostCenter'
          }))
          queryDescription = `SELECT * FROM entity_relationships WHERE entity_from_name LIKE '%${accountName}%'`
        }
      }
      
      else if (queryLower.includes('accounts for') || queryLower.includes('accounts used by')) {
        const costCenterMatch = query.match(/(?:cost center|center)\s+['"]?([A-Za-z0-9\s-]+)['"]?/i)
        if (costCenterMatch) {
          const costCenterName = costCenterMatch[1].trim()
          relationships = await PGEntityRelationships.findAccountsForCostCenter(costCenterName)
          graphResults = relationships.map(r => ({
            entity_type: 'Account',
            entity_name: r.entity_from_name,
            relationship: 'USES',
            related_entity: r.entity_to_name,
            total_amount: r.total_amount,
            frequency: r.frequency,
            relationship_type: 'Account→CostCenter'
          }))
          queryDescription = `SELECT * FROM entity_relationships WHERE entity_to_name LIKE '%${costCenterName}%'`
        }
      }
      
      // Pattern 4: "supplier network" or "commodity relationships"
      else if (queryLower.includes('network') || queryLower.includes('relationships') || queryLower.includes('connections')) {
        const supplierName = extractSupplierName(query)
        const commodityName = extractCommodityName(query)
        
        const searchTerm = supplierName || commodityName || ''
        if (searchTerm) {
          relationships = await PGEntityRelationships.searchRelationships(searchTerm)
          graphResults = relationships.map(r => ({
            entity_type: 'Relationship',
            supplier: r.entity_from_name,
            commodity: r.entity_to_name,
            total_amount: r.total_amount,
            frequency: r.frequency,
            relationship_type: 'Supplier→Commodity'
          }))
          queryDescription = `SELECT * FROM entity_relationships WHERE entity_from_name LIKE '%${searchTerm}%'`
        }
      }
      
      // Pattern 5: Semantic search fallback for fuzzy/natural language queries
      // Use when no specific pattern matched or to enhance results
      if (graphResults.length === 0) {
        try {
          console.log('[GRAPH Tool] Trying semantic search fallback for:', query)
          relationships = await PGEntityRelationships.semanticSearch(query, 20)
          console.log('[GRAPH Tool] Semantic search returned:', relationships.length, 'results')
          
          if (relationships.length > 0) {
            graphResults = relationships.map((r: any) => ({
              entity_type: r.relationship_type === 'supplier_commodity' ? 'Supplier' : 'Account',
              entity_name: r.entity_from_name,
              relationship: r.relationship_type === 'supplier_commodity' ? 'PROVIDES' : 'USES',
              related_entity: r.entity_to_name,
              total_amount: r.total_amount,
              frequency: r.frequency,
              similarity: r.similarity || 0,
              relationship_type: r.relationship_type === 'supplier_commodity' ? 'Supplier→Commodity' : 'Account→CostCenter'
            }))
            queryDescription = `SELECT * FROM entity_relationships ORDER BY embedding <=> query_embedding LIMIT 20 (semantic search)`
          }
        } catch (semanticError: any) {
          console.error('[GRAPH Tool] Semantic search fallback failed:', semanticError?.message || semanticError)
          // Continue with empty results
        }
      }
      
      const executionTime = Date.now() - startTime
      
      console.log(`[GRAPH Tool] Retrieved ${graphResults.length} relationship records in ${executionTime}ms`)
      
      return {
        sql: queryDescription,
        data: graphResults,
        rowCount: graphResults.length,
        confidence: graphResults.length > 0 ? 0.85 : 0.3,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime,
        strategy: 'GRAPH'
      }
      
    } catch (error: any) {
      console.error('[GRAPH Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'GRAPH'
      }
    }
  }
})

// HIERARCHY Tool - For PN5 hierarchical navigation (drill-down, roll-up, cross-hierarchy)
export const hierarchyTool = createTool({
  id: 'HIERARCHY',
  description: `Navigates PN5 5-level financial hierarchies and BAAN 3-level procurement hierarchies.
  Use for: drill-down analysis (Entity→Cost Center), roll-up summaries (Cost Center→Entity), 
  cross-hierarchy mapping (BAAN→PN5), lateral comparisons (peer cost centers).
  Returns: Hierarchical data with path context and aggregations at each level`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    const { query, location = 'Asheville NC', timeframe } = input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      const queryLower = query.toLowerCase()
      let sql = ''
      let params: any[] = []
      let hierarchyResults: any[] = []
      
      // Detect navigation type
      const isDrillDown = queryLower.includes('breakdown') || queryLower.includes('drill down') || queryLower.includes('drill-down')
      const isRollUp = queryLower.includes('roll up') || queryLower.includes('roll-up') || queryLower.includes('summarize') || queryLower.includes('what drives')
      const isCrossHierarchy = queryLower.includes('map') || queryLower.includes('link') || queryLower.includes('connect')
      const isLateral = queryLower.includes('compare') && (queryLower.includes('same level') || queryLower.includes('peer'))
      
      // Extract entities
      const hfmEntity = extractHFMEntity(query)
      const supplierName = extractSupplierName(query)
      const commodityName = extractCommodityName(query)
      const { filter: parsedTimeframe } = parseTimeframe(timeframe)
      
      if (isDrillDown && hfmEntity) {
        // DRILL-DOWN: Start at Entity, navigate down to Cost Centers
        sql = `
          WITH hierarchy_levels AS (
            SELECT 
              hfm_entity,
              hfm_cost_group,
              fim_account,
              account_code,
              cost_center,
              SUM(amount) as total_amount,
              COUNT(*) as transaction_count
            FROM coupaspending
            WHERE hfm_entity ILIKE $1
            ${parsedTimeframe ? `AND ${parsedTimeframe}` : ''}
            GROUP BY hfm_entity, hfm_cost_group, fim_account, account_code, cost_center
          )
          SELECT 
            hfm_entity as level_1_entity,
            hfm_cost_group as level_2_cost_group,
            fim_account as level_3_fim_account,
            account_code as level_4_account_code,
            cost_center as level_5_cost_center,
            total_amount,
            transaction_count,
            CONCAT(hfm_entity, ' → ', hfm_cost_group, ' → ', fim_account, ' → ', account_code, ' → ', cost_center) as full_path
          FROM hierarchy_levels
          ORDER BY total_amount DESC
          LIMIT 100
        `
        params = [`%${hfmEntity}%`]
      } else if (isRollUp) {
        // ROLL-UP: Start at detail level, aggregate up to Entity
        const fimAccount = queryLower.match(/expensedsupplies|maintenanceandrepair|otherprofessionalfees|utilities|packagingmaterialcosts/i)?.[0]
        
        if (fimAccount) {
          sql = `
            WITH rollup_data AS (
              SELECT 
                cost_center as level_5,
                account_code as level_4,
                fim_account as level_3,
                hfm_cost_group as level_2,
                hfm_entity as level_1,
                SUM(amount) as total_amount,
                COUNT(*) as transaction_count
              FROM coupaspending
              WHERE fim_account ILIKE $1
              ${parsedTimeframe ? `AND ${parsedTimeframe}` : ''}
              GROUP BY cost_center, account_code, fim_account, hfm_cost_group, hfm_entity
            )
            SELECT 
              level_5 as cost_center,
              level_4 as account_code,
              level_3 as fim_account,
              level_2 as hfm_cost_group,
              level_1 as hfm_entity,
              total_amount,
              transaction_count,
              ROUND(100.0 * total_amount / SUM(total_amount) OVER (), 2) as pct_of_total
            FROM rollup_data
            ORDER BY total_amount DESC
            LIMIT 50
          `
          params = [`%${fimAccount}%`]
        }
      } else if (isCrossHierarchy && supplierName) {
        // CROSS-HIERARCHY: Map BAAN supplier/commodity to PN5 hierarchy
        sql = `
          WITH baan_data AS (
            SELECT 
              supplier,
              commodity,
              SUM(reporting_total) as baan_total
            FROM baanspending
            WHERE supplier ILIKE $1
            ${parsedTimeframe ? `AND ${parsedTimeframe.replace('fiscal_day', 'invoice_created_date')}` : ''}
            GROUP BY supplier, commodity
          ),
          pn5_mapping AS (
            SELECT 
              b.supplier,
              b.commodity,
              b.baan_total,
              p.hfm_entity,
              p.hfm_cost_group,
              p.fim_account,
              SUM(p.amount) as pn5_total
            FROM baan_data b
            LEFT JOIN coupaspending p ON 
              (b.commodity ILIKE '%IT%' AND p.fim_account = 'OtherProfessionalFees')
              OR (b.commodity ILIKE '%MRO%' AND p.fim_account = 'MaintenanceAndRepair')
              OR (b.commodity ILIKE '%Supplies%' AND p.fim_account = 'ExpensedSupplies')
              OR (b.commodity ILIKE '%Packaging%' AND p.fim_account = 'PackagingMaterialCosts')
              OR (b.commodity ILIKE '%Utilities%' AND p.fim_account = 'Utilities')
            ${parsedTimeframe ? `WHERE ${parsedTimeframe}` : ''}
            GROUP BY b.supplier, b.commodity, b.baan_total, p.hfm_entity, p.hfm_cost_group, p.fim_account
          )
          SELECT 
            supplier as baan_supplier,
            commodity as baan_commodity,
            baan_total,
            hfm_entity as pn5_entity,
            hfm_cost_group as pn5_cost_group,
            fim_account as pn5_fim_account,
            pn5_total,
            CONCAT(supplier, ' (', commodity, ') → ', hfm_entity, ' → ', hfm_cost_group, ' → ', fim_account) as cross_hierarchy_path
          FROM pn5_mapping
          WHERE pn5_total IS NOT NULL
          ORDER BY baan_total DESC
          LIMIT 50
        `
        params = [`%${supplierName}%`]
      } else {
        // Default: Semantic search on hierarchy_paths table
        sql = `
          SELECT 
            path_type,
            full_path,
            path_level,
            path_entities,
            hfm_entity,
            hfm_cost_group,
            fim_account
          FROM hierarchy_paths
          WHERE full_path ILIKE $1
          ORDER BY path_level DESC
          LIMIT 50
        `
        params = [`%${query.substring(0, 50)}%`]
      }
      
      const result = await client.query(sql, params)
      hierarchyResults = result.rows
      
      const executionTime = Date.now() - startTime
      
      console.log(`[HIERARCHY Tool] Retrieved ${hierarchyResults.length} hierarchy records in ${executionTime}ms`)
      
      return {
        sql,
        data: hierarchyResults,
        rowCount: hierarchyResults.length,
        confidence: hierarchyResults.length > 0 ? 0.90 : 0.4,
        appliedFilters: { location, timeframe },
        dataSource: 'combined' as const,
        executionTime,
        strategy: 'HIERARCHY'
      }
      
    } catch (error: any) {
      console.error('[HIERARCHY Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'HIERARCHY'
      }
    } finally {
      client.release()
    }
  }
})

// FUZZY_MATCH Tool - For PN5 Reference to BAAN Invoice matching
export const fuzzyMatchTool = createTool({
  id: 'FUZZY_MATCH',
  description: `Matches PN5 Reference fields to BAAN Invoice numbers using pattern extraction, 
  vendor code matching, date/amount fuzzy matching, and semantic embeddings.
  Use for: P2P reconciliation, unmatched invoice analysis, match confidence scoring.
  Returns: Matched transactions with confidence scores and match strategies`,
  inputSchema: RetrievalInputSchema,
  outputSchema: RetrievalOutputSchema,
  execute: async (context: any) => {
    const input = context.input
    const { query, location = 'Asheville NC', timeframe } = input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      const queryLower = query.toLowerCase()
      let sql = ''
      let params: any[] = []
      let matchResults: any[] = []
      
      const { filter: parsedTimeframe } = parseTimeframe(timeframe)
      const supplierName = extractSupplierName(query)
      
      // Detect match strategy
      const isInvoiceExtraction = queryLower.includes('extract invoice') || queryLower.includes('invoice number')
      const isVendorCodeMatch = queryLower.includes('vendor code') || queryLower.includes('supplier match')
      const isUnmatched = queryLower.includes('unmatched') || queryLower.includes('not matched')
      const isComposite = queryLower.includes('high confidence') || queryLower.includes('composite')
      
      if (isInvoiceExtraction || isUnmatched) {
        // Pattern 1: Invoice Number Extraction
        sql = `
          WITH pn5_extracted AS (
            SELECT 
              id,
              reference,
              SUBSTRING(reference FROM '_([0-9\\-A-Z]+)_') as extracted_invoice,
              finalization_date,
              amount,
              hfm_entity,
              cost_center
            FROM coupaspending
            WHERE reference IS NOT NULL
            ${parsedTimeframe ? `AND ${parsedTimeframe}` : ''}
            ${supplierName ? `AND reference ILIKE $1` : ''}
            LIMIT 500
          ),
          baan_match AS (
            SELECT 
              p.*,
              b.invoice_number as baan_invoice,
              b.supplier as baan_supplier,
              b.reporting_total as baan_amount,
              b.invoice_created_date as baan_date,
              CASE 
                WHEN p.extracted_invoice = b.invoice_number THEN 1.00
                WHEN b.invoice_number ILIKE '%' || p.extracted_invoice || '%' THEN 0.90
                ELSE 0.0
              END as match_confidence
            FROM pn5_extracted p
            LEFT JOIN baanspending b ON 
              p.extracted_invoice = b.invoice_number
              OR b.invoice_number ILIKE '%' || p.extracted_invoice || '%'
          )
          SELECT 
            reference as pn5_reference,
            extracted_invoice,
            finalization_date as pn5_date,
            amount as pn5_amount,
            baan_invoice,
            baan_supplier,
            baan_date,
            baan_amount,
            match_confidence,
            CASE 
              WHEN match_confidence >= 0.90 THEN 'HIGH'
              WHEN match_confidence >= 0.75 THEN 'MEDIUM'
              WHEN match_confidence > 0 THEN 'LOW'
              ELSE 'UNMATCHED'
            END as match_level,
            'Invoice Number Extraction' as match_strategy
          FROM baan_match
          ${isUnmatched ? 'WHERE match_confidence = 0.0 OR baan_invoice IS NULL' : ''}
          ORDER BY match_confidence DESC, pn5_amount DESC
          LIMIT 100
        `
        params = supplierName ? [`%${supplierName}%`] : []
      } else if (isVendorCodeMatch) {
        // Pattern 2: Vendor Code Matching
        sql = `
          WITH pn5_vendor_codes AS (
            SELECT 
              reference,
              SUBSTRING(reference FROM '_([A-Z]{3,})_') as vendor_code,
              finalization_date,
              amount
            FROM coupaspending
            WHERE reference IS NOT NULL
            ${parsedTimeframe ? `AND ${parsedTimeframe}` : ''}
            LIMIT 500
          ),
          vendor_match AS (
            SELECT 
              p.*,
              b.supplier,
              b.invoice_number,
              b.reporting_total,
              CASE 
                WHEN b.supplier ILIKE '%' || p.vendor_code || '%' THEN 0.95
                WHEN SUBSTRING(b.supplier FROM 1 FOR LENGTH(p.vendor_code)) = p.vendor_code THEN 0.85
                ELSE 0.0
              END as vendor_confidence
            FROM pn5_vendor_codes p
            LEFT JOIN baanspending b ON 
              b.supplier ILIKE '%' || p.vendor_code || '%'
              AND ABS(EXTRACT(EPOCH FROM (p.finalization_date - b.invoice_created_date)) / 86400) <= 3
          )
          SELECT 
            reference as pn5_reference,
            vendor_code as extracted_vendor_code,
            supplier as baan_supplier,
            invoice_number as baan_invoice,
            finalization_date as pn5_date,
            amount as pn5_amount,
            reporting_total as baan_amount,
            vendor_confidence as match_confidence,
            'Vendor Code Matching' as match_strategy
          FROM vendor_match
          WHERE vendor_confidence > 0
          ORDER BY vendor_confidence DESC
          LIMIT 100
        `
        params = []
      } else if (isComposite) {
        // Pattern 5: Composite High-Confidence Matching
        sql = `
          WITH composite_match AS (
            SELECT 
              p.reference as pn5_reference,
              p.finalization_date as pn5_date,
              p.amount as pn5_amount,
              b.invoice_number as baan_invoice,
              b.supplier as baan_supplier,
              b.invoice_created_date as baan_date,
              b.reporting_total as baan_amount,
              -- Invoice match score (40%)
              CASE 
                WHEN SUBSTRING(p.reference FROM '_([0-9\\-A-Z]+)_') = b.invoice_number THEN 0.40
                WHEN b.invoice_number ILIKE '%' || SUBSTRING(p.reference FROM '_([0-9\\-A-Z]+)_') || '%' THEN 0.35
                ELSE 0.0
              END as invoice_score,
              -- Vendor match score (25%)
              CASE 
                WHEN b.supplier ILIKE '%' || SUBSTRING(p.reference FROM '_([A-Z]{3,})_') || '%' THEN 0.25
                ELSE 0.0
              END as vendor_score,
              -- Date match score (20%)
              CASE 
                WHEN ABS(EXTRACT(EPOCH FROM (p.finalization_date - b.invoice_created_date)) / 86400) = 0 THEN 0.20
                WHEN ABS(EXTRACT(EPOCH FROM (p.finalization_date - b.invoice_created_date)) / 86400) <= 1 THEN 0.17
                WHEN ABS(EXTRACT(EPOCH FROM (p.finalization_date - b.invoice_created_date)) / 86400) <= 3 THEN 0.15
                ELSE 0.0
              END as date_score,
              -- Amount match score (15%)
              CASE 
                WHEN p.amount = b.reporting_total THEN 0.15
                WHEN ABS(p.amount - b.reporting_total) / NULLIF(b.reporting_total, 0) <= 0.01 THEN 0.14
                WHEN ABS(p.amount - b.reporting_total) / NULLIF(b.reporting_total, 0) <= 0.02 THEN 0.11
                ELSE 0.0
              END as amount_score
            FROM coupaspending p
            CROSS JOIN baanspending b
            WHERE p.reference IS NOT NULL
            ${parsedTimeframe ? `AND ${parsedTimeframe}` : ''}
            ${supplierName ? `AND b.supplier ILIKE $1` : ''}
          )
          SELECT 
            pn5_reference,
            baan_invoice,
            baan_supplier,
            pn5_date,
            baan_date,
            pn5_amount,
            baan_amount,
            ROUND(invoice_score + vendor_score + date_score + amount_score, 2) as composite_confidence,
            CASE 
              WHEN (invoice_score + vendor_score + date_score + amount_score) >= 0.95 THEN 'AUTO_APPROVE'
              WHEN (invoice_score + vendor_score + date_score + amount_score) >= 0.75 THEN 'REVIEW'
              ELSE 'MANUAL'
            END as recommendation,
            'Composite Match' as match_strategy
          FROM composite_match
          WHERE (invoice_score + vendor_score + date_score + amount_score) >= 0.70
          ORDER BY composite_confidence DESC
          LIMIT 100
        `
        params = supplierName ? [`%${supplierName}%`] : []
      } else {
        // Default: Show fuzzy match patterns from library
        sql = `
          SELECT 
            pattern_name,
            source_table,
            source_field,
            target_table,
            target_field,
            extraction_regex,
            match_confidence_threshold,
            examples
          FROM fuzzy_match_patterns
          ORDER BY match_confidence_threshold DESC
          LIMIT 10
        `
        params = []
      }
      
      const result = await client.query(sql, params)
      matchResults = result.rows
      
      const executionTime = Date.now() - startTime
      
      console.log(`[FUZZY_MATCH Tool] Retrieved ${matchResults.length} match records in ${executionTime}ms`)
      
      return {
        sql,
        data: matchResults,
        rowCount: matchResults.length,
        confidence: matchResults.length > 0 ? 0.85 : 0.3,
        appliedFilters: { location, timeframe },
        dataSource: 'combined' as const,
        executionTime,
        strategy: 'FUZZY_MATCH'
      }
      
    } catch (error: any) {
      console.error('[FUZZY_MATCH Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: { location },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'FUZZY_MATCH'
      }
    } finally {
      client.release()
    }
  }
})


// Register FunctionCache instances with CacheManager for coordinated cache clearing
CacheManager.registerFunctionCache("sqlQueryCache", sqlQueryCache)
CacheManager.registerFunctionCache("staticLookupCache", staticLookupCache)
