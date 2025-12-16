import { Database } from '../database'
import { ObjectStorageService, objectStorageClient } from '../../server/objectStorage'
import Papa from 'papaparse'
import { PivotTableGenerator, PivotTableFilters, PivotTableResult } from './pivot-table-generator'
import { DataSourceRouter, DataSourceSelection } from './data-source-router'
import { FactTableRouter } from './fact-table-router'
import { FilterCriteria } from './filter-builder'
import { INSIGHT_EVIDENCE_QUERIES, InsightEvidenceQuery } from '../evidence/sql-queries'
import { generatePivotFromSQL } from '../evidence/pivot-generators'
import { ColumnInclusionService } from './column-inclusion-service'

export interface EvidenceFile {
  evidence_type: string
  file_path: string
  record_count: number
  total_spend: number
}

export interface EvidenceGeneratorResult {
  insightId: number
  files: EvidenceFile[]
  totalRecords: number
  totalSources: number
}

export class EvidenceGenerator {
  private objectStorage: ObjectStorageService
  private pivotTableGenerator: PivotTableGenerator

  constructor() {
    this.objectStorage = new ObjectStorageService()
    this.pivotTableGenerator = new PivotTableGenerator()
  }

  /**
   * Normalize filter keys from camelCase to snake_case for HFM filters
   * Maps: costGroups → hfm_cost_groups, entities → hfm_entities
   * This fixes the bug where evidence_filter_criteria uses camelCase but the code checks snake_case
   */
  private normalizeFilterKeys(filters: any): any {
    if (!filters) return filters

    const normalized = { ...filters }

    // Map costGroups → hfm_cost_groups
    if (normalized.costGroups && !normalized.hfm_cost_groups) {
      normalized.hfm_cost_groups = normalized.costGroups
      console.log(`[EvidenceGenerator] Normalized costGroups → hfm_cost_groups:`, normalized.hfm_cost_groups)
    }

    // Map entities → hfm_entities
    if (normalized.entities && !normalized.hfm_entities) {
      normalized.hfm_entities = normalized.entities
      console.log(`[EvidenceGenerator] Normalized entities → hfm_entities:`, normalized.hfm_entities)
    }

    // Map hfmCostGroups → hfm_cost_groups (alternate camelCase format)
    if (normalized.hfmCostGroups && !normalized.hfm_cost_groups) {
      normalized.hfm_cost_groups = normalized.hfmCostGroups
      console.log(`[EvidenceGenerator] Normalized hfmCostGroups → hfm_cost_groups:`, normalized.hfm_cost_groups)
    }

    // Map hfmEntities → hfm_entities (alternate camelCase format)
    if (normalized.hfmEntities && !normalized.hfm_entities) {
      normalized.hfm_entities = normalized.hfmEntities
      console.log(`[EvidenceGenerator] Normalized hfmEntities → hfm_entities:`, normalized.hfm_entities)
    }

    // Map entity → hfm_entities (singular form)
    if (normalized.entity && !normalized.hfm_entities) {
      normalized.hfm_entities = Array.isArray(normalized.entity) ? normalized.entity : [normalized.entity]
      console.log(`[EvidenceGenerator] Normalized entity → hfm_entities:`, normalized.hfm_entities)
    }

    // Map cost_groups → hfm_cost_groups (snake_case without prefix)
    if (normalized.cost_groups && !normalized.hfm_cost_groups) {
      normalized.hfm_cost_groups = normalized.cost_groups
      console.log(`[EvidenceGenerator] Normalized cost_groups → hfm_cost_groups:`, normalized.hfm_cost_groups)
    }

    return normalized
  }

  /**
   * Generate evidence from predefined SQL query in INSIGHT_EVIDENCE_QUERIES
   * This is the priority path for insights 1,2,3,4,6,7,8 with custom SQL
   */
  private async generateEvidenceFromPredefinedQuery(insightId: number): Promise<EvidenceGeneratorResult> {
    const queryDef = INSIGHT_EVIDENCE_QUERIES[insightId]
    if (!queryDef) {
      throw new Error(`No predefined query found for insight #${insightId}`)
    }

    console.log(`[EvidenceGenerator] 📋 Executing predefined SQL query for: ${queryDef.title}`)
    console.log(`[EvidenceGenerator] 📊 Filters:`, queryDef.filters)
    console.log(`[EvidenceGenerator] 🎯 Pivots: ${queryDef.strategicPivots.pivot1.type}${queryDef.strategicPivots.pivot2 ? `, ${queryDef.strategicPivots.pivot2.type}` : ''}`)

    const files: EvidenceFile[] = []

    // Execute main SQL query for raw transactions
    console.log(`[EvidenceGenerator] Executing main SQL query...`)
    const mainResult = await Database.query(queryDef.sqlQuery)
    
    if (mainResult.rows.length === 0) {
      console.warn(`[EvidenceGenerator] ⚠️ No records found for insight #${insightId}`)
      return { insightId, files: [], totalRecords: 0, totalSources: 1 }
    }

    // Normalize column names for pivot generation compatibility
    // The predefined SQL queries use "spend_amount" but pivot generators expect "amount_yearly"
    const normalizedRows = mainResult.rows.map(row => {
      const normalized: any = { ...row }
      
      // Map spend_amount → amount_yearly/amount_quarterly/amount_monthly if exists
      if (row.spend_amount !== undefined) {
        if (row.amount_yearly === undefined) {
          normalized.amount_yearly = row.spend_amount
        }
        if (row.amount_quarterly === undefined) {
          normalized.amount_quarterly = row.spend_amount
        }
        if (row.amount_monthly === undefined) {
          normalized.amount_monthly = row.spend_amount
        }
      }
      
      // Ensure required fields for pivot generation
      if (!normalized.p2p_transaction_id) {
        normalized.p2p_transaction_id = `tx_${Math.random().toString(36).substring(7)}`
      }
      
      return normalized
    })

    const totalSpend = normalizedRows.reduce((sum, row) => sum + (parseFloat(row.spend_amount || row.reporting_total || row.amount_yearly || 0)), 0)
    
    // Upload raw transactions CSV
    const csv = Papa.unparse(mainResult.rows)
    const rawFilePath = await this.uploadToStorage(insightId, 'raw_transactions', csv)
    
    files.push({
      evidence_type: 'raw_transactions',
      file_path: rawFilePath,
      record_count: mainResult.rows.length,
      total_spend: totalSpend
    })

    console.log(`[EvidenceGenerator] ✅ Raw transactions: ${mainResult.rows.length} records, $${totalSpend.toLocaleString()}`)

    // Generate pivot tables
    const pivots = [queryDef.strategicPivots.pivot1]
    if (queryDef.strategicPivots.pivot2) {
      pivots.push(queryDef.strategicPivots.pivot2)
    }

    for (const pivotDef of pivots) {
      console.log(`[EvidenceGenerator] Generating pivot: ${pivotDef.type}`)
      const pivotResult = await generatePivotFromSQL(normalizedRows, pivotDef.type)
      
      if (pivotResult && pivotResult.length > 0) {
        const pivotCsv = Papa.unparse(pivotResult)
        const pivotFilePath = await this.uploadToStorage(insightId, `pivot_${pivotDef.type}`, pivotCsv)
        
        files.push({
          evidence_type: `pivot_${pivotDef.type}`,
          file_path: pivotFilePath,
          record_count: pivotResult.length,
          total_spend: 0 // Pivots don't have separate spend totals
        })
        
        console.log(`[EvidenceGenerator] ✅ Pivot ${pivotDef.type}: ${pivotResult.length} rows`)
      }
    }

    // Save to insight_evidence_files table
    await this.saveEvidenceFiles(insightId, files)

    return {
      insightId,
      files,
      totalRecords: normalizedRows.length,
      totalSources: 1
    }
  }

  /**
   * Save evidence file metadata to insight_evidence_files table
   */
  private async saveEvidenceFiles(insightId: number, files: EvidenceFile[]): Promise<void> {
    for (const file of files) {
      await Database.query(
        `INSERT INTO insight_evidence_files 
         (insight_id, evidence_type, file_path, record_count, total_spend, generated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (insight_id, evidence_type) 
         DO UPDATE SET 
           file_path = EXCLUDED.file_path,
           record_count = EXCLUDED.record_count,
           total_spend = EXCLUDED.total_spend,
           generated_at = NOW()`,
        [insightId, file.evidence_type, file.file_path, file.record_count, file.total_spend]
      )
    }
    console.log(`[EvidenceGenerator] ✅ Saved ${files.length} evidence files to database`)
  }

  /**
   * Determine which fact tables to query based on filter criteria
   * Uses FactTableRouter to intelligently select optimal fact table(s)
   * 
   * @param filterCriteria - Normalized filter criteria
   * @returns Array of fact table names to generate evidence from
   */
  private async determineDataSources(filterCriteria: FilterCriteria): Promise<string[]> {
    console.log('[EvidenceGenerator] Determining fact tables for criteria:', filterCriteria)
    
    // Normalize filter keys to ensure proper detection (camelCase → snake_case)
    const normalized = this.normalizeFilterKeys(filterCriteria)
    
    try {
      // Detect requested dimensions for FactTableRouter
      const requestedDimensions: string[] = []
      
      // Financial dimensions
      if (normalized.hfm_entities?.length > 0) requestedDimensions.push('hfm_entity')
      if (normalized.hfm_cost_groups?.length > 0) requestedDimensions.push('hfm_cost_group')
      if (normalized.accounts?.length > 0) requestedDimensions.push('account')
      if (normalized.costCenters?.length > 0) requestedDimensions.push('cost_center')
      
      // Operational dimensions
      if (normalized.commodities?.length > 0) requestedDimensions.push('commodity')
      if (normalized.suppliers?.length > 0) requestedDimensions.push('supplier')
      
      console.log('[EvidenceGenerator] Requested dimensions:', requestedDimensions)
      
      // Prepare filter context for FactTableRouter
      const filterContext: { commodity?: string; supplier?: string } = {};
      if (normalized.commodities && normalized.commodities.length > 0) {
        filterContext.commodity = normalized.commodities[0];
      }
      if (normalized.suppliers && normalized.suppliers.length > 0) {
        filterContext.supplier = normalized.suppliers[0];
      }
      
      // Use FactTableRouter to select appropriate fact table(s)
      const factTableSelection = FactTableRouter.selectFactTables({
        requestedDimensions,
        filters: filterContext
      });
      
      if (factTableSelection.tables.length === 0) {
        // No specific dimensions - use full hierarchy as default
        console.log('[EvidenceGenerator] No specific dimensions detected → using fact_full_hierarchy as default')
        return ['fact_full_hierarchy']
      }
      
      console.log(`[EvidenceGenerator] ✓ FactTableRouter selected fact tables:`, factTableSelection.tables)
      
      // Return the primary fact table
      return [factTableSelection.primary]
    } catch (error) {
      console.error('[EvidenceGenerator] ❌ FactTableRouter failed - cannot determine fact table:', error)
      throw new Error(`Failed to determine fact table for insight filters: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Determine relevant pivot dimensions based on insight type
   * @param filterType - The insight filter type (SUPPLIER_FOCUSED, CATEGORY_FOCUSED, etc.)
   * @returns Array of pivot types to generate
   */
  private determineRelevantDimensions(filterType: string): string[] {
    const pivots: string[] = []
    
    // Always include year_quarter for temporal analysis
    pivots.push('year_quarter')
    
    if (filterType === 'SUPPLIER_FOCUSED') {
      // For supplier-focused insights: supplier, year_quarter, commodity
      pivots.push('supplier')
      pivots.push('commodity')
    } else if (filterType === 'CATEGORY_FOCUSED') {
      // For category-focused insights: category_group, year_quarter, supplier
      pivots.push('category_group')
      pivots.push('supplier')
    } else {
      // Default: include all dimensions
      pivots.push('category_group')
      pivots.push('supplier')
      pivots.push('commodity')
    }
    
    // Always include entity and cost_group pivots (they will be skipped if HFM data is not available)
    pivots.push('entity')
    pivots.push('cost_group')
    
    return pivots
  }

  async generateEvidenceForInsight(insightId: number): Promise<EvidenceGeneratorResult> {
    console.log(`[EvidenceGenerator] Generating evidence for insight #${insightId}`)

    // ✅ PRIORITY: Check for predefined SQL query in INSIGHT_EVIDENCE_QUERIES first
    if (INSIGHT_EVIDENCE_QUERIES[insightId]) {
      console.log(`[EvidenceGenerator] 🎯 Using predefined SQL query for insight #${insightId}`)
      return await this.generateEvidenceFromPredefinedQuery(insightId)
    }

    // Fetch insight details including filter criteria and baseline time period
    const insightResult = await Database.query(
      `SELECT id, title, evidence_data_json, savings_amount, annualized_baseline, category, 
              evidence_filter_criteria, insight_filter_type, baseline_time_period 
       FROM ai_insights WHERE id = $1`,
      [insightId]
    )

    if (insightResult.rows.length === 0) {
      throw new Error(`Insight #${insightId} not found`)
    }

    const insight = insightResult.rows[0]
    let evidenceData: any[] = []

    // Parse evidence_data_json
    try {
      if (typeof insight.evidence_data_json === 'string') {
        evidenceData = JSON.parse(insight.evidence_data_json)
      } else if (Array.isArray(insight.evidence_data_json)) {
        evidenceData = insight.evidence_data_json
      }
    } catch (e) {
      console.warn(`[EvidenceGenerator] Could not parse evidence_data_json for insight #${insightId}`)
    }

    // Parse evidence_filter_criteria from database
    let dbFilterCriteria: any = null
    try {
      if (insight.evidence_filter_criteria) {
        if (typeof insight.evidence_filter_criteria === 'string') {
          dbFilterCriteria = JSON.parse(insight.evidence_filter_criteria)
        } else {
          dbFilterCriteria = insight.evidence_filter_criteria
        }
      }
    } catch (e) {
      console.warn(`[EvidenceGenerator] Could not parse evidence_filter_criteria for insight #${insightId}`)
    }

    // Log which filter type is being used
    const filterType = insight.insight_filter_type || 'LEGACY'
    console.log(`[EvidenceGenerator] Filter Type: ${filterType}`)
    if (dbFilterCriteria) {
      console.log(`[EvidenceGenerator] Database Filter Criteria:`, dbFilterCriteria)
    }

    // Extract filters from evidence data (legacy fallback)
    const extractedFilters = this.extractFilters(evidenceData)
    console.log(`[EvidenceGenerator] Extracted filters (from evidence_data_json):`, extractedFilters)

    // PRIORITY FIX (ABHISHEK-5): Start with database filter criteria as source of truth
    // This ensures pivot tables use the same filters as primary evidence generation
    const filters: any = dbFilterCriteria ? { ...dbFilterCriteria } : {}
    
    // CRITICAL FIX: Only merge extracted filters if NO database filter criteria exists
    // This treats evidence_filter_criteria as AUTHORITATIVE and prevents over-filtering
    // from stale supplier/commodity filters in evidence_data_json
    if (!dbFilterCriteria && extractedFilters) {
      // Only use extracted filters if not already defined in dbFilterCriteria
      if (!filters.suppliers && extractedFilters.suppliers) {
        filters.suppliers = extractedFilters.suppliers
      }
      if (!filters.commodities && extractedFilters.commodities) {
        filters.commodities = extractedFilters.commodities
      }
      if (!filters.categories && extractedFilters.categories) {
        filters.categories = extractedFilters.categories
      }
      if (!filters.costCenters && extractedFilters.costCenters) {
        filters.costCenters = extractedFilters.costCenters
      }
      if (!filters.hfmEntities && extractedFilters.hfmEntities) {
        filters.hfmEntities = extractedFilters.hfmEntities
      }
      if (!filters.fimAccounts && extractedFilters.fimAccounts) {
        filters.fimAccounts = extractedFilters.fimAccounts
      }
      if (!filters.year && extractedFilters.year) {
        filters.year = extractedFilters.year
      }
      if (!filters.quarter && extractedFilters.quarter) {
        filters.quarter = extractedFilters.quarter
      }
      if (!filters.month && extractedFilters.month) {
        filters.month = extractedFilters.month
      }
      if (!filters.descriptionPatterns && extractedFilters.descriptionPatterns) {
        filters.descriptionPatterns = extractedFilters.descriptionPatterns
      }
    }

    console.log(`[EvidenceGenerator] Final merged filters (evidence_filter_criteria prioritized):`, filters)
    console.log(`[EvidenceGenerator] Filter Type: ${filterType}`)

    // CRITICAL FIX: Add year filtering based on baseline_time_period
    // This ensures evidence shows ONLY the years used in baseline calculation
    const baselineYears = this.parseBaselineTimePeriod(insight.baseline_time_period)
    const isAveragedBaseline = insight.baseline_time_period?.toLowerCase().includes('avg') || false
    
    if (baselineYears && baselineYears.length > 0) {
      filters.years = baselineYears
      filters.isAveragedBaseline = isAveragedBaseline
      filters.baselineYearsCount = baselineYears.length
      
      if (isAveragedBaseline) {
        console.log(`[EvidenceGenerator] 🎯 Filtering evidence to averaged baseline years:`, baselineYears, `(baseline is AVERAGE of ${baselineYears.length} years)`)
        console.log(`[EvidenceGenerator] 📊 Evidence total should be divided by ${baselineYears.length} to compare with baseline`)
      } else {
        console.log(`[EvidenceGenerator] 🎯 Filtering evidence to baseline years:`, baselineYears, `(from baseline_time_period: "${insight.baseline_time_period}")`)
      }
    } else {
      console.warn(`[EvidenceGenerator] ⚠️ No baseline_time_period found, evidence will include all years`)
    }

    // Enhance filters with intelligent commodity detection
    await this.enhanceFiltersWithCommodityDetection(filters, insight.title)
    console.log(`[EvidenceGenerator] Enhanced filters:`, filters)

    // CRITICAL FIX: Normalize filter keys (camelCase → snake_case) before using them
    // This fixes the bug where HFM filters like 'costGroups' and 'entities' weren't recognized
    const normalizedFilters = this.normalizeFilterKeys(filters)
    console.log(`[EvidenceGenerator] Normalized filters:`, normalizedFilters)

    // Determine which data source(s) to use based on filter criteria
    const evidenceTypes = await this.determineDataSources(normalizedFilters as FilterCriteria)
    console.log(`[EvidenceGenerator] Data sources selected:`, evidenceTypes)

    // Generate evidence files
    const files: EvidenceFile[] = []
    let totalRecords = 0

    // 1. Generate evidence from ALL sources (multi-source support)
    // Loop through each evidence type and generate a separate file for each
    let primaryTransactions: any[] = []
    
    for (let i = 0; i < evidenceTypes.length; i++) {
      const evidenceType = evidenceTypes[i]
      console.log(`[EvidenceGenerator] 📁 Generating evidence from source ${i + 1}/${evidenceTypes.length}: ${evidenceType}`)
      
      const { file, transactions } = await this.generateBaanSpendingEvidenceWithTransactions(
        insightId, 
        normalizedFilters,
        evidenceType
      )
      
      if (file) {
        files.push(file)
        totalRecords += file.record_count
        console.log(`[EvidenceGenerator] ✓ Generated ${file.evidence_type} file with ${file.record_count} records, total spend: $${file.total_spend.toFixed(2)}`)
      }
      
      // Use first source's transactions for pivot generation (typically baanspending)
      if (i === 0 && transactions) {
        primaryTransactions = transactions
      }
    }
    
    console.log(`[EvidenceGenerator] 🎉 Generated evidence from ${evidenceTypes.length} sources: ${evidenceTypes.join(', ')}`)
    
    // Use primaryFile from first source for baseline calculation
    const primaryFile = files[0]

    // Calculate baseline for pivot table generation BEFORE generating pivots
    let baseline = 0
    if (primaryFile?.total_spend) {
      baseline = primaryFile.total_spend
      console.log(`[EvidenceGenerator] Using filtered transaction total as baseline: $${baseline.toFixed(2)}`)
    } else if (evidenceData.length > 0) {
      // Fallback to evidence_data_json if no primaryFile
      baseline = evidenceData
        .filter(row => !row._summary_row)
        .reduce((sum, row) => {
          const amount = parseFloat(row.reporting_total || row.total || row.amount || 0)
          return sum + (isNaN(amount) ? 0 : amount)
        }, 0)
      console.log(`[EvidenceGenerator] Calculated baseline from evidence_data_json: $${baseline.toFixed(2)}`)
    } else {
      baseline = parseFloat(insight.annualized_baseline) || 0
      console.log(`[EvidenceGenerator] Using annualized_baseline: $${baseline.toFixed(2)}`)
    }

    // 1a. Generate ALL pivot tables from filtered primary transactions
    // CRITICAL FIX: Generate all pivots from filtered transactions, not from evidence_data_json
    if (primaryTransactions && primaryTransactions.length > 0) {
      console.log(`[EvidenceGenerator] Generating ALL pivot tables from ${primaryTransactions.length} filtered transactions`)
      
      // Determine which pivot dimensions to generate based on insight type
      const relevantDimensions = this.determineRelevantDimensions(filterType)
      console.log(`[EvidenceGenerator] Pivot dimensions for ${filterType}:`, relevantDimensions)
      
      // Generate validation pivots (supplier and month)
      const supplierPivot = await this.generateValidationPivotSupplier(primaryTransactions, insightId)
      if (supplierPivot) {
        files.push(supplierPivot)
        console.log(`[EvidenceGenerator] Generated validation pivot by supplier: ${supplierPivot.record_count} rows, total: ${supplierPivot.total_spend}`)
      }

      const monthPivot = await this.generateValidationPivotMonth(primaryTransactions, insightId)
      if (monthPivot) {
        files.push(monthPivot)
        console.log(`[EvidenceGenerator] Generated validation pivot by month: ${monthPivot.record_count} rows, total: ${monthPivot.total_spend}`)
      }

      // Generate yearly pivot for year-over-year comparison
      const yearlyPivot = await this.generatePivotYearlyFromTransactions(primaryTransactions, insightId)
      if (yearlyPivot) {
        files.push(yearlyPivot)
        console.log(`[EvidenceGenerator] Generated yearly pivot: ${yearlyPivot.record_count} years, total: ${yearlyPivot.total_spend}`)
      }
      
      // Generate regular pivots from filtered transactions
      // CRITICAL: Pass averaging context to ensure pivot totals match averaged baseline
      const pivotContext = {
        isAveragedBaseline: normalizedFilters.isAveragedBaseline || false,
        baselineYearsCount: normalizedFilters.baselineYearsCount || 1
      }
      
      for (const dimension of relevantDimensions) {
        try {
          let pivotFile: EvidenceFile | null = null
          
          switch (dimension) {
            case 'supplier':
              pivotFile = await this.generatePivotSupplierFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
            case 'commodity':
              pivotFile = await this.generatePivotCommodityFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
            case 'year_quarter':
              pivotFile = await this.generatePivotYearQuarterFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
            case 'category_group':
              pivotFile = await this.generatePivotCategoryGroupFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
            case 'entity':
              pivotFile = await this.generatePivotEntityFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
            case 'cost_group':
              pivotFile = await this.generatePivotCostGroupFromTransactions(primaryTransactions, insightId, baseline, pivotContext)
              break
          }
          
          if (pivotFile) {
            files.push(pivotFile)
            console.log(`[EvidenceGenerator] Generated ${pivotFile.evidence_type}: ${pivotFile.record_count} rows, total: ${pivotFile.total_spend}`)
          }
        } catch (error) {
          console.error(`[EvidenceGenerator] Error generating ${dimension} pivot:`, error)
        }
      }
    }

    // Store evidence file metadata in database
    for (const file of files) {
      await Database.query(
        `INSERT INTO insight_evidence_files 
         (insight_id, evidence_type, file_path, record_count, total_spend, generated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (insight_id, evidence_type) 
         DO UPDATE SET 
           file_path = EXCLUDED.file_path,
           record_count = EXCLUDED.record_count,
           total_spend = EXCLUDED.total_spend,
           generated_at = NOW()`,
        [insightId, file.evidence_type, file.file_path, file.record_count, file.total_spend]
      )
    }

    // Update ai_insights with evidence metadata (truncation tracking)
    // Note: Currently no limit is enforced - all records are included
    const isTruncated = false // Set to true if we implement limits in the future
    const recordLimit = null  // Set to actual limit if we implement caps
    
    await Database.query(
      `UPDATE ai_insights 
       SET evidence_truncated = $1,
           total_records_available = $2,
           evidence_record_limit = $3
       WHERE id = $4`,
      [isTruncated, totalRecords, recordLimit, insightId]
    )

    console.log(`[EvidenceGenerator] Generated ${files.length} evidence files with ${totalRecords} total records`)
    console.log(`[EvidenceGenerator] Evidence truncated: ${isTruncated}, Total available: ${totalRecords}`)

    return {
      insightId,
      files,
      totalRecords,
      totalSources: files.length
    }
  }

  /**
   * Parse baseline_time_period to extract year(s) for filtering
   * Examples:
   *   "2024" → [2024]
   *   "2023-2024 Avg" → [2023, 2024]
   *   "Q1-Q2 2024" → [2024]
   */
  private parseBaselineTimePeriod(baselinePeriod: string | null | undefined): number[] | null {
    if (!baselinePeriod) return null

    const years: number[] = []
    
    // Extract all 4-digit years from the string
    const yearMatches = baselinePeriod.match(/\b(20\d{2})\b/g)
    if (yearMatches) {
      yearMatches.forEach(year => {
        const yearNum = parseInt(year, 10)
        if (!years.includes(yearNum)) {
          years.push(yearNum)
        }
      })
    }

    return years.length > 0 ? years.sort() : null
  }

  /**
   * Convert internal filters to PivotTableFilters format
   * IMPORTANT: Normalize supplier names to match baanspending database format
   * 
   * This ensures pivot tables respect the same filters as primary evidence:
   * - For SUPPLIER_FOCUSED insights: filters by specific suppliers
   * - For CATEGORY_FOCUSED insights: filters by categories/commodities, shows all matching suppliers
   * - Time period filters (year, quarter, month) are always applied
   */
  private convertToPivotFilters(filters: any): PivotTableFilters {
    const pivotFilters: PivotTableFilters = {}

    if (filters.suppliers) {
      // Normalize supplier names by removing country/ID suffixes
      pivotFilters.suppliers = filters.suppliers.map((s: string) => this.normalizeSupplierName(s))
      console.log(`[EvidenceGenerator] Pivot filter: suppliers =`, pivotFilters.suppliers)
    }
    if (filters.commodities) {
      pivotFilters.commodities = filters.commodities
      console.log(`[EvidenceGenerator] Pivot filter: commodities =`, pivotFilters.commodities)
    }
    if (filters.categories) {
      pivotFilters.categories = filters.categories
      console.log(`[EvidenceGenerator] Pivot filter: categories =`, pivotFilters.categories)
    }
    // Pass through years array for baseline-aligned filtering
    if (filters.years && filters.years.length > 0) {
      pivotFilters.years = filters.years
      console.log(`[EvidenceGenerator] Pivot filter: years =`, pivotFilters.years)
    } else if (filters.year) {
      // Fallback to single year filter (legacy support)
      pivotFilters.year = filters.year
      console.log(`[EvidenceGenerator] Pivot filter: year =`, pivotFilters.year)
    }
    if (filters.quarter) {
      pivotFilters.quarter = filters.quarter
      console.log(`[EvidenceGenerator] Pivot filter: quarter =`, pivotFilters.quarter)
    }
    if (filters.month) {
      pivotFilters.month = filters.month
      console.log(`[EvidenceGenerator] Pivot filter: month =`, pivotFilters.month)
    }
    if (filters.costCenters) {
      pivotFilters.costCenters = filters.costCenters
      console.log(`[EvidenceGenerator] Pivot filter: costCenters =`, pivotFilters.costCenters)
    }

    console.log(`[EvidenceGenerator] Converted to pivot filters:`, pivotFilters)
    return pivotFilters
  }

  /**
   * Save pivot table result to CSV and upload to object storage
   */
  private async savePivotTableToCSV(
    pivotResult: PivotTableResult,
    insightId: number,
    pivotType: string
  ): Promise<EvidenceFile> {
    // Format pivot table as CSV
    const csvData: any[] = []
    
    // Add header row
    const headerRow: any = {}
    pivotResult.headers.forEach((header, index) => {
      headerRow[header] = header
    })
    
    // Add data rows
    for (const row of pivotResult.rows) {
      const rowData: any = {}
      pivotResult.headers.forEach((header, index) => {
        rowData[header] = row[index]
      })
      csvData.push(rowData)
    }
    
    // Add metadata rows
    csvData.push({})
    csvData.push({
      [pivotResult.headers[0]]: 'Validation Status',
      [pivotResult.headers[1]]: pivotResult.validationStatus
    })
    csvData.push({
      [pivotResult.headers[0]]: 'Expected Baseline',
      [pivotResult.headers[1]]: pivotResult.expectedBaseline
    })
    csvData.push({
      [pivotResult.headers[0]]: 'Actual Grand Total',
      [pivotResult.headers[1]]: pivotResult.grandTotal
    })

    // Generate CSV
    const csv = Papa.unparse(csvData)
    
    // Upload to storage
    const filePath = await this.uploadToStorage(insightId, pivotType, csv)
    
    // Count non-total rows
    const recordCount = pivotResult.rows.filter(row => 
      !String(row[0]).toLowerCase().includes('total') && 
      !String(row[0]).toLowerCase().includes('subtotal')
    ).length

    return {
      evidence_type: pivotType,
      file_path: filePath,
      record_count: recordCount,
      total_spend: pivotResult.grandTotal
    }
  }

  private extractFilters(evidenceData: any[]): any {
    const filters: any = {}

    // Extract suppliers
    const suppliers = evidenceData
      .filter(row => row.supplier && !row._summary_row)
      .map(row => row.supplier)
      .filter(Boolean)
    if (suppliers.length > 0) {
      filters.suppliers = [...new Set(suppliers)]
    }

    // Extract commodities
    const commodities = evidenceData
      .filter(row => row.commodity && !row._summary_row)
      .map(row => row.commodity)
      .filter(Boolean)
    if (commodities.length > 0) {
      filters.commodities = [...new Set(commodities)]
    }

    // Extract cost centers
    const costCenters = evidenceData
      .filter(row => row.cost_center && !row._summary_row)
      .map(row => row.cost_center)
      .filter(Boolean)
    if (costCenters.length > 0) {
      filters.costCenters = [...new Set(costCenters)]
    }

    // Extract HFM entities
    const hfmEntities = evidenceData
      .filter(row => row.hfm_entity && !row._summary_row)
      .map(row => row.hfm_entity)
      .filter(Boolean)
    if (hfmEntities.length > 0) {
      filters.hfmEntities = [...new Set(hfmEntities)]
    }

    // Extract FIM accounts
    const fimAccounts = evidenceData
      .filter(row => row.fim_account && !row._summary_row)
      .map(row => row.fim_account)
      .filter(Boolean)
    if (fimAccounts.length > 0) {
      filters.fimAccounts = [...new Set(fimAccounts)]
    }

    // Extract time period from summary
    const summaryRow = evidenceData.find(row => row._summary_row === true)
    if (summaryRow) {
      if (summaryRow.year) filters.year = summaryRow.year
      if (summaryRow.quarter) filters.quarter = summaryRow.quarter
      if (summaryRow.month) filters.month = summaryRow.month
    }

    return filters
  }

  private async enhanceFiltersWithCommodityDetection(filters: any, insightTitle: string): Promise<void> {
    if (filters.suppliers && filters.suppliers.length > 0 && !filters.commodities) {
      try {
        const result = await Database.query(
          `SELECT commodity, 
                  SUM(reporting_total::numeric) as total_spend,
                  COUNT(*) as transaction_count
           FROM baanspending
           WHERE supplier = ANY($1)
           GROUP BY commodity
           ORDER BY total_spend DESC
           LIMIT 5`,
          [filters.suppliers]
        )

        if (result.rows.length > 0) {
          const primaryCommodity = result.rows[0].commodity
          const commodities = result.rows.map(row => row.commodity)
          
          const insightTitleLower = insightTitle.toLowerCase()
          
          if (insightTitleLower.includes('freight') || insightTitleLower.includes('logistics')) {
            const freightCommodities = commodities.filter(c => 
              c && (c.toLowerCase().includes('freight') || 
                    c.toLowerCase().includes('3pl') ||
                    c.toLowerCase().includes('logistics') ||
                    c.toLowerCase().includes('shipping'))
            )
            if (freightCommodities.length > 0) {
              filters.commodities = freightCommodities
              console.log(`[EvidenceGenerator] Auto-detected freight commodities:`, freightCommodities)
            }
          } else if (insightTitleLower.includes('construction')) {
            const constructionCommodities = commodities.filter(c => 
              c && c.toLowerCase().includes('construction')
            )
            if (constructionCommodities.length > 0) {
              filters.commodities = constructionCommodities
            }
          } else {
            filters.commodities = [primaryCommodity]
            console.log(`[EvidenceGenerator] Auto-detected primary commodity:`, primaryCommodity)
          }
        }
      } catch (error) {
        console.error(`[EvidenceGenerator] Error in commodity detection:`, error)
      }
    }
  }

  /**
   * Builds SQL WHERE clause for description pattern matching
   * @param descriptionPatterns - Object with include and exclude pattern arrays
   * @param descriptionColumn - Name of the description column to filter
   * @param params - Array to add parameters to
   * @param paramIndex - Current parameter index
   * @returns Object with clause string and updated paramIndex
   */
  private buildDescriptionPatternClause(
    descriptionPatterns: { include?: string[], exclude?: string[] },
    descriptionColumn: string,
    params: any[],
    paramIndex: number
  ): { clause: string, paramIndex: number } {
    const clauses: string[] = []

    // Handle include patterns
    if (descriptionPatterns.include && descriptionPatterns.include.length > 0) {
      const patterns = descriptionPatterns.include.map(p => `%${p.toLowerCase()}%`)
      clauses.push(`LOWER(${descriptionColumn}) LIKE ANY($${paramIndex})`)
      params.push(patterns)
      paramIndex++
    }

    // Handle exclude patterns
    if (descriptionPatterns.exclude && descriptionPatterns.exclude.length > 0) {
      const patterns = descriptionPatterns.exclude.map(p => `%${p.toLowerCase()}%`)
      clauses.push(`LOWER(${descriptionColumn}) NOT LIKE ALL($${paramIndex})`)
      params.push(patterns)
      paramIndex++
    }

    const clause = clauses.length > 0 ? `(${clauses.join(' AND ')})` : ''
    return { clause, paramIndex }
  }

  /**
   * Normalize supplier name by removing country/ID suffix (e.g., "_US_70345775")
   * Baan database stores plain names without suffixes
   */
  private normalizeSupplierName(supplier: string): string {
    // Remove pattern like "_US_<id>", "_GB_<id>", etc.
    return supplier.replace(/_[A-Z]{2}_\d+$/, '').trim()
  }

  /**
   * Generate evidence from the appropriate data source and return both file metadata and transactions
   * This allows reusing the filtered transactions for validation pivot generation
   * 
   * @param insightId - The insight ID
   * @param filters - Normalized filter criteria
   * @param evidenceType - Evidence type: 'baanspending', 'coupaspending', or 'procurement_to_pay'
   */
  private async generateBaanSpendingEvidenceWithTransactions(
    insightId: number, 
    filters: any,
    evidenceType: string = 'baanspending'
  ): Promise<{ file: EvidenceFile | null; transactions: any[] }> {
    try {
      const conditions: string[] = []
      const params: any[] = []
      let paramIndex = 1

      // Determine which fact table to query based on evidenceType selected by FactTableRouter
      let table: string
      
      if (evidenceType.startsWith('fact_')) {
        table = evidenceType
        console.log(`[EvidenceGenerator] 🎯 Using fact table: ${table} (selected by FactTableRouter)`)
      } else {
        // Fallback for legacy evidence types (should not happen with new system)
        console.warn(`[EvidenceGenerator] ⚠️ Legacy evidence type detected: ${evidenceType}, defaulting to fact_full_hierarchy`)
        table = 'fact_full_hierarchy'
      }
      
      // Apply HFM filters (all fact tables support these)
      if (filters.hfm_cost_groups || filters.hfmCostGroups) {
        const costGroups = filters.hfm_cost_groups || filters.hfmCostGroups
        conditions.push(`hfm_cost_group = ANY($${paramIndex})`)
        params.push(costGroups)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: HFM Cost Groups =`, costGroups)
      }

      if (filters.hfm_entities || filters.hfmEntities || filters.entity) {
        const entities = filters.hfm_entities || filters.hfmEntities || (filters.entity ? [filters.entity] : null)
        if (entities) {
          conditions.push(`hfm_entity = ANY($${paramIndex})`)
          params.push(entities)
          paramIndex++
          console.log(`[EvidenceGenerator] Filter: HFM Entities =`, entities)
        }
      }

      if (filters.cost_groups && !filters.hfm_cost_groups) {
        conditions.push(`hfm_cost_group = ANY($${paramIndex})`)
        params.push(filters.cost_groups)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: Cost Groups =`, filters.cost_groups)
      }

      if (filters.accounts) {
        conditions.push(`account = ANY($${paramIndex})`)
        params.push(filters.accounts)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: Accounts =`, filters.accounts)
      }
      
      if (filters.costCenters) {
        conditions.push(`cost_center = ANY($${paramIndex})`)
        params.push(filters.costCenters)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: Cost Centers =`, filters.costCenters)
      }

      // Use ILIKE for partial supplier matching (supports SUPPLIER_FOCUSED insights)
      if (filters.suppliers && filters.suppliers.length > 0) {
        const supplierConditions = filters.suppliers.map((supplier: string) => {
          // Normalize supplier name by stripping country/ID suffix
          const normalizedSupplier = this.normalizeSupplierName(supplier)
          const condition = `supplier ILIKE $${paramIndex}`
          params.push(`%${normalizedSupplier}%`)
          paramIndex++
          return condition
        })
        conditions.push(`(${supplierConditions.join(' OR ')})`)
      }

      // Prefer commodities over categories (commodities are more specific)
      // Use ILIKE for partial matching to handle variations in commodity names
      if (filters.commodities && filters.commodities.length > 0) {
        const commodityConditions = filters.commodities.map((commodity: string) => {
          const condition = `commodity ILIKE $${paramIndex}`
          params.push(`%${commodity}%`)
          paramIndex++
          return condition
        })
        conditions.push(`(${commodityConditions.join(' OR ')})`)
      } else if (filters.categories && filters.categories.length > 0) {
        // Use ILIKE for partial category matching (supports CATEGORY_FOCUSED insights)
        const categoryConditions = filters.categories.map((category: string) => {
          const condition = `commodity ILIKE $${paramIndex}`
          params.push(`%${category}%`)
          paramIndex++
          return condition
        })
        conditions.push(`(${categoryConditions.join(' OR ')})`)
      }

      // Handle year filtering (single year or array of years for baseline matching)
      if (filters.years && filters.years.length > 0) {
        // Use IN clause for multiple years (e.g., "2023-2024 Avg" baselines)
        conditions.push(`fiscal_year = ANY($${paramIndex})`)
        params.push(filters.years)
        paramIndex++
      } else if (filters.year) {
        // Fallback to single year filter (legacy support)
        conditions.push(`fiscal_year = $${paramIndex}`)
        params.push(filters.year)
        paramIndex++
      }

      // Apply quarter filter for TEMPORAL_FOCUSED insights
      if (filters.quarters && filters.quarters.length > 0) {
        conditions.push(`fiscal_quarter = ANY($${paramIndex})`)
        params.push(filters.quarters)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: Quarters =`, filters.quarters)
      } else if (filters.quarter) {
        conditions.push(`fiscal_quarter = $${paramIndex}`)
        params.push(filters.quarter)
        paramIndex++
        console.log(`[EvidenceGenerator] Filter: Quarter =`, filters.quarter)
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

      // Build hierarchy breadcrumb for fact tables (Entity → Cost Group → Cost Center → Commodity → Supplier)
      const hierarchyBreadcrumb = table.startsWith('fact_') ? `
        CONCAT_WS(' → ',
          NULLIF(hfm_entity, ''),
          NULLIF(hfm_cost_group, ''),
          NULLIF(cost_center, ''),
          NULLIF(commodity, ''),
          NULLIF(supplier, '')
        )
      ` : 'NULL'

      const query = `
        SELECT 
          fiscal_day as invoice_created_date,
          fiscal_year as year,
          fiscal_month as month,
          fiscal_quarter as quarter,
          commodity,
          supplier,
          amount_yearly as reporting_total,
          hfm_entity,
          hfm_cost_group,
          cost_center,
          account,
          fim_account,
          spend_classification,
          ${hierarchyBreadcrumb} as hierarchy_breadcrumb,
          data_source as tier_classification
        FROM ${table}
        ${whereClause}
        ORDER BY amount_yearly DESC NULLS LAST
      `

      const result = await Database.query(query, params)

      if (result.rows.length === 0) {
        console.warn(`[EvidenceGenerator] ⚠️ No records found for insight #${insightId} in ${table}`)
        console.warn(`[EvidenceGenerator] Filters:`, JSON.stringify(filters, null, 2))
        console.warn(`[EvidenceGenerator] Query:`, query)
        console.warn(`[EvidenceGenerator] Params:`, params)
        return { file: null, transactions: [] }
      }

      const totalSpend = result.rows.reduce((sum, row) => sum + (parseFloat(row.reporting_total || 0)), 0)
      
      // CRITICAL FIX: For averaged baselines, divide total by year count to get comparable baseline
      // This ensures the total_spend in evidence files matches the baseline calculation methodology
      const comparableTotalSpend = filters.isAveragedBaseline && filters.baselineYearsCount > 1
        ? totalSpend / filters.baselineYearsCount
        : totalSpend
      
      const csv = Papa.unparse(result.rows)
      const filePath = await this.uploadToStorage(insightId, evidenceType, csv)

      const file: EvidenceFile = {
        evidence_type: evidenceType,
        file_path: filePath,
        record_count: result.rows.length,
        total_spend: comparableTotalSpend
      }

      console.log(`[EvidenceGenerator] ✅ Generated evidence from ${table}: ${result.rows.length} records, $${totalSpend.toFixed(2)}${filters.isAveragedBaseline ? ` (comparable: $${comparableTotalSpend.toFixed(2)})` : ''}`)

      // Return both file metadata and raw transactions for validation pivot generation
      return { 
        file,
        transactions: result.rows 
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating Baan spending:`, error)
      return { file: null, transactions: [] }
    }
  }

  /**
   * Generate validation pivot table by supplier from filtered transactions
   * This matches the client-side pivot table generation for CFO-grade validation
   */
  private async generateValidationPivotSupplier(
    transactions: any[],
    insightId: number
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) {
      return null
    }

    try {
      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        const supplier = tx.supplier || 'Unknown Supplier'
        const amount = parseFloat(tx.reporting_total || 0)

        if (isNaN(amount) || amount === 0) return

        if (!groups.has(supplier)) {
          groups.set(supplier, { count: 0, total: 0 })
        }

        const group = groups.get(supplier)!
        group.count++
        group.total += amount
      })

      const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)

      const rows: any[] = Array.from(groups.entries())
        .map(([dimension, data]) => ({
          dimension,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
          averageTransaction: data.count > 0 ? data.total / data.count : 0
        }))
        .filter(row => row.totalAmount > 0 && row.transactionCount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)

      // Calculate totals for Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const avgTransaction = totalCount > 0 ? totalAmount / totalCount : 0

      // Format as CSV with Grand Total row at bottom
      const csvData = [
        { dimension: 'Supplier', transactionCount: 'Transaction Count', totalAmount: 'Total Amount', percentage: '% of Total', averageTransaction: 'Avg Transaction' },
        ...rows.map(row => ({
          dimension: row.dimension,
          transactionCount: row.transactionCount,
          totalAmount: row.totalAmount.toFixed(2),
          percentage: row.percentage.toFixed(2),
          averageTransaction: row.averageTransaction.toFixed(2)
        })),
        // Add Grand Total row
        {
          dimension: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount.toFixed(2),
          percentage: '100.00',
          averageTransaction: avgTransaction.toFixed(2)
        }
      ]

      const csv = Papa.unparse(csvData)
      const filePath = await this.uploadToStorage(insightId, 'validation_pivot_supplier', csv)

      return {
        evidence_type: 'validation_pivot_supplier',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating supplier pivot:`, error)
      return null
    }
  }

  /**
   * Generate validation pivot table by month from filtered transactions
   * This matches the client-side pivot table generation for CFO-grade validation
   */
  private async generateValidationPivotMonth(
    transactions: any[],
    insightId: number
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) {
      return null
    }

    try {
      const monthNames = [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'
      ]

      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        const monthIndex = typeof tx.month === 'number' ? tx.month : parseInt(tx.month, 10)
        const month = monthNames[monthIndex - 1] || 'Unknown Month'
        const amount = parseFloat(tx.reporting_total || 0)

        if (isNaN(amount) || amount === 0) return

        if (!groups.has(month)) {
          groups.set(month, { count: 0, total: 0 })
        }

        const group = groups.get(month)!
        group.count++
        group.total += amount
      })

      const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)

      const rows: any[] = Array.from(groups.entries())
        .map(([dimension, data]) => ({
          dimension,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: totalAmount > 0 ? (data.total / totalAmount) * 100 : 0,
          averageTransaction: data.count > 0 ? data.total / data.count : 0
        }))
        .filter(row => row.totalAmount > 0 && row.transactionCount > 0)

      // Sort by month chronologically
      rows.sort((a, b) => {
        const aIndex = monthNames.findIndex(m => a.dimension.includes(m))
        const bIndex = monthNames.findIndex(m => b.dimension.includes(m))
        if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
        return a.dimension.localeCompare(b.dimension)
      })

      // Calculate totals for Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const avgTransaction = totalCount > 0 ? totalAmount / totalCount : 0

      // Format as CSV with Grand Total row at bottom
      const csvData = [
        { dimension: 'Month', transactionCount: 'Transaction Count', totalAmount: 'Total Amount', percentage: '% of Total', averageTransaction: 'Avg Transaction' },
        ...rows.map(row => ({
          dimension: row.dimension,
          transactionCount: row.transactionCount,
          totalAmount: row.totalAmount.toFixed(2),
          percentage: row.percentage.toFixed(2),
          averageTransaction: row.averageTransaction.toFixed(2)
        })),
        // Add Grand Total row
        {
          dimension: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount.toFixed(2),
          percentage: '100.00',
          averageTransaction: avgTransaction.toFixed(2)
        }
      ]

      const csv = Papa.unparse(csvData)
      const filePath = await this.uploadToStorage(insightId, 'validation_pivot_month', csv)

      return {
        evidence_type: 'validation_pivot_month',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating month pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_supplier table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   */
  private async generatePivotSupplierFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        const supplier = tx.supplier || 'Unknown Supplier'
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(supplier)) {
          groups.set(supplier, { count: 0, total: 0 })
        }
        const group = groups.get(supplier)!
        group.count++
        group.total += amount
      })

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotSupplier] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([supplier, data]) => ({
          supplier,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)
        .slice(0, 50) // Top 50 suppliers

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      
      const rowsWithTotal = [
        ...rows,
        {
          supplier: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_supplier', csv)

      return {
        evidence_type: 'pivot_supplier',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating supplier pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_commodity table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   */
  private async generatePivotCommodityFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        const commodity = tx.commodity || 'Unknown Commodity'
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(commodity)) {
          groups.set(commodity, { count: 0, total: 0 })
        }
        const group = groups.get(commodity)!
        group.count++
        group.total += amount
      })

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotCommodity] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([commodity, data]) => ({
          commodity,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      
      const rowsWithTotal = [
        ...rows,
        {
          commodity: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_commodity', csv)

      return {
        evidence_type: 'pivot_commodity',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating commodity pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_year_quarter table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   */
  private async generatePivotYearQuarterFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        const year = tx.year || 'Unknown'
        const quarter = tx.quarter || 'Unknown'
        const key = `${year}-${quarter}`
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(key)) {
          groups.set(key, { count: 0, total: 0 })
        }
        const group = groups.get(key)!
        group.count++
        group.total += amount
      })

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotYearQuarter] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([period, data]) => ({
          period,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => a.period.localeCompare(b.period))

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      
      const rowsWithTotal = [
        ...rows,
        {
          period: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_year_quarter', csv)

      return {
        evidence_type: 'pivot_year_quarter',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating year/quarter pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_category_group table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   */
  private async generatePivotCategoryGroupFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        // Use chart_of_accounts or commodity as category
        const category = tx.chart_of_accounts || tx.commodity || 'Unknown Category'
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(category)) {
          groups.set(category, { count: 0, total: 0 })
        }
        const group = groups.get(category)!
        group.count++
        group.total += amount
      })

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotCategoryGroup] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([category, data]) => ({
          category,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      
      const rowsWithTotal = [
        ...rows,
        {
          category: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_category_group', csv)

      return {
        evidence_type: 'pivot_category_group',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating category group pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_entity table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   * Only generates if transactions contain HFM entity data (coupa_hfm_entity or hfm_entity)
   */
  private async generatePivotEntityFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      // Check if transactions have HFM entity column
      const hasEntityColumn = transactions.some(tx => 
        tx.coupa_hfm_entity !== undefined || tx.hfm_entity !== undefined
      )

      if (!hasEntityColumn) {
        console.log(`[EvidenceGenerator] Skipping pivot_entity - no HFM entity column in transactions`)
        return null
      }

      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        // Handle table-specific column names: coupa_hfm_entity (P2P) or hfm_entity (Coupa)
        const entity = tx.coupa_hfm_entity || tx.hfm_entity || 'Unknown Entity'
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(entity)) {
          groups.set(entity, { count: 0, total: 0 })
        }
        const group = groups.get(entity)!
        group.count++
        group.total += amount
      })

      // Skip if no valid entity groups found
      if (groups.size === 0) {
        console.log(`[EvidenceGenerator] Skipping pivot_entity - no valid entity values found`)
        return null
      }

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotEntity] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([entity, data]) => ({
          entity,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0,
          averageTransaction: data.count > 0 ? data.total / data.count : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      const avgTransaction = totalCount > 0 ? totalAmount / totalCount : 0
      
      const rowsWithTotal = [
        ...rows,
        {
          entity: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage,
          averageTransaction: avgTransaction
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_entity', csv)

      console.log(`[EvidenceGenerator] Generated pivot_entity: ${rows.length} entities, total: $${totalAmount.toFixed(2)}`)

      return {
        evidence_type: 'pivot_entity',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating entity pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_cost_group table from filtered transactions
   * CRITICAL: Handles averaged baselines correctly by dividing raw totals by year count
   * Only generates if transactions contain HFM cost group data (coupa_hfm_cost_group or hfm_cost_group)
   */
  private async generatePivotCostGroupFromTransactions(
    transactions: any[],
    insightId: number,
    baseline: number,
    pivotContext: { isAveragedBaseline: boolean; baselineYearsCount: number }
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      // Check if transactions have HFM cost group column
      const hasCostGroupColumn = transactions.some(tx => 
        tx.coupa_hfm_cost_group !== undefined || tx.hfm_cost_group !== undefined
      )

      if (!hasCostGroupColumn) {
        console.log(`[EvidenceGenerator] Skipping pivot_cost_group - no HFM cost group column in transactions`)
        return null
      }

      const groups = new Map<string, { count: number; total: number }>()

      transactions.forEach(tx => {
        // Handle table-specific column names: coupa_hfm_cost_group (P2P) or hfm_cost_group (Coupa)
        const costGroup = tx.coupa_hfm_cost_group || tx.hfm_cost_group || 'Unknown Cost Group'
        const amount = parseFloat(tx.reporting_total || 0)
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(costGroup)) {
          groups.set(costGroup, { count: 0, total: 0 })
        }
        const group = groups.get(costGroup)!
        group.count++
        group.total += amount
      })

      // Skip if no valid cost group values found
      if (groups.size === 0) {
        console.log(`[EvidenceGenerator] Skipping pivot_cost_group - no valid cost group values found`)
        return null
      }

      // Calculate raw total
      let totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      
      // CRITICAL FIX: For averaged baselines, divide by year count to match baseline calculation
      if (pivotContext.isAveragedBaseline && pivotContext.baselineYearsCount > 1) {
        totalAmount = totalAmount / pivotContext.baselineYearsCount
        console.log(`[PivotCostGroup] Averaged baseline detected: dividing total by ${pivotContext.baselineYearsCount} years`)
        
        // Also adjust each group's total for the CSV
        groups.forEach((data, key) => {
          data.total = data.total / pivotContext.baselineYearsCount
        })
      }

      const rows = Array.from(groups.entries())
        .map(([costGroup, data]) => ({
          costGroup,
          transactionCount: data.count,
          totalAmount: data.total,
          percentage: baseline > 0 ? (data.total / baseline) * 100 : 0,
          averageTransaction: data.count > 0 ? data.total / data.count : 0
        }))
        .filter(row => row.totalAmount > 0)
        .sort((a, b) => b.totalAmount - a.totalAmount)

      // Add Grand Total row
      const totalCount = rows.reduce((sum, row) => sum + row.transactionCount, 0)
      const totalPercentage = rows.reduce((sum, row) => sum + row.percentage, 0)
      const avgTransaction = totalCount > 0 ? totalAmount / totalCount : 0
      
      const rowsWithTotal = [
        ...rows,
        {
          costGroup: '**Grand Total**',
          transactionCount: totalCount,
          totalAmount: totalAmount,
          percentage: totalPercentage,
          averageTransaction: avgTransaction
        }
      ]

      const csv = Papa.unparse(rowsWithTotal)
      const filePath = await this.uploadToStorage(insightId, 'pivot_cost_group', csv)

      console.log(`[EvidenceGenerator] Generated pivot_cost_group: ${rows.length} cost groups, total: $${totalAmount.toFixed(2)}`)

      return {
        evidence_type: 'pivot_cost_group',
        file_path: filePath,
        record_count: rows.length,
        total_spend: totalAmount
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating cost group pivot:`, error)
      return null
    }
  }

  /**
   * Generate pivot_yearly table from filtered transactions
   * Groups transactions by year extracted from transaction_date
   * Calculates: count, total spend, avg transaction size, percentage of total
   */
  private async generatePivotYearlyFromTransactions(
    transactions: any[],
    insightId: number
  ): Promise<EvidenceFile | null> {
    if (!transactions || transactions.length === 0) return null

    try {
      const groups = new Map<number, { count: number; total: number }>()
      let skippedCount = 0

      transactions.forEach(tx => {
        // Extract year from various field formats
        let year: number | null = null
        
        // Try to get year from pre-extracted 'year' field (handles: 'year', 'baan_year', 'fiscal_year_number')
        if (tx.year || tx.baan_year || tx.fiscal_year_number) {
          year = parseInt(tx.year || tx.baan_year || tx.fiscal_year_number, 10)
        } 
        // Fall back to extracting from date fields (handles both regular and baan-prefixed fields)
        else if (tx.invoice_date || tx.invoice_created_date || tx.transaction_date || 
                 tx.baan_invoice_date || tx.baan_invoice_created_date) {
          try {
            const dateStr = tx.invoice_date || tx.invoice_created_date || tx.transaction_date ||
                           tx.baan_invoice_date || tx.baan_invoice_created_date
            const date = new Date(dateStr)
            year = date.getFullYear()
          } catch (error) {
            const dateStr = tx.invoice_date || tx.invoice_created_date || tx.transaction_date ||
                           tx.baan_invoice_date || tx.baan_invoice_created_date
            console.warn(`[YearlyPivot] Failed to parse date ${dateStr}, skipping`)
            skippedCount++
            return
          }
        } else {
          skippedCount++
          return
        }
        
        // Validate year is reasonable (between 2023-2025)
        if (isNaN(year) || year < 2023 || year > 2025) {
          console.warn(`[YearlyPivot] Invalid year ${year}, skipping`)
          skippedCount++
          return
        }

        const amount = parseFloat(
          tx.reporting_total || 
          tx.baan_reporting_total || 
          tx.coa_reporting_total ||
          tx.coupa_reporting_total ||
          tx.amount || 
          0
        )
        if (isNaN(amount) || amount === 0) return

        if (!groups.has(year)) {
          groups.set(year, { count: 0, total: 0 })
        }
        const group = groups.get(year)!
        group.count++
        group.total += amount
      })

      if (skippedCount > 0) {
        console.log(`[YearlyPivot] Skipped ${skippedCount} transactions with missing/invalid dates`)
      }

      // Calculate grand total
      const grandTotal = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
      const grandCount = Array.from(groups.values()).reduce((sum, g) => sum + g.count, 0)

      // Guard: Return null if no valid transactions remain
      if (grandCount === 0 || grandTotal === 0 || groups.size === 0) {
        console.warn(`[YearlyPivot] No valid transactions with year/amount data, skipping yearly pivot generation`)
        return null
      }

      // Build rows sorted by year
      const rows = Array.from(groups.entries())
        .map(([year, data]) => ({
          Year: year.toString(),
          'Transaction Count': data.count,
          'Total Spend': data.total.toFixed(2),
          'Avg Transaction Size': data.count > 0 ? (data.total / data.count).toFixed(2) : '0.00',
          'Percentage of Total': grandTotal > 0 ? ((data.total / grandTotal) * 100).toFixed(1) : '0.0'
        }))
        .sort((a, b) => parseInt(a.Year) - parseInt(b.Year))

      // Add Grand Total row
      rows.push({
        Year: '**Grand Total**',
        'Transaction Count': grandCount,
        'Total Spend': grandTotal.toFixed(2),
        'Avg Transaction Size': grandCount > 0 ? (grandTotal / grandCount).toFixed(2) : '0.00',
        'Percentage of Total': '100.0'
      })

      const csv = Papa.unparse(rows)
      const filePath = await this.uploadToStorage(insightId, 'pivot_yearly', csv)

      console.log(`[EvidenceGenerator] Generated pivot_yearly: ${rows.length - 1} years, total: $${grandTotal.toFixed(2)}`)

      return {
        evidence_type: 'pivot_yearly',
        file_path: filePath,
        record_count: rows.length - 1, // Exclude Total row from count
        total_spend: grandTotal
      }
    } catch (error) {
      console.error(`[EvidenceGenerator] Error generating yearly pivot:`, error)
      return null
    }
  }

  private async uploadToStorage(insightId: number, evidenceType: string, csvContent: string): Promise<string> {
    try {
      const privateDir = this.objectStorage.getPrivateObjectDir()
      const timestamp = Date.now()
      const filename = `insight_${insightId}_${evidenceType}_${timestamp}.csv`
      const fullPath = `${privateDir}/evidence/insight_${insightId}/${filename}`

      // Parse path to get bucket and object name
      const pathParts = fullPath.split('/')
      const bucketName = pathParts[1]
      const objectName = pathParts.slice(2).join('/')

      // Upload to object storage
      const bucket = objectStorageClient.bucket(bucketName)
      const file = bucket.file(objectName)

      await file.save(csvContent, {
        contentType: 'text/csv',
        metadata: {
          metadata: {
            insightId: insightId.toString(),
            evidenceType,
            generatedAt: new Date().toISOString()
          }
        }
      })

      console.log(`[EvidenceGenerator] Uploaded ${evidenceType} to ${fullPath}`)
      return fullPath
    } catch (error) {
      console.error(`[EvidenceGenerator] Error uploading to storage:`, error)
      throw error
    }
  }

  async generateEvidenceForAllInsights(): Promise<EvidenceGeneratorResult[]> {
    console.log('[EvidenceGenerator] Generating evidence for all insights')

    // Get all insights
    const result = await Database.query(
      `SELECT id FROM ai_insights ORDER BY id ASC`
    )

    const results: EvidenceGeneratorResult[] = []

    for (const row of result.rows) {
      try {
        const evidenceResult = await this.generateEvidenceForInsight(row.id)
        results.push(evidenceResult)
      } catch (error) {
        console.error(`[EvidenceGenerator] Failed to generate evidence for insight #${row.id}:`, error)
      }
    }

    return results
  }
}
