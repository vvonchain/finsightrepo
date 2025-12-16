import 'server-only'
import Database from '@/lib/database'
import { EmbeddingService } from '@/lib/embedding-service'

interface PopulationStats {
  dimensionEmbeddings: {
    hfm_entity: number
    hfm_cost_group: number
    fim_account: number
    cost_center: number
    gl_account: number
    commodity: number
    supplier: number
  }
  accountingTerminology: {
    gl_account: number
    cost_center: number
    commodity: number
    procurement_term: number
  }
  factTableEmbeddings: {
    fact_table: number
    materialized_view: number
    view: number
    dimension_table: number
  }
  errors: number
  totalProcessed: number
}

export class SemanticEmbeddingPopulator {
  private embeddingService: EmbeddingService
  
  constructor() {
    this.embeddingService = new EmbeddingService({
      provider: 'google',
      model: 'text-embedding-004',
      dimensions: 768,
      maxRetries: 3,
      enableCache: true
    })
  }
  
  async populateAllEmbeddings(): Promise<PopulationStats> {
    console.log('🚀 Starting comprehensive semantic embedding population...')
    
    const stats: PopulationStats = {
      dimensionEmbeddings: {
        hfm_entity: 0,
        hfm_cost_group: 0,
        fim_account: 0,
        cost_center: 0,
        gl_account: 0,
        commodity: 0,
        supplier: 0
      },
      accountingTerminology: {
        gl_account: 0,
        cost_center: 0,
        commodity: 0,
        procurement_term: 0
      },
      factTableEmbeddings: {
        fact_table: 0,
        materialized_view: 0,
        view: 0,
        dimension_table: 0
      },
      errors: 0,
      totalProcessed: 0
    }
    
    try {
      await Database.setupSemanticEmbeddingTables()
      
      await this.populateDimensionEmbeddings(stats)
      await this.populateAccountingTerminology(stats)
      await this.populateFactTableEmbeddings(stats)
      
      stats.totalProcessed = 
        Object.values(stats.dimensionEmbeddings).reduce((a, b) => a + b, 0) +
        Object.values(stats.accountingTerminology).reduce((a, b) => a + b, 0) +
        Object.values(stats.factTableEmbeddings).reduce((a, b) => a + b, 0)
      
      console.log('✅ Semantic embedding population completed!')
      console.log('📊 Final Statistics:', JSON.stringify(stats, null, 2))
      
      return stats
    } catch (error) {
      console.error('❌ Semantic embedding population failed:', error)
      throw error
    }
  }
  
  private async populateDimensionEmbeddings(stats: PopulationStats): Promise<void> {
    console.log('\n📁 Populating dimension_embeddings table...')
    const client = await Database.getClient()
    
    try {
      // 1. HFM Entities (from dim_hfm_entity)
      console.log('  Processing HFM entities...')
      const entitiesResult = await client.query(`
        SELECT entity_code, entity_name, parent_entity, hierarchy_level
        FROM dim_hfm_entity 
        ORDER BY entity_code
      `)
      
      for (const row of entitiesResult.rows) {
        try {
          const entityContext = `HFM Entity: ${row.entity_name} (${row.entity_code}). Parent: ${row.parent_entity || 'None'}. Hierarchy Level: ${row.hierarchy_level || 0}. ${this.getEntityContext(row.entity_code)}`
          const embedding = await this.embeddingService.generateEmbedding(entityContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['hfm_entity', row.entity_code, entityContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.hfm_entity++
        } catch (error) {
          console.error(`  Failed to process entity ${row.entity_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.hfm_entity} HFM entities`)
      
      // 2. HFM Cost Groups (from dim_hfm_cost_group)
      console.log('  Processing HFM cost groups...')
      const costGroupsResult = await client.query(`
        SELECT cost_group_code, cost_group_name, hfm_entity, description
        FROM dim_hfm_cost_group 
        ORDER BY cost_group_code
      `)
      
      for (const row of costGroupsResult.rows) {
        try {
          const costGroupContext = `HFM Cost Group: ${row.cost_group_name} (${row.cost_group_code}). Entity: ${row.hfm_entity}. ${row.description || 'Financial cost grouping for organizational expense management'}`
          const embedding = await this.embeddingService.generateEmbedding(costGroupContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['hfm_cost_group', row.cost_group_code, costGroupContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.hfm_cost_group++
        } catch (error) {
          console.error(`  Failed to process cost group ${row.cost_group_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.hfm_cost_group} HFM cost groups`)
      
      // 3. FIM Accounts (from dim_fim_account)
      console.log('  Processing FIM accounts...')
      const fimAccountsResult = await client.query(`
        SELECT fim_account_code, fim_account_name, hfm_entity, hfm_cost_group, account_type, description
        FROM dim_fim_account 
        ORDER BY fim_account_code
      `)
      
      for (const row of fimAccountsResult.rows) {
        try {
          const fimContext = `FIM Account: ${row.fim_account_name} (${row.fim_account_code}). Type: ${row.account_type}. Cost Group: ${row.hfm_cost_group}. Entity: ${row.hfm_entity}. ${row.description || 'Financial account for expense categorization'}`
          const embedding = await this.embeddingService.generateEmbedding(fimContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['fim_account', row.fim_account_code, fimContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.fim_account++
        } catch (error) {
          console.error(`  Failed to process FIM account ${row.fim_account_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.fim_account} FIM accounts`)
      
      // 4. Cost Centers (from dim_cost_center)
      console.log('  Processing cost centers...')
      const costCentersResult = await client.query(`
        SELECT cost_center_code, cost_center_name, hfm_entity, hfm_cost_group
        FROM dim_cost_center 
        ORDER BY cost_center_code
      `)
      
      for (const row of costCentersResult.rows) {
        try {
          const costCenterContext = `Cost Center: ${row.cost_center_name} (${row.cost_center_code}). Entity: ${row.hfm_entity}. Cost Group: ${row.hfm_cost_group}. Organizational cost center for expense tracking and budget management`
          const embedding = await this.embeddingService.generateEmbedding(costCenterContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['cost_center', row.cost_center_code, costCenterContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.cost_center++
        } catch (error) {
          console.error(`  Failed to process cost center ${row.cost_center_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.cost_center} cost centers`)
      
      // 5. GL Accounts (from dim_account)
      console.log('  Processing GL accounts...')
      const glAccountsResult = await client.query(`
        SELECT account_code, account_name, fim_account, account_category, account_type, description
        FROM dim_account 
        ORDER BY account_code
      `)
      
      for (const row of glAccountsResult.rows) {
        try {
          const glContext = `GL Account: ${row.account_name} (${row.account_code}). FIM Account: ${row.fim_account}. Category: ${row.account_category}. Type: ${row.account_type}. ${row.description || 'General Ledger account for financial transaction tracking'}`
          const embedding = await this.embeddingService.generateEmbedding(glContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['gl_account', row.account_code, glContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.gl_account++
        } catch (error) {
          console.error(`  Failed to process GL account ${row.account_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.gl_account} GL accounts`)
      
      // 6. Commodities (from dim_commodity)
      console.log('  Processing commodities...')
      const commoditiesResult = await client.query(`
        SELECT commodity_code, commodity_name, category
        FROM dim_commodity 
        ORDER BY commodity_code
      `)
      
      for (const row of commoditiesResult.rows) {
        try {
          const commodityContext = `Commodity: ${row.commodity_name} (${row.commodity_code}). Category: ${row.category}. ${this.getCommodityContext(row.commodity_name)}`
          const embedding = await this.embeddingService.generateEmbedding(commodityContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['commodity', row.commodity_code, commodityContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.commodity++
        } catch (error) {
          console.error(`  Failed to process commodity ${row.commodity_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.commodity} commodities`)
      
      // 7. Suppliers (from dim_supplier)
      console.log('  Processing suppliers...')
      const suppliersResult = await client.query(`
        SELECT supplier_code, supplier_name, commodity_category
        FROM dim_supplier 
        ORDER BY supplier_code
      `)
      
      for (const row of suppliersResult.rows) {
        try {
          const supplierContext = `Supplier: ${row.supplier_name} (${row.supplier_code}). Commodity Category: ${row.commodity_category}. Vendor or service provider for procurement`
          const embedding = await this.embeddingService.generateEmbedding(supplierContext)
          
          await client.query(`
            INSERT INTO dimension_embeddings (
              dimension_type, dimension_value, dimension_context, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (dimension_type, dimension_value) 
            DO UPDATE SET 
              dimension_context = EXCLUDED.dimension_context,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, ['supplier', row.supplier_code, supplierContext, `[${embedding.join(',')}]`])
          
          stats.dimensionEmbeddings.supplier++
        } catch (error) {
          console.error(`  Failed to process supplier ${row.supplier_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.dimensionEmbeddings.supplier} suppliers`)
      
    } finally {
      client.release()
    }
  }
  
  private async populateAccountingTerminology(stats: PopulationStats): Promise<void> {
    console.log('\n📚 Populating accounting_terminology_embeddings table...')
    const client = await Database.getClient()
    
    try {
      // 1. GL Account codes with descriptions from dim_account
      console.log('  Processing GL account terminology...')
      const glAccountsResult = await client.query(`
        SELECT account_code, account_name, account_category
        FROM dim_account
        ORDER BY account_code
      `)
      
      for (const row of glAccountsResult.rows) {
        try {
          const term = `${row.account_code} - ${row.account_name}`
          const definition = `General Ledger account: ${row.account_name} (Code: ${row.account_code}, Category: ${row.account_category})`
          const synonyms = [row.account_code, row.account_name, row.account_category]
          const embeddingText = `GL Account: ${term}. ${definition}`
          
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            INSERT INTO accounting_terminology_embeddings (
              term, category, definition, synonyms, embedding
            ) VALUES ($1, $2, $3, $4, $5::vector)
            ON CONFLICT (term) 
            DO UPDATE SET 
              category = EXCLUDED.category,
              definition = EXCLUDED.definition,
              synonyms = EXCLUDED.synonyms,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [term, 'gl_account', definition, synonyms, `[${embedding.join(',')}]`])
          
          stats.accountingTerminology.gl_account++
        } catch (error) {
          console.error(`  Failed to process GL account ${row.account_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.accountingTerminology.gl_account} GL account terms`)
      
      // 2. Cost center terminology from dim_cost_center
      console.log('  Processing cost center terminology...')
      const costCenterTermsResult = await client.query(`
        SELECT cost_center_code, cost_center_name
        FROM dim_cost_center
        ORDER BY cost_center_code
      `)
      
      for (const row of costCenterTermsResult.rows) {
        try {
          const term = `${row.cost_center_code} - ${row.cost_center_name}`
          const definition = `Organizational cost center: ${row.cost_center_name} (Code: ${row.cost_center_code})`
          const synonyms = [row.cost_center_code, row.cost_center_name]
          const embeddingText = `Cost Center: ${term}. ${definition}`
          
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            INSERT INTO accounting_terminology_embeddings (
              term, category, definition, synonyms, embedding
            ) VALUES ($1, $2, $3, $4, $5::vector)
            ON CONFLICT (term) 
            DO UPDATE SET 
              category = EXCLUDED.category,
              definition = EXCLUDED.definition,
              synonyms = EXCLUDED.synonyms,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [term, 'cost_center', definition, synonyms, `[${embedding.join(',')}]`])
          
          stats.accountingTerminology.cost_center++
        } catch (error) {
          console.error(`  Failed to process cost center term ${row.cost_center_code}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.accountingTerminology.cost_center} cost center terms`)
      
      // 3. Commodity categories with synonyms
      console.log('  Processing commodity categories with synonyms...')
      const commodityMappings = this.getCommoditySynonyms()
      
      for (const [commodity, synonyms] of Object.entries(commodityMappings)) {
        try {
          const definition = `Commodity category: ${commodity}. Also known as: ${synonyms.join(', ')}`
          const allTerms = [commodity, ...synonyms]
          const embeddingText = `Commodity: ${commodity}. Synonyms: ${synonyms.join(', ')}`
          
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            INSERT INTO accounting_terminology_embeddings (
              term, category, definition, synonyms, embedding
            ) VALUES ($1, $2, $3, $4, $5::vector)
            ON CONFLICT (term) 
            DO UPDATE SET 
              category = EXCLUDED.category,
              definition = EXCLUDED.definition,
              synonyms = EXCLUDED.synonyms,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [commodity, 'commodity', definition, allTerms, `[${embedding.join(',')}]`])
          
          stats.accountingTerminology.commodity++
        } catch (error) {
          console.error(`  Failed to process commodity ${commodity}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.accountingTerminology.commodity} commodity categories`)
      
      // 4. Common procurement terms
      console.log('  Processing procurement terms...')
      const procurementTerms = this.getProcurementTerms()
      
      for (const termData of procurementTerms) {
        try {
          const embeddingText = `${termData.term}: ${termData.definition}. Synonyms: ${termData.synonyms.join(', ')}`
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            INSERT INTO accounting_terminology_embeddings (
              term, category, definition, synonyms, embedding
            ) VALUES ($1, $2, $3, $4, $5::vector)
            ON CONFLICT (term) 
            DO UPDATE SET 
              category = EXCLUDED.category,
              definition = EXCLUDED.definition,
              synonyms = EXCLUDED.synonyms,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [
            termData.term,
            'procurement_term',
            termData.definition,
            termData.synonyms,
            `[${embedding.join(',')}]`
          ])
          
          stats.accountingTerminology.procurement_term++
        } catch (error) {
          console.error(`  Failed to process procurement term ${termData.term}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed ${stats.accountingTerminology.procurement_term} procurement terms`)
      
    } finally {
      client.release()
    }
  }
  
  private async populateFactTableEmbeddings(stats: PopulationStats): Promise<void> {
    console.log('\n🗃️  Populating fact_table_embeddings table...')
    const client = await Database.getClient()
    
    try {
      const tableDefinitions = this.getTableDefinitions()
      
      for (const table of tableDefinitions) {
        try {
          const embeddingText = table.embedding_text
          const embedding = await this.embeddingService.generateEmbedding(embeddingText)
          
          await client.query(`
            INSERT INTO fact_table_embeddings (
              fact_table_name, embedding_type, embedding_text, embedding
            ) VALUES ($1, $2, $3, $4::vector)
            ON CONFLICT (fact_table_name, embedding_type) 
            DO UPDATE SET 
              embedding_text = EXCLUDED.embedding_text,
              embedding = EXCLUDED.embedding,
              updated_at = NOW()
          `, [
            table.fact_table_name,
            table.embedding_type,
            embeddingText,
            `[${embedding.join(',')}]`
          ])
          
          stats.factTableEmbeddings[table.embedding_type as keyof typeof stats.factTableEmbeddings]++
        } catch (error) {
          console.error(`  Failed to process ${table.embedding_type} ${table.fact_table_name}:`, error)
          stats.errors++
        }
      }
      
      console.log(`  ✅ Processed fact tables: ${stats.factTableEmbeddings.fact_table}`)
      console.log(`  ✅ Processed materialized views: ${stats.factTableEmbeddings.materialized_view}`)
      console.log(`  ✅ Processed views: ${stats.factTableEmbeddings.view}`)
      console.log(`  ✅ Processed dimension tables: ${stats.factTableEmbeddings.dimension_table}`)
      
    } finally {
      client.release()
    }
  }
  
  private getEntityContext(entity: string): string {
    const contexts: Record<string, string> = {
      'LEAsheville': 'LEAsheville manufacturing facility - production and operations center',
      'LEBoston': 'LEBoston location - research and development center',
      'LEChicago': 'LEChicago facility - distribution and logistics hub',
      'LEGroupOffice': 'LE Group Office - corporate headquarters and administrative center',
      'LETiger-AVL': 'LETiger-AVL - research and development facility',
      'LEAshevilleDist': 'LE Asheville Distribution - distribution and logistics center',
      'LEAshevilleOther': 'LE Asheville Other - additional manufacturing operations',
      'default': `${entity} organizational entity - business unit or location`
    }
    
    return contexts[entity] || contexts.default
  }
  
  private getCommodityContext(commodity: string): string {
    const lower = commodity.toLowerCase()
    
    if (lower.includes('waste') || lower.includes('recycling')) {
      return 'Waste Management Services - disposal, recycling, and environmental services'
    }
    if (lower.includes('software') || lower.includes('it')) {
      return 'Information Technology - software licenses, IT services, and technology products'
    }
    if (lower.includes('maintenance') || lower.includes('mro')) {
      return 'Maintenance, Repair, and Operations - equipment upkeep and facility maintenance'
    }
    if (lower.includes('professional')) {
      return 'Professional Services - consulting, advisory, and expert services'
    }
    if (lower.includes('gas')) {
      return 'Industrial Gases - compressed gases, specialty gases for manufacturing'
    }
    if (lower.includes('rental') || lower.includes('equipment')) {
      return 'Equipment Rental - machinery and equipment leasing services'
    }
    if (lower.includes('facilities') || lower.includes('janitorial')) {
      return 'Facilities Management - building maintenance, janitorial, and construction services'
    }
    
    return `${commodity} - procurement category for goods or services`
  }
  
  private getCommoditySynonyms(): Record<string, string[]> {
    return {
      'Waste Management Services': ['waste and recycling', 'disposal services', 'environmental services', 'waste disposal'],
      'Information Technology': ['IT services', 'software', 'technology', 'IT infrastructure'],
      'Professional Services': ['consulting', 'advisory services', 'expert services', 'professional consulting'],
      'Maintenance and Repair': ['MRO', 'maintenance services', 'repair services', 'equipment maintenance'],
      'Facilities Management': ['facility services', 'building maintenance', 'janitorial services', 'construction'],
      'Industrial Gases': ['gas supply', 'industrial gas', 'compressed gases'],
      'Equipment Rental': ['rental services', 'equipment leasing', 'machinery rental']
    }
  }
  
  private getProcurementTerms(): Array<{
    term: string
    definition: string
    synonyms: string[]
  }> {
    return [
      {
        term: 'Purchase Order',
        definition: 'A commercial document issued by a buyer to a seller indicating types, quantities, and agreed prices for products or services',
        synonyms: ['PO', 'procurement order', 'order']
      },
      {
        term: 'Spend Category',
        definition: 'A grouping of related goods or services for procurement analysis and management',
        synonyms: ['procurement category', 'commodity category', 'spend class']
      },
      {
        term: 'Supplier',
        definition: 'A vendor or organization that provides goods or services to the company',
        synonyms: ['vendor', 'service provider', 'contractor']
      },
      {
        term: 'Cost Center',
        definition: 'An organizational unit that incurs costs but does not directly generate revenue',
        synonyms: ['department', 'business unit', 'cost allocation']
      },
      {
        term: 'GL Account',
        definition: 'General Ledger account code used for financial transaction categorization',
        synonyms: ['account code', 'ledger account', 'chart of accounts']
      }
    ]
  }
  
  private getTableDefinitions(): Array<{
    fact_table_name: string
    embedding_type: string
    embedding_text: string
  }> {
    return [
      // Fact Tables
      {
        fact_table_name: 'fact_full_hierarchy',
        embedding_type: 'fact_table',
        embedding_text: 'Full Hierarchy Fact Table - Contains transactions with complete hierarchical data from both Coupa (financial) and Baan (operational) systems. Use for cross-functional analysis requiring both financial and operational dimensions, complete spend analysis with full supplier and commodity details, executive reporting with highest confidence data. Available dimensions: hfm_entity, hfm_cost_group, fim_account, cost_center, account, commodity, supplier, fiscal_year, fiscal_quarter, fiscal_month. Natural language terms: complete data, full hierarchy, matched transactions, high quality data, both coupa and baan.'
      },
      {
        fact_table_name: 'fact_financial_only',
        embedding_type: 'fact_table',
        embedding_text: 'Financial Only Fact Table - Transactions with financial dimensions (HFM entity, cost group, FIM account) but missing operational details (commodity, supplier). Use for financial hierarchy analysis, cost center and account analysis, budget vs actual without supplier details. Available dimensions: hfm_entity, hfm_cost_group, fim_account, cost_center, account, fiscal_year, fiscal_quarter, fiscal_month. Natural language terms: financial data only, cost center analysis, account spending, hfm hierarchy, without supplier data.'
      },
      {
        fact_table_name: 'fact_operational_only',
        embedding_type: 'fact_table',
        embedding_text: 'Operational Only Fact Table - Transactions with operational dimensions (commodity, supplier) but missing financial hierarchy details. Use for supplier performance analysis, commodity spend analysis, procurement operations without financial breakdown. Available dimensions: commodity, supplier, fiscal_year, fiscal_quarter, fiscal_month. Natural language terms: supplier data, commodity analysis, procurement data, operational metrics, vendor spending.'
      },
      {
        fact_table_name: 'fact_orphan',
        embedding_type: 'fact_table',
        embedding_text: 'Orphan Fact Table - Transactions that could not be matched to either financial or operational hierarchies. Use for data quality analysis and investigating unmatched transactions. Minimal dimensional attributes available. Natural language terms: unmatched data, orphan transactions, data quality issues.'
      },
      
      // Views
      {
        fact_table_name: 'view_spend_by_hierarchy',
        embedding_type: 'view',
        embedding_text: 'Unified Spend by Hierarchy View - Union of all fact tables (full, financial-only, operational-only, orphan) providing complete spend coverage across all data tiers. Use for complete spend totals regardless of data completeness, comprehensive analysis including all transactions, total organizational spend with data quality scoring. Natural language terms: all spend, total spending, complete coverage, union of all data, comprehensive analysis, all transactions.'
      },
      {
        fact_table_name: 'view_monthly_rollup',
        embedding_type: 'view',
        embedding_text: 'Monthly Spend Rollup View - Pre-aggregated monthly spend across all dimensions for fast time-series analysis. Use for monthly trend analysis, time-series forecasting, month-over-month comparisons. Available dimensions: fiscal_year, fiscal_month, hfm_entity, cost_center, commodity, supplier. Natural language terms: monthly trends, month by month, monthly analysis, time series.'
      },
      {
        fact_table_name: 'view_quarterly_rollup',
        embedding_type: 'view',
        embedding_text: 'Quarterly Spend Rollup View - Pre-aggregated quarterly spend for executive reporting and quarterly business reviews. Use for quarterly business reviews, executive reporting, quarter-over-quarter analysis. Available dimensions: fiscal_year, fiscal_quarter, hfm_entity, hfm_cost_group, fim_account. Natural language terms: quarterly, by quarter, QoQ, quarterly trends.'
      },
      
      // Materialized Views
      {
        fact_table_name: 'mv_monthly_spend_by_entity',
        embedding_type: 'materialized_view',
        embedding_text: 'Monthly Spend by Entity - Materialized View - Pre-computed monthly spend aggregations by HFM entity for instant executive dashboards. Use for executive dashboard performance, instant entity-level reporting, real-time entity comparisons. Available dimensions: fiscal_year, fiscal_month, hfm_entity, hfm_cost_group. Natural language terms: entity spending, by entity, entity breakdown, organization unit spending, location spending.'
      },
      {
        fact_table_name: 'mv_commodity_supplier_rollup',
        embedding_type: 'materialized_view',
        embedding_text: 'Commodity-Supplier Analysis - Materialized View - Pre-computed cross-dimensional analysis of commodity spending by supplier for sourcing insights. Use for supplier consolidation analysis, category management, sourcing strategy development. Available dimensions: fiscal_year, commodity, supplier. Natural language terms: supplier by category, commodity suppliers, vendor analysis, sourcing analysis, supplier diversification.'
      },
      {
        fact_table_name: 'mv_quarterly_cost_center',
        embedding_type: 'materialized_view',
        embedding_text: 'Quarterly Cost Center Performance - Materialized View - Pre-computed quarterly cost center spend for budget tracking and variance analysis. Use for budget vs actual tracking, cost center performance monitoring, departmental spending analysis. Available dimensions: fiscal_year, fiscal_quarter, cost_center, hfm_entity. Natural language terms: department spending, cost center budget, budget tracking, departmental analysis.'
      },
      {
        fact_table_name: 'mv_data_quality_summary',
        embedding_type: 'materialized_view',
        embedding_text: 'Data Quality Summary - Materialized View - Pre-computed data quality metrics showing transaction counts and completeness scores across fact tables. Use for data governance reporting, data quality monitoring, fact table coverage analysis. Natural language terms: data quality, data coverage, completeness metrics, fact table statistics, data governance.'
      },
      
      // Dimension Tables
      {
        fact_table_name: 'dim_hfm_entity',
        embedding_type: 'dimension_table',
        embedding_text: 'HFM Entity Dimension Table - Contains organizational entities with hierarchical relationships. Includes entity code, entity name, parent entity, and hierarchy level. Use for understanding organizational structure, entity relationships, and hierarchical analysis. Natural language terms: organization, business unit, location, entity hierarchy, organizational structure.'
      },
      {
        fact_table_name: 'dim_hfm_cost_group',
        embedding_type: 'dimension_table',
        embedding_text: 'HFM Cost Group Dimension Table - Contains cost groupings for financial categorization. Includes cost group code, name, description, and associated HFM entity. Use for financial cost analysis, expense categorization, and cost group reporting. Natural language terms: cost grouping, expense category, financial classification, cost allocation.'
      },
      {
        fact_table_name: 'dim_fim_account',
        embedding_type: 'dimension_table',
        embedding_text: 'FIM Account Dimension Table - Contains financial account codes for expense tracking. Includes FIM account code, name, description, account type, and relationships to HFM entity and cost group. Use for financial account analysis, expense detail tracking, and account-level reporting. Natural language terms: financial account, FIM code, expense account, account type.'
      },
      {
        fact_table_name: 'dim_cost_center',
        embedding_type: 'dimension_table',
        embedding_text: 'Cost Center Dimension Table - Contains organizational cost centers for budget management. Includes cost center code, name, and associations to HFM entity and cost group. Use for departmental spending analysis, budget tracking, and cost center performance. Natural language terms: department, cost allocation, organizational unit, budget center.'
      },
      {
        fact_table_name: 'dim_account',
        embedding_type: 'dimension_table',
        embedding_text: 'GL Account Dimension Table - Contains General Ledger account codes. Includes account code, name, category, type, description, and FIM account relationship. Use for GL account analysis, chart of accounts navigation, and financial categorization. Natural language terms: general ledger, GL code, chart of accounts, account classification.'
      },
      {
        fact_table_name: 'dim_commodity',
        embedding_type: 'dimension_table',
        embedding_text: 'Commodity Dimension Table - Contains procurement commodity categories. Includes commodity code, name, and category. Use for spend category analysis, commodity management, and procurement categorization. Natural language terms: procurement category, spend category, commodity type, product category.'
      },
      {
        fact_table_name: 'dim_supplier',
        embedding_type: 'dimension_table',
        embedding_text: 'Supplier Dimension Table - Contains vendor and supplier information. Includes supplier code, name, and commodity category. Use for supplier analysis, vendor management, and supplier performance tracking. Natural language terms: vendor, service provider, contractor, supplier management.'
      }
    ]
  }
}
