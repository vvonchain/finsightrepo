import { Database } from '../database'

interface TransactionClassification {
  tier: 'full' | 'financial' | 'operational' | 'orphan'
  hasCoupa: boolean
  hasBaan: boolean
}

export class FactTableETL {
  /**
   * Classifies a P2P transaction based on data completeness
   * 
   * @param p2pRow - A row from the procurement_to_pay table
   * @returns Classification object with tier and data availability flags
   */
  static classifyTransaction(p2pRow: any): TransactionClassification {
    const hasCoupa = p2pRow.coupa_hfm_entity !== null && p2pRow.coupa_hfm_entity !== undefined
    const hasBaan = p2pRow.baan_commodity !== null && p2pRow.baan_commodity !== undefined
    
    let tier: 'full' | 'financial' | 'operational' | 'orphan'
    
    if (hasCoupa && hasBaan) {
      tier = 'full'
    } else if (hasCoupa) {
      tier = 'financial'
    } else if (hasBaan) {
      tier = 'operational'
    } else {
      tier = 'orphan'
    }
    
    return { tier, hasCoupa, hasBaan }
  }

  /**
   * NEW: Populate unified P2P fact table with ALL transactions
   * Uses best-effort dimension population for complete data coverage
   */
  static async populateUnifiedFactTable(): Promise<{
    totalCount: number
    fullHierarchyCount: number
    financialOnlyCount: number
    operationalOnlyCount: number
    orphanCount: number
    totalAmount: number
  }> {
    console.log('🔄 Starting UNIFIED fact table ETL process...')
    
    const client = await Database.getClient()
    
    try {
      // Clear existing data
      await client.query('TRUNCATE TABLE fact_p2p_unified')
      console.log('✅ Cleared existing fact_p2p_unified data')
      
      // Query all P2P rows
      const result = await client.query(`
        SELECT * FROM procurement_to_pay
        ORDER BY id
      `)
      
      console.log(`📦 Loaded ${result.rows.length} P2P transactions`)
      
      let fullHierarchyCount = 0
      let financialOnlyCount = 0
      let operationalOnlyCount = 0
      let orphanCount = 0
      let totalAmount = 0
      
      // Process each row
      for (const row of result.rows) {
        const classification = this.classifyTransaction(row)
        
        // Determine data source
        let dataSource: string
        if (classification.hasCoupa && classification.hasBaan) {
          dataSource = 'baan+coupa'
          fullHierarchyCount++
        } else if (classification.hasCoupa) {
          dataSource = 'coupa'
          financialOnlyCount++
        } else if (classification.hasBaan) {
          dataSource = 'baan'
          operationalOnlyCount++
        } else {
          dataSource = 'unknown'
          orphanCount++
        }
        
        // Extract dimensions with best-effort approach
        const dimensions = {
          hfm_entity: row.coupa_hfm_entity || null,
          hfm_cost_group: row.coupa_hfm_cost_group || null,
          fim_account: row.coupa_fim_account || null,
          cost_center: row.coupa_cost_center || null,
          account: row.coupa_account || null,
          commodity: row.baan_commodity || null,
          supplier: row.baan_supplier || null,
        }
        
        // Determine amount (prefer Coupa, fallback to Baan)
        const amount = row.coupa_amount || row.baan_reporting_total || 0
        totalAmount += parseFloat(amount)
        
        // Determine temporal dimensions (prefer Coupa, fallback to Baan)
        const fiscalYear = row.coupa_fiscal_year_number || row.baan_year
        const fiscalQuarter = row.coupa_fiscal_quarter_number || 
                              (row.baan_quarter ? parseInt(row.baan_quarter.replace('Q', '')) : null)
        const fiscalMonth = row.coupa_fiscal_year_month ? 
                           parseInt(row.coupa_fiscal_year_month) : row.baan_month
        const fiscalDay = row.coupa_fiscal_day || row.baan_invoice_created_date
        
        // Data quality flags
        const hasFullHierarchy = classification.hasCoupa && classification.hasBaan
        const hasFinancialData = classification.hasCoupa
        const hasOperationalData = classification.hasBaan
        
        // Insert into unified fact table
        await client.query(`
          INSERT INTO fact_p2p_unified (
            p2p_transaction_id,
            data_source,
            has_full_hierarchy,
            has_financial_data,
            has_operational_data,
            hfm_entity,
            hfm_cost_group,
            fim_account,
            cost_center,
            account,
            commodity,
            supplier,
            fiscal_year,
            fiscal_quarter,
            fiscal_month,
            fiscal_day,
            amount_monthly,
            amount_quarterly,
            amount_yearly
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
          ON CONFLICT (p2p_transaction_id) 
          DO UPDATE SET
            data_source = EXCLUDED.data_source,
            has_full_hierarchy = EXCLUDED.has_full_hierarchy,
            has_financial_data = EXCLUDED.has_financial_data,
            has_operational_data = EXCLUDED.has_operational_data,
            hfm_entity = EXCLUDED.hfm_entity,
            hfm_cost_group = EXCLUDED.hfm_cost_group,
            fim_account = EXCLUDED.fim_account,
            cost_center = EXCLUDED.cost_center,
            account = EXCLUDED.account,
            commodity = EXCLUDED.commodity,
            supplier = EXCLUDED.supplier,
            fiscal_year = EXCLUDED.fiscal_year,
            fiscal_quarter = EXCLUDED.fiscal_quarter,
            fiscal_month = EXCLUDED.fiscal_month,
            fiscal_day = EXCLUDED.fiscal_day,
            amount_monthly = EXCLUDED.amount_monthly,
            amount_quarterly = EXCLUDED.amount_quarterly,
            amount_yearly = EXCLUDED.amount_yearly,
            updated_at = NOW()
        `, [
          row.id,
          dataSource,
          hasFullHierarchy,
          hasFinancialData,
          hasOperationalData,
          dimensions.hfm_entity,
          dimensions.hfm_cost_group,
          dimensions.fim_account,
          dimensions.cost_center,
          dimensions.account,
          dimensions.commodity,
          dimensions.supplier,
          fiscalYear,
          fiscalQuarter,
          fiscalMonth,
          fiscalDay,
          amount,
          amount,
          amount,
        ])
      }
      
      console.log(`✅ UNIFIED ETL Complete:`)
      console.log(`   Total Transactions: ${result.rows.length}`)
      console.log(`   Full Hierarchy (BAAN+COUPA): ${fullHierarchyCount}`)
      console.log(`   Financial Only (COUPA): ${financialOnlyCount}`)
      console.log(`   Operational Only (BAAN): ${operationalOnlyCount}`)
      console.log(`   Orphan: ${orphanCount}`)
      console.log(`   Total Amount: $${totalAmount.toLocaleString()}`)
      
      return {
        totalCount: result.rows.length,
        fullHierarchyCount,
        financialOnlyCount,
        operationalOnlyCount,
        orphanCount,
        totalAmount
      }
    } catch (error) {
      console.error('❌ Unified ETL process failed:', error)
      throw error
    } finally {
      client.release()
    }
  }

  /**
   * Main ETL orchestrator - classifies and populates all fact tables
   * 
   * @returns Summary statistics of the ETL process
   */
  static async populateFactTables(): Promise<{
    fullCount: number
    financialCount: number
    operationalCount: number
    orphanCount: number
  }> {
    console.log('🔄 Starting fact table ETL process...')
    
    const client = await Database.getClient()
    
    try {
      // Query all P2P rows
      const result = await client.query(`
        SELECT * FROM procurement_to_pay
        ORDER BY id
      `)
      
      console.log(`📦 Loaded ${result.rows.length} P2P transactions`)
      
      let fullCount = 0
      let financialCount = 0
      let operationalCount = 0
      let orphanCount = 0
      
      // Process each row
      for (const row of result.rows) {
        const classification = this.classifyTransaction(row)
        
        await this.insertFactRow(classification.tier, row)
        
        // Track counts
        switch (classification.tier) {
          case 'full':
            fullCount++
            break
          case 'financial':
            financialCount++
            break
          case 'operational':
            operationalCount++
            break
          case 'orphan':
            orphanCount++
            break
        }
      }
      
      console.log(`✅ ETL Complete:`)
      console.log(`   Full Hierarchy: ${fullCount}`)
      console.log(`   Financial Only: ${financialCount}`)
      console.log(`   Operational Only: ${operationalCount}`)
      console.log(`   Orphan: ${orphanCount}`)
      
      return { fullCount, financialCount, operationalCount, orphanCount }
    } catch (error) {
      console.error('❌ ETL process failed:', error)
      throw error
    } finally {
      client.release()
    }
  }

  /**
   * Inserts a row into the appropriate fact table based on tier
   * 
   * @param tier - The classification tier (full, financial, operational, orphan)
   * @param p2pRow - The P2P transaction row to insert
   */
  static async insertFactRow(tier: string, p2pRow: any): Promise<void> {
    const client = await Database.getClient()
    
    try {
      // Extract dimensions based on tier
      let dimensions: {
        hfm_entity: string | null
        hfm_cost_group: string | null
        fim_account: string | null
        cost_center: string | null
        account: string | null
        commodity: string | null
        supplier: string | null
      }
      
      // Determine amount to use (prefer Coupa amount, fallback to Baan)
      const amount = p2pRow.coupa_amount || p2pRow.baan_reporting_total || 0
      
      // Determine fiscal year (prefer Coupa, fallback to Baan)
      const fiscalYear = p2pRow.coupa_fiscal_year_number || p2pRow.baan_year
      const fiscalQuarter = p2pRow.coupa_fiscal_quarter_number || 
                            (p2pRow.baan_quarter ? parseInt(p2pRow.baan_quarter.replace('Q', '')) : null)
      const fiscalMonth = p2pRow.coupa_fiscal_year_month ? 
                         parseInt(p2pRow.coupa_fiscal_year_month) : p2pRow.baan_month
      const fiscalDay = p2pRow.coupa_fiscal_day || p2pRow.baan_invoice_created_date
      
      if (tier === 'full') {
        // Extract all 8 hierarchy levels
        dimensions = {
          hfm_entity: p2pRow.coupa_hfm_entity,
          hfm_cost_group: p2pRow.coupa_hfm_cost_group,
          fim_account: p2pRow.coupa_fim_account,
          cost_center: p2pRow.coupa_cost_center,
          account: p2pRow.coupa_account,
          commodity: p2pRow.baan_commodity,
          supplier: p2pRow.baan_supplier,
        }
      } else if (tier === 'financial') {
        // Extract HFM hierarchy from Coupa, set commodity/supplier to NULL
        dimensions = {
          hfm_entity: p2pRow.coupa_hfm_entity,
          hfm_cost_group: p2pRow.coupa_hfm_cost_group,
          fim_account: p2pRow.coupa_fim_account,
          cost_center: p2pRow.coupa_cost_center,
          account: p2pRow.coupa_account,
          commodity: null,
          supplier: null,
        }
      } else if (tier === 'operational') {
        // Extract commodity/supplier from Baan, set HFM hierarchy to NULL
        dimensions = {
          hfm_entity: null,
          hfm_cost_group: null,
          fim_account: null,
          cost_center: null,
          account: null,
          commodity: p2pRow.baan_commodity,
          supplier: p2pRow.baan_supplier,
        }
      } else {
        // Orphan - all dimensions NULL
        dimensions = {
          hfm_entity: null,
          hfm_cost_group: null,
          fim_account: null,
          cost_center: null,
          account: null,
          commodity: null,
          supplier: null,
        }
      }
      
      // Insert into appropriate fact table
      // Note: We use separate queries for each table to avoid SQL injection
      if (tier === 'full') {
        await client.query(`
          INSERT INTO fact_full_hierarchy (
            p2p_transaction_id,
            hfm_entity,
            hfm_cost_group,
            fim_account,
            cost_center,
            account,
            commodity,
            supplier,
            fiscal_year,
            fiscal_quarter,
            fiscal_month,
            fiscal_day,
            amount_monthly,
            amount_quarterly,
            amount_yearly
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (p2p_transaction_id) 
          DO UPDATE SET
            hfm_entity = EXCLUDED.hfm_entity,
            hfm_cost_group = EXCLUDED.hfm_cost_group,
            fim_account = EXCLUDED.fim_account,
            cost_center = EXCLUDED.cost_center,
            account = EXCLUDED.account,
            commodity = EXCLUDED.commodity,
            supplier = EXCLUDED.supplier,
            fiscal_year = EXCLUDED.fiscal_year,
            fiscal_quarter = EXCLUDED.fiscal_quarter,
            fiscal_month = EXCLUDED.fiscal_month,
            fiscal_day = EXCLUDED.fiscal_day,
            amount_monthly = EXCLUDED.amount_monthly,
            amount_quarterly = EXCLUDED.amount_quarterly,
            amount_yearly = EXCLUDED.amount_yearly,
            updated_at = NOW()
        `, [
          p2pRow.id,
          dimensions.hfm_entity,
          dimensions.hfm_cost_group,
          dimensions.fim_account,
          dimensions.cost_center,
          dimensions.account,
          dimensions.commodity,
          dimensions.supplier,
          fiscalYear,
          fiscalQuarter,
          fiscalMonth,
          fiscalDay,
          amount, // amount_monthly
          amount, // amount_quarterly (queries will SUM by quarter)
          amount, // amount_yearly (queries will SUM by year)
        ])
      } else if (tier === 'financial') {
        await client.query(`
          INSERT INTO fact_financial_only (
            p2p_transaction_id,
            hfm_entity,
            hfm_cost_group,
            fim_account,
            cost_center,
            account,
            commodity,
            supplier,
            fiscal_year,
            fiscal_quarter,
            fiscal_month,
            fiscal_day,
            amount_monthly,
            amount_quarterly,
            amount_yearly
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (p2p_transaction_id) 
          DO UPDATE SET
            hfm_entity = EXCLUDED.hfm_entity,
            hfm_cost_group = EXCLUDED.hfm_cost_group,
            fim_account = EXCLUDED.fim_account,
            cost_center = EXCLUDED.cost_center,
            account = EXCLUDED.account,
            commodity = EXCLUDED.commodity,
            supplier = EXCLUDED.supplier,
            fiscal_year = EXCLUDED.fiscal_year,
            fiscal_quarter = EXCLUDED.fiscal_quarter,
            fiscal_month = EXCLUDED.fiscal_month,
            fiscal_day = EXCLUDED.fiscal_day,
            amount_monthly = EXCLUDED.amount_monthly,
            amount_quarterly = EXCLUDED.amount_quarterly,
            amount_yearly = EXCLUDED.amount_yearly,
            updated_at = NOW()
        `, [
          p2pRow.id,
          dimensions.hfm_entity,
          dimensions.hfm_cost_group,
          dimensions.fim_account,
          dimensions.cost_center,
          dimensions.account,
          dimensions.commodity,
          dimensions.supplier,
          fiscalYear,
          fiscalQuarter,
          fiscalMonth,
          fiscalDay,
          amount,
          amount,
          amount,
        ])
      } else if (tier === 'operational') {
        await client.query(`
          INSERT INTO fact_operational_only (
            p2p_transaction_id,
            hfm_entity,
            hfm_cost_group,
            fim_account,
            cost_center,
            account,
            commodity,
            supplier,
            fiscal_year,
            fiscal_quarter,
            fiscal_month,
            fiscal_day,
            amount_monthly,
            amount_quarterly,
            amount_yearly
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (p2p_transaction_id) 
          DO UPDATE SET
            hfm_entity = EXCLUDED.hfm_entity,
            hfm_cost_group = EXCLUDED.hfm_cost_group,
            fim_account = EXCLUDED.fim_account,
            cost_center = EXCLUDED.cost_center,
            account = EXCLUDED.account,
            commodity = EXCLUDED.commodity,
            supplier = EXCLUDED.supplier,
            fiscal_year = EXCLUDED.fiscal_year,
            fiscal_quarter = EXCLUDED.fiscal_quarter,
            fiscal_month = EXCLUDED.fiscal_month,
            fiscal_day = EXCLUDED.fiscal_day,
            amount_monthly = EXCLUDED.amount_monthly,
            amount_quarterly = EXCLUDED.amount_quarterly,
            amount_yearly = EXCLUDED.amount_yearly,
            updated_at = NOW()
        `, [
          p2pRow.id,
          dimensions.hfm_entity,
          dimensions.hfm_cost_group,
          dimensions.fim_account,
          dimensions.cost_center,
          dimensions.account,
          dimensions.commodity,
          dimensions.supplier,
          fiscalYear,
          fiscalQuarter,
          fiscalMonth,
          fiscalDay,
          amount,
          amount,
          amount,
        ])
      } else if (tier === 'orphan') {
        await client.query(`
          INSERT INTO fact_orphan (
            p2p_transaction_id,
            hfm_entity,
            hfm_cost_group,
            fim_account,
            cost_center,
            account,
            commodity,
            supplier,
            fiscal_year,
            fiscal_quarter,
            fiscal_month,
            fiscal_day,
            amount_monthly,
            amount_quarterly,
            amount_yearly
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (p2p_transaction_id) 
          DO UPDATE SET
            hfm_entity = EXCLUDED.hfm_entity,
            hfm_cost_group = EXCLUDED.hfm_cost_group,
            fim_account = EXCLUDED.fim_account,
            cost_center = EXCLUDED.cost_center,
            account = EXCLUDED.account,
            commodity = EXCLUDED.commodity,
            supplier = EXCLUDED.supplier,
            fiscal_year = EXCLUDED.fiscal_year,
            fiscal_quarter = EXCLUDED.fiscal_quarter,
            fiscal_month = EXCLUDED.fiscal_month,
            fiscal_day = EXCLUDED.fiscal_day,
            amount_monthly = EXCLUDED.amount_monthly,
            amount_quarterly = EXCLUDED.amount_quarterly,
            amount_yearly = EXCLUDED.amount_yearly,
            updated_at = NOW()
        `, [
          p2pRow.id,
          dimensions.hfm_entity,
          dimensions.hfm_cost_group,
          dimensions.fim_account,
          dimensions.cost_center,
          dimensions.account,
          dimensions.commodity,
          dimensions.supplier,
          fiscalYear,
          fiscalQuarter,
          fiscalMonth,
          fiscalDay,
          amount,
          amount,
          amount,
        ])
      }
    } catch (error) {
      console.error(`❌ Failed to insert fact row for tier ${tier}:`, error)
      throw error
    } finally {
      client.release()
    }
  }
}
