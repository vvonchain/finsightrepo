import { Database } from '../database'

export class AnalyticsAggregator {
  
  static async generateSupplierMetrics() {
    const client = await Database.getClient()
    
    try {
      console.log('📊 Generating supplier performance metrics from coupaspending (source of truth)...')
      
      // Clear existing data
      await client.query('DELETE FROM supplier_performance_metrics')
      
      // Aggregate supplier metrics directly from coupaspending (no P2P duplication) WITH TRACEABILITY
      const result = await client.query(`
        INSERT INTO supplier_performance_metrics (
          supplier,
          commodity,
          total_spend,
          transaction_count,
          avg_spend_per_transaction,
          invoice_aging_days,
          yoy_spend_growth,
          supplier_concentration,
          recurring_po_rate,
          source_row_ids
        )
        SELECT 
          account as supplier,
          'General' as commodity,
          SUM(COALESCE(amount, 0)) as total_spend,
          COUNT(DISTINCT id) as transaction_count,
          AVG(COALESCE(amount, 0)) as avg_spend_per_transaction,
          AVG(CURRENT_DATE - fiscal_day) as invoice_aging_days,
          0.00 as yoy_spend_growth,
          (SUM(COALESCE(amount, 0)) / NULLIF((SELECT SUM(COALESCE(amount, 0)) FROM coupaspending WHERE fiscal_year_number = 2024), 0) * 100) as supplier_concentration,
          0.00 as recurring_po_rate,
          jsonb_agg(DISTINCT id ORDER BY id) as source_row_ids
        FROM coupaspending
        WHERE account IS NOT NULL 
          AND fiscal_year_number = 2024
        GROUP BY account
        HAVING COUNT(DISTINCT id) >= 1
        ORDER BY total_spend DESC
      `)
      
      console.log(`✅ Generated ${result.rowCount} supplier performance metrics (NO P2P DUPLICATION)`)
      return result.rowCount
    } catch (error) {
      console.error('❌ Supplier metrics generation failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  static async generateCostCenterMetrics() {
    const client = await Database.getClient()
    
    try {
      console.log('📊 Generating cost center efficiency metrics from coupaspending (source of truth)...')
      
      // Clear existing data
      await client.query('DELETE FROM cost_center_efficiency_metrics')
      
      // Aggregate cost center metrics directly from coupaspending (NO P2P DUPLICATION) WITH TRACEABILITY
      const result = await client.query(`
        INSERT INTO cost_center_efficiency_metrics (
          hfm_entity,
          cost_center,
          hfm_cost_group,
          fim_account,
          total_spend,
          transaction_count,
          spend_per_transaction,
          budget_variance,
          yoy_spend_growth,
          commodity_alignment,
          source_row_ids
        )
        SELECT 
          hfm_entity,
          cost_center,
          hfm_cost_group,
          fim_account,
          SUM(COALESCE(amount, 0)) as total_spend,
          COUNT(DISTINCT id) as transaction_count,
          AVG(COALESCE(amount, 0)) as spend_per_transaction,
          0.00 as budget_variance,
          0.00 as yoy_spend_growth,
          'N/A' as commodity_alignment,
          jsonb_agg(DISTINCT id ORDER BY id) as source_row_ids
        FROM coupaspending
        WHERE hfm_entity IS NOT NULL 
          AND cost_center IS NOT NULL
          AND fiscal_year_number = 2024
        GROUP BY hfm_entity, cost_center, hfm_cost_group, fim_account
        HAVING COUNT(DISTINCT id) >= 1
        ORDER BY total_spend DESC
      `)
      
      console.log(`✅ Generated ${result.rowCount} cost center efficiency metrics (NO P2P DUPLICATION)`)
      return result.rowCount
    } catch (error) {
      console.error('❌ Cost center metrics generation failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  static async generateTemporalTrends() {
    const client = await Database.getClient()
    
    try {
      console.log('📊 Generating temporal spend trends from coupaspending (source of truth)...')
      
      // Clear existing data
      await client.query('DELETE FROM temporal_spend_trends')
      
      // Aggregate temporal trends directly from coupaspending (NO P2P DUPLICATION) WITH TRACEABILITY
      const result = await client.query(`
        INSERT INTO temporal_spend_trends (
          fiscal_year_month,
          hfm_entity,
          commodity,
          total_spend,
          transaction_count,
          mom_growth,
          seasonality_score,
          top_supplier,
          spend_volatility,
          source_row_ids
        )
        SELECT 
          fiscal_year_month,
          hfm_entity,
          'General' as commodity,
          SUM(COALESCE(amount, 0)) as total_spend,
          COUNT(DISTINCT id) as transaction_count,
          0.00 as mom_growth,
          0.00 as seasonality_score,
          (
            SELECT account 
            FROM coupaspending c2 
            WHERE c2.fiscal_year_month = c1.fiscal_year_month 
              AND c2.hfm_entity = c1.hfm_entity
              AND c2.account IS NOT NULL
            GROUP BY account
            ORDER BY SUM(COALESCE(amount, 0)) DESC
            LIMIT 1
          ) as top_supplier,
          STDDEV(COALESCE(amount, 0)) as spend_volatility,
          jsonb_agg(DISTINCT id ORDER BY id) as source_row_ids
        FROM coupaspending c1
        WHERE fiscal_year_month IS NOT NULL 
          AND hfm_entity IS NOT NULL
          AND fiscal_year_number >= 2023
        GROUP BY fiscal_year_month, hfm_entity
        HAVING COUNT(DISTINCT id) >= 1
        ORDER BY 
          CAST(SPLIT_PART(fiscal_year_month, '-', 1) AS INTEGER) DESC,
          CAST(SPLIT_PART(fiscal_year_month, '-', 2) AS INTEGER) DESC,
          total_spend DESC
      `)
      
      console.log(`✅ Generated ${result.rowCount} temporal spend trends (NO P2P DUPLICATION, CORRECT SORTING)`)
      return result.rowCount
    } catch (error) {
      console.error('❌ Temporal trends generation failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  static async generateAllMetrics() {
    console.log('🚀 Starting analytics aggregation...')
    
    const supplierCount = await this.generateSupplierMetrics()
    const costCenterCount = await this.generateCostCenterMetrics()
    const temporalCount = await this.generateTemporalTrends()
    
    console.log('\n✅ Analytics aggregation completed!')
    console.log(`📊 Summary:`)
    console.log(`   Supplier metrics: ${supplierCount}`)
    console.log(`   Cost center metrics: ${costCenterCount}`)
    console.log(`   Temporal trends: ${temporalCount}`)
    
    return {
      supplier: supplierCount,
      costCenter: costCenterCount,
      temporal: temporalCount,
      total: (supplierCount || 0) + (costCenterCount || 0) + (temporalCount || 0)
    }
  }
}
