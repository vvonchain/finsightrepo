import 'server-only'
import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 40, // Increased from 20 to handle concurrent Executive queries
  idleTimeoutMillis: 60000, // Increased to 60s for long-running AI operations
  connectionTimeoutMillis: 15000, // Increased to 15s for better reliability
  maxUses: 7500, // Close (and replace) a connection after it has been used 7500 times
  statement_timeout: 45000, // 45s query timeout to prevent indefinite holds
});

// Handle pool errors gracefully without crashing the app
pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err);
  // Don't exit - let the connection pool recover
  // Log error for monitoring but keep app running
});

export class Database {
  static async getClient() {
    let retries = 3;
    while (retries > 0) {
      try {
        const client = await pool.connect();
        return client;
      } catch (error) {
        retries--;
        console.error(`Database connection error (${retries} retries left):`, error);
        if (retries === 0) {
          throw new Error('Failed to connect to database after 3 retries');
        }
        // Wait before retrying (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, (3 - retries) * 1000));
      }
    }
    throw new Error('Failed to connect to database');
  }

  static async query(text: string, params?: any[]) {
    const startTime = Date.now()
    const client = await this.getClient();
    try {
      const result = await client.query(text, params);
      const duration = Date.now() - startTime
      
      // SQL EXPLAIN analyzer: Auto-analyze slow queries (>2 seconds)
      if (duration > 2000) {
        console.warn(`[SQL SLOW QUERY] ${duration}ms - ${text.substring(0, 200)}...`)
        
        // Run EXPLAIN ANALYZE for SELECT queries only (safe, read-only)
        if (text.trim().toUpperCase().startsWith('SELECT') || text.trim().toUpperCase().startsWith('WITH')) {
          try {
            const explainResult = await client.query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${text}`, params)
            const plan = explainResult.rows[0]['QUERY PLAN'][0]
            
            console.warn('[SQL EXPLAIN ANALYZE]', JSON.stringify({
              executionTime: plan['Execution Time'],
              planningTime: plan['Planning Time'],
              totalCost: plan.Plan['Total Cost'],
              rows: plan.Plan['Actual Rows'],
              scanType: plan.Plan['Node Type'],
              recommendations: this.analyzeQueryPlan(plan.Plan)
            }, null, 2))
          } catch (explainError) {
            console.error('[SQL EXPLAIN] Failed to analyze query:', explainError)
          }
        }
      }
      
      return result;
    } catch (error) {
      console.error('Database query error:', error);
      throw error;
    } finally {
      // Always release the client back to the pool
      try {
        client.release();
      } catch (releaseError) {
        console.error('Error releasing database client:', releaseError);
      }
    }
  }
  
  /**
   * Analyze query plan and provide recommendations
   */
  private static analyzeQueryPlan(plan: any): string[] {
    const recommendations: string[] = []
    
    // Check for sequential scans (often slow)
    if (plan['Node Type'] === 'Seq Scan') {
      recommendations.push(`Sequential scan detected on ${plan['Relation Name']}. Consider adding an index.`)
    }
    
    // Check for nested loop joins (can be slow for large datasets)
    if (plan['Node Type'] === 'Nested Loop' && plan['Actual Rows'] > 1000) {
      recommendations.push('Nested loop join with many rows. Consider using hash join or merge join instead.')
    }
    
    // Check for sort operations (memory intensive)
    if (plan['Node Type'] === 'Sort') {
      const sortMethod = plan['Sort Method']
      if (sortMethod && sortMethod.includes('external')) {
        recommendations.push('External sort detected (disk-based). Query needs more work_mem or an index.')
      }
    }
    
    // Check for filters (post-query filtering)
    if (plan['Filter']) {
      recommendations.push(`Filter applied: ${plan['Filter']}. Consider adding an index on filtered columns.`)
    }
    
    // Recursively check child plans
    if (plan['Plans']) {
      for (const childPlan of plan['Plans']) {
        recommendations.push(...this.analyzeQueryPlan(childPlan))
      }
    }
    
    return recommendations
  }

  static deriveFiscalQuarter(fiscalYearMonth: string): number | null {
    if (!fiscalYearMonth) return null;
    
    const monthNum = parseInt(fiscalYearMonth, 10);
    if (isNaN(monthNum) || monthNum < 1 || monthNum > 12) return null;
    
    if (monthNum >= 1 && monthNum <= 3) return 1;
    if (monthNum >= 4 && monthNum <= 6) return 2;
    if (monthNum >= 7 && monthNum <= 9) return 3;
    if (monthNum >= 10 && monthNum <= 12) return 4;
    
    return null;
  }

  static async setupBaanDatabase() {
    const client = await this.getClient();
    
    try {
      // Enable extensions
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      
      // Create the baanspending table based on CSV structure
      await client.query(`
        CREATE TABLE IF NOT EXISTS baanspending (
          id SERIAL PRIMARY KEY,
          invoice_created_date DATE,
          year INTEGER,
          month INTEGER,
          quarter VARCHAR(5),
          quarter_year VARCHAR(10),
          commodity VARCHAR(200),
          description TEXT,
          supplier VARCHAR(300),
          reporting_total DECIMAL(15,2),
          po_ship_to_city VARCHAR(100),
          chart_of_accounts VARCHAR(50),
          accounting_currency VARCHAR(10),
          invoice_number VARCHAR(100),
          
          -- Vector columns for semantic search (768-dim for Google text-embedding-004)
          supplier_embedding vector(768),
          commodity_embedding vector(768),
          combined_text_embedding vector(768),
          
          -- Full text search
          search_text TEXT,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_invoice_date 
        ON baanspending(invoice_created_date);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_year 
        ON baanspending(year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_quarter 
        ON baanspending(quarter);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_supplier 
        ON baanspending(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_commodity 
        ON baanspending(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_amount 
        ON baanspending(reporting_total);
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_city 
        ON baanspending(po_ship_to_city);
      `);

      // Create vector similarity search indexes
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_supplier_embedding 
        ON baanspending USING ivfflat (supplier_embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_commodity_embedding 
        ON baanspending USING ivfflat (commodity_embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_combined_embedding 
        ON baanspending USING ivfflat (combined_text_embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create full text search index
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_search_text 
        ON baanspending USING gin(to_tsvector('english', search_text));
      `);

      // Create trigram indexes for fuzzy search
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_supplier_trgm 
        ON baanspending USING gin (supplier gin_trgm_ops);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_baanspending_commodity_trgm 
        ON baanspending USING gin (commodity gin_trgm_ops);
      `);

      console.log('Baan database setup completed successfully');
      return true;
    } catch (error) {
      console.error('Baan database setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupCoupaDatabase() {
    const client = await this.getClient();
    
    try {
      // Enable extensions
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      
      // Create the coupaspending table based on CSV structure
      await client.query(`
        CREATE TABLE IF NOT EXISTS coupaspending (
          id SERIAL PRIMARY KEY,
          fiscal_year_number INTEGER,
          fiscal_quarter_number INTEGER,
          fiscal_year_month VARCHAR(10),
          fiscal_year_week VARCHAR(10),
          fiscal_day DATE,
          finalization_date DATE,
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          account_code VARCHAR(20),
          account VARCHAR(200),
          cost_center VARCHAR(200),
          transaction_type_code VARCHAR(50),
          reference VARCHAR(200),
          amount DECIMAL(15,2),
          
          -- Vector columns for semantic search (768-dimensional embeddings)
          account_embedding_768 vector(768),
          cost_center_embedding_768 vector(768),
          combined_text_embedding_768 vector(768),
          
          -- Full text search
          search_text TEXT,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_fiscal_year 
        ON coupaspending(fiscal_year_number);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_fiscal_month 
        ON coupaspending(fiscal_year_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_entity 
        ON coupaspending(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_group 
        ON coupaspending(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_account 
        ON coupaspending(account);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_center 
        ON coupaspending(cost_center);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_amount 
        ON coupaspending(amount);
      `);

      // Create vector similarity search indexes (768-dimensional)
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_account_embedding 
        ON coupaspending USING ivfflat (account_embedding_768 vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_center_embedding 
        ON coupaspending USING ivfflat (cost_center_embedding_768 vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_combined_embedding 
        ON coupaspending USING ivfflat (combined_text_embedding_768 vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create full text search index
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_search_text 
        ON coupaspending USING gin(to_tsvector('english', search_text));
      `);

      // Create trigram indexes for fuzzy search
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_account_trgm 
        ON coupaspending USING gin (account gin_trgm_ops);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_center_trgm 
        ON coupaspending USING gin (cost_center gin_trgm_ops);
      `);

      console.log('Coupa database setup completed successfully');
      return true;
    } catch (error) {
      console.error('Coupa database setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupP2PDatabase() {
    const client = await this.getClient();
    
    try {
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      
      await client.query(`
        CREATE TABLE IF NOT EXISTS procurement_to_pay (
          id SERIAL PRIMARY KEY,
          
          -- Baan columns (procurement/invoice data)
          baan_invoice_created_date DATE,
          baan_year INTEGER,
          baan_month INTEGER,
          baan_quarter VARCHAR(5),
          baan_quarter_year VARCHAR(10),
          baan_commodity VARCHAR(200),
          baan_description TEXT,
          baan_supplier VARCHAR(300),
          baan_reporting_total DECIMAL(15,2),
          baan_po_ship_to_city VARCHAR(100),
          baan_chart_of_accounts VARCHAR(50),
          baan_accounting_currency VARCHAR(10),
          baan_invoice_number VARCHAR(100),
          
          -- Coupa columns (financial/spend data)
          coupa_fiscal_year_number INTEGER,
          coupa_fiscal_quarter_number INTEGER,
          coupa_fiscal_year_month VARCHAR(10),
          coupa_fiscal_year_week VARCHAR(10),
          coupa_fiscal_day DATE,
          coupa_finalization_date DATE,
          coupa_hfm_entity VARCHAR(100),
          coupa_hfm_cost_group VARCHAR(100),
          coupa_fim_account VARCHAR(100),
          coupa_account_code VARCHAR(20),
          coupa_account VARCHAR(200),
          coupa_cost_center VARCHAR(200),
          coupa_transaction_type_code VARCHAR(50),
          coupa_reference VARCHAR(200),
          coupa_amount DECIMAL(15,2),
          
          -- Match metadata
          is_matched BOOLEAN DEFAULT FALSE,
          match_type VARCHAR(20), -- 'exact', 'fuzzy', 'unmatched'
          match_confidence DECIMAL(3,2), -- 0.00 to 1.00
          matched_on VARCHAR(50), -- 'invoice_reference', 'supplier_date', etc.
          date_diff_days INTEGER, -- For fuzzy matches
          supplier_similarity DECIMAL(3,2), -- For fuzzy matches
          
          -- Audit fields
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_match_type 
        ON procurement_to_pay(match_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_is_matched 
        ON procurement_to_pay(is_matched);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_baan_supplier 
        ON procurement_to_pay(baan_supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_baan_invoice 
        ON procurement_to_pay(baan_invoice_number);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_coupa_reference 
        ON procurement_to_pay(coupa_reference);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_p2p_coupa_entity 
        ON procurement_to_pay(coupa_hfm_entity);
      `);

      console.log('P2P database setup completed successfully');
      return true;
    } catch (error) {
      console.error('P2P database setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupAnalyticsTables() {
    const client = await this.getClient();
    
    try {
      // Create supplier_performance_metrics table
      await client.query(`
        CREATE TABLE IF NOT EXISTS supplier_performance_metrics (
          id SERIAL PRIMARY KEY,
          supplier VARCHAR(300),
          commodity VARCHAR(200),
          total_spend DECIMAL(15,2),
          transaction_count INTEGER,
          avg_spend_per_transaction DECIMAL(15,2),
          invoice_aging_days DECIMAL(10,2),
          yoy_spend_growth DECIMAL(10,2),
          supplier_concentration DECIMAL(5,2),
          recurring_po_rate DECIMAL(5,2),
          
          -- Vector for semantic search
          supplier_embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create cost_center_efficiency_metrics table
      await client.query(`
        CREATE TABLE IF NOT EXISTS cost_center_efficiency_metrics (
          id SERIAL PRIMARY KEY,
          hfm_entity VARCHAR(100),
          cost_center VARCHAR(200),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          total_spend DECIMAL(15,2),
          transaction_count INTEGER,
          spend_per_transaction DECIMAL(15,2),
          budget_variance DECIMAL(10,2),
          yoy_spend_growth DECIMAL(10,2),
          commodity_alignment VARCHAR(200),
          
          -- Vector for semantic search
          cost_center_embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create temporal_spend_trends table
      await client.query(`
        CREATE TABLE IF NOT EXISTS temporal_spend_trends (
          id SERIAL PRIMARY KEY,
          fiscal_year_month VARCHAR(10),
          hfm_entity VARCHAR(100),
          commodity VARCHAR(200),
          total_spend DECIMAL(15,2),
          transaction_count INTEGER,
          mom_growth DECIMAL(10,2),
          seasonality_score DECIMAL(5,2),
          top_supplier VARCHAR(300),
          spend_volatility DECIMAL(10,2),
          
          -- Vector for semantic search
          trend_embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for supplier_performance_metrics
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_supplier_metrics_supplier 
        ON supplier_performance_metrics(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_supplier_metrics_commodity 
        ON supplier_performance_metrics(commodity);
      `);

      // Create indexes for cost_center_efficiency_metrics
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_cost_center_metrics_entity 
        ON cost_center_efficiency_metrics(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_cost_center_metrics_center 
        ON cost_center_efficiency_metrics(cost_center);
      `);

      // Create indexes for temporal_spend_trends
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_temporal_trends_month 
        ON temporal_spend_trends(fiscal_year_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_temporal_trends_entity 
        ON temporal_spend_trends(hfm_entity);
      `);

      console.log('Analytics tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Analytics tables setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupValidationTables() {
    const client = await this.getClient();
    
    try {
      // Create hfm_hierarchy_validation table - stores aggregated spend by HFM hierarchy
      await client.query(`
        CREATE TABLE IF NOT EXISTS hfm_hierarchy_validation (
          id SERIAL PRIMARY KEY,
          data_source VARCHAR(20) NOT NULL CHECK (data_source IN ('baan', 'coupa', 'p2p')),
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter VARCHAR(10),
          fiscal_month VARCHAR(10),
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          chart_of_accounts VARCHAR(50),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          total_spend DECIMAL(15,2) NOT NULL,
          transaction_count INTEGER NOT NULL,
          unique_suppliers INTEGER,
          unique_commodities INTEGER,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          CONSTRAINT unique_hierarchy_period UNIQUE (
            data_source, fiscal_year, fiscal_quarter, fiscal_month, 
            hfm_entity, hfm_cost_group, fim_account, commodity, supplier
          )
        )
      `);

      // Create annual_baseline_reference table - stores annual baselines with monthly distribution
      await client.query(`
        CREATE TABLE IF NOT EXISTS annual_baseline_reference (
          id SERIAL PRIMARY KEY,
          data_source VARCHAR(20) NOT NULL CHECK (data_source IN ('baan', 'coupa', 'p2p')),
          fiscal_year INTEGER NOT NULL,
          category_type VARCHAR(50) NOT NULL CHECK (category_type IN (
            'commodity', 'supplier', 'entity', 'cost_group', 'account', 'cost_center'
          )),
          category_value VARCHAR(300) NOT NULL,
          annual_spend DECIMAL(15,2) NOT NULL,
          transaction_count INTEGER NOT NULL,
          monthly_distribution JSONB,
          quarterly_distribution JSONB,
          avg_monthly_spend DECIMAL(15,2),
          spend_volatility DECIMAL(10,2),
          seasonality_factor DECIMAL(5,2),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          CONSTRAINT unique_annual_baseline UNIQUE (
            data_source, fiscal_year, category_type, category_value
          )
        )
      `);

      // Create spend_cube_summary table - multi-dimensional OLAP-style cube
      await client.query(`
        CREATE TABLE IF NOT EXISTS spend_cube_summary (
          id SERIAL PRIMARY KEY,
          data_source VARCHAR(20) NOT NULL CHECK (data_source IN ('baan', 'coupa', 'p2p')),
          dimension_key VARCHAR(500) NOT NULL,
          dimension_values JSONB NOT NULL,
          time_period VARCHAR(20) NOT NULL,
          time_grain VARCHAR(10) NOT NULL CHECK (time_grain IN ('year', 'quarter', 'month')),
          total_spend DECIMAL(15,2) NOT NULL,
          transaction_count INTEGER NOT NULL,
          aggregation_level INTEGER NOT NULL,
          metric_values JSONB,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          CONSTRAINT unique_cube_dimension UNIQUE (
            data_source, dimension_key, time_period, time_grain
          )
        )
      `);

      // Create coupa_validation_metrics table - Coupa-specific pre-aggregated metrics
      await client.query(`
        CREATE TABLE IF NOT EXISTS coupa_validation_metrics (
          id SERIAL PRIMARY KEY,
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter VARCHAR(10),
          fiscal_month VARCHAR(10),
          hfm_entity VARCHAR(100) NOT NULL,
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          cost_center VARCHAR(200),
          account_code VARCHAR(20),
          total_amount DECIMAL(15,2) NOT NULL,
          transaction_count INTEGER NOT NULL,
          unique_cost_centers INTEGER,
          avg_transaction_amount DECIMAL(15,2),
          entity_total DECIMAL(15,2),
          cost_group_total DECIMAL(15,2),
          account_total DECIMAL(15,2),
          entity_pct DECIMAL(5,2),
          cost_group_pct DECIMAL(5,2),
          account_pct DECIMAL(5,2),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          CONSTRAINT unique_coupa_metrics UNIQUE (
            fiscal_year, fiscal_quarter, fiscal_month,
            hfm_entity, hfm_cost_group, fim_account, cost_center
          )
        )
      `);

      // Create indexes for hfm_hierarchy_validation
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hfm_hierarchy_year 
        ON hfm_hierarchy_validation(fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hfm_hierarchy_entity 
        ON hfm_hierarchy_validation(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hfm_hierarchy_cost_group 
        ON hfm_hierarchy_validation(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hfm_hierarchy_commodity 
        ON hfm_hierarchy_validation(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_hfm_hierarchy_supplier 
        ON hfm_hierarchy_validation(supplier);
      `);

      // Create indexes for annual_baseline_reference
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_annual_baseline_year 
        ON annual_baseline_reference(fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_annual_baseline_category 
        ON annual_baseline_reference(category_type, category_value);
      `);

      // Create indexes for spend_cube_summary
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_spend_cube_dimension 
        ON spend_cube_summary(dimension_key);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_spend_cube_period 
        ON spend_cube_summary(time_period);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_spend_cube_grain 
        ON spend_cube_summary(time_grain);
      `);

      // Create indexes for coupa_validation_metrics
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupa_metrics_year 
        ON coupa_validation_metrics(fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupa_metrics_entity 
        ON coupa_validation_metrics(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupa_metrics_cost_group 
        ON coupa_validation_metrics(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_coupa_metrics_account 
        ON coupa_validation_metrics(fim_account);
      `);

      console.log('Validation tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Validation tables setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupFactTablesSchema() {
    const client = await this.getClient();
    
    try {
      // Enable extensions
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      await client.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
      
      // Create fact_full_hierarchy table - Complete 8-level hierarchy (P2P + Baan + Coupa matches)
      await client.query(`
        CREATE TABLE IF NOT EXISTS fact_full_hierarchy (
          id SERIAL PRIMARY KEY,
          p2p_transaction_id INTEGER NOT NULL,
          data_source VARCHAR(20) DEFAULT 'baan+coupa',
          
          -- 8-Level Hierarchy Dimensions
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          cost_center VARCHAR(200),
          account VARCHAR(200),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          
          -- Temporal Dimensions
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter INTEGER,
          fiscal_month INTEGER,
          fiscal_day DATE,
          
          -- Measures
          amount_monthly DECIMAL(15,2) NOT NULL,
          amount_quarterly DECIMAL(15,2),
          amount_yearly DECIMAL(15,2),
          transaction_count INTEGER DEFAULT 1,
          
          -- Metadata
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          -- Constraints
          CONSTRAINT unique_transaction_full UNIQUE (p2p_transaction_id)
        )
      `);

      // Create fact_financial_only table - P2P + Coupa only (missing Commodity/Supplier from Baan)
      await client.query(`
        CREATE TABLE IF NOT EXISTS fact_financial_only (
          id SERIAL PRIMARY KEY,
          p2p_transaction_id INTEGER NOT NULL,
          data_source VARCHAR(20) DEFAULT 'coupa_only',
          
          -- 8-Level Hierarchy Dimensions (partial - missing commodity/supplier)
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          cost_center VARCHAR(200),
          account VARCHAR(200),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          
          -- Temporal Dimensions
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter INTEGER,
          fiscal_month INTEGER,
          fiscal_day DATE,
          
          -- Measures
          amount_monthly DECIMAL(15,2) NOT NULL,
          amount_quarterly DECIMAL(15,2),
          amount_yearly DECIMAL(15,2),
          transaction_count INTEGER DEFAULT 1,
          
          -- Metadata
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          -- Constraints
          CONSTRAINT unique_transaction_financial UNIQUE (p2p_transaction_id)
        )
      `);

      // Create fact_operational_only table - P2P + Baan only (missing HFM hierarchy from Coupa)
      await client.query(`
        CREATE TABLE IF NOT EXISTS fact_operational_only (
          id SERIAL PRIMARY KEY,
          p2p_transaction_id INTEGER NOT NULL,
          data_source VARCHAR(20) DEFAULT 'baan_only',
          
          -- 8-Level Hierarchy Dimensions (partial - missing HFM hierarchy)
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          cost_center VARCHAR(200),
          account VARCHAR(200),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          
          -- Temporal Dimensions
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter INTEGER,
          fiscal_month INTEGER,
          fiscal_day DATE,
          
          -- Measures
          amount_monthly DECIMAL(15,2) NOT NULL,
          amount_quarterly DECIMAL(15,2),
          amount_yearly DECIMAL(15,2),
          transaction_count INTEGER DEFAULT 1,
          
          -- Metadata
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          -- Constraints
          CONSTRAINT unique_transaction_operational UNIQUE (p2p_transaction_id)
        )
      `);

      // Create fact_orphan table - P2P transactions only (no Baan or Coupa match)
      await client.query(`
        CREATE TABLE IF NOT EXISTS fact_orphan (
          id SERIAL PRIMARY KEY,
          p2p_transaction_id INTEGER NOT NULL,
          data_source VARCHAR(20) DEFAULT 'p2p_only',
          
          -- 8-Level Hierarchy Dimensions (minimal data)
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          cost_center VARCHAR(200),
          account VARCHAR(200),
          commodity VARCHAR(200),
          supplier VARCHAR(300),
          
          -- Temporal Dimensions
          fiscal_year INTEGER NOT NULL,
          fiscal_quarter INTEGER,
          fiscal_month INTEGER,
          fiscal_day DATE,
          
          -- Measures
          amount_monthly DECIMAL(15,2) NOT NULL,
          amount_quarterly DECIMAL(15,2),
          amount_yearly DECIMAL(15,2),
          transaction_count INTEGER DEFAULT 1,
          
          -- Metadata
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          -- Constraints
          CONSTRAINT unique_transaction_orphan UNIQUE (p2p_transaction_id)
        )
      `);

      // Create indexes for fact_full_hierarchy
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_p2p_transaction 
        ON fact_full_hierarchy(p2p_transaction_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_temporal 
        ON fact_full_hierarchy(fiscal_year, fiscal_quarter, fiscal_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_entity 
        ON fact_full_hierarchy(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_cost_group 
        ON fact_full_hierarchy(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_account 
        ON fact_full_hierarchy(account);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_cost_center 
        ON fact_full_hierarchy(cost_center);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_commodity 
        ON fact_full_hierarchy(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_supplier 
        ON fact_full_hierarchy(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_entity_year 
        ON fact_full_hierarchy(hfm_entity, fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_full_commodity_supplier_year 
        ON fact_full_hierarchy(commodity, supplier, fiscal_year);
      `);

      // Create indexes for fact_financial_only
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_p2p_transaction 
        ON fact_financial_only(p2p_transaction_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_temporal 
        ON fact_financial_only(fiscal_year, fiscal_quarter, fiscal_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_entity 
        ON fact_financial_only(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_cost_group 
        ON fact_financial_only(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_account 
        ON fact_financial_only(account);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_cost_center 
        ON fact_financial_only(cost_center);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_commodity 
        ON fact_financial_only(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_supplier 
        ON fact_financial_only(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_entity_year 
        ON fact_financial_only(hfm_entity, fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_financial_commodity_supplier_year 
        ON fact_financial_only(commodity, supplier, fiscal_year);
      `);

      // Create indexes for fact_operational_only
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_p2p_transaction 
        ON fact_operational_only(p2p_transaction_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_temporal 
        ON fact_operational_only(fiscal_year, fiscal_quarter, fiscal_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_entity 
        ON fact_operational_only(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_cost_group 
        ON fact_operational_only(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_account 
        ON fact_operational_only(account);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_cost_center 
        ON fact_operational_only(cost_center);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_commodity 
        ON fact_operational_only(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_supplier 
        ON fact_operational_only(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_entity_year 
        ON fact_operational_only(hfm_entity, fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_operational_commodity_supplier_year 
        ON fact_operational_only(commodity, supplier, fiscal_year);
      `);

      // Create indexes for fact_orphan
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_p2p_transaction 
        ON fact_orphan(p2p_transaction_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_temporal 
        ON fact_orphan(fiscal_year, fiscal_quarter, fiscal_month);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_entity 
        ON fact_orphan(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_cost_group 
        ON fact_orphan(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_account 
        ON fact_orphan(account);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_cost_center 
        ON fact_orphan(cost_center);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_commodity 
        ON fact_orphan(commodity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_supplier 
        ON fact_orphan(supplier);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_entity_year 
        ON fact_orphan(hfm_entity, fiscal_year);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_orphan_commodity_supplier_year 
        ON fact_orphan(commodity, supplier, fiscal_year);
      `);

      console.log('Fact tables schema setup completed successfully');
      return true;
    } catch (error) {
      console.error('Fact tables schema setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupDimensionTables() {
    const client = await this.getClient();
    
    try {
      // Enable extensions
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      
      // Create dim_hfm_entity table
      await client.query(`
        CREATE TABLE IF NOT EXISTS dim_hfm_entity (
          id SERIAL PRIMARY KEY,
          entity_code VARCHAR(100) NOT NULL UNIQUE,
          entity_name VARCHAR(200) NOT NULL,
          parent_entity VARCHAR(100),
          hierarchy_level INTEGER,
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create dim_cost_center table
      await client.query(`
        CREATE TABLE IF NOT EXISTS dim_cost_center (
          id SERIAL PRIMARY KEY,
          cost_center_code VARCHAR(200) NOT NULL UNIQUE,
          cost_center_name VARCHAR(300) NOT NULL,
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create dim_commodity table
      await client.query(`
        CREATE TABLE IF NOT EXISTS dim_commodity (
          id SERIAL PRIMARY KEY,
          commodity_code VARCHAR(200) NOT NULL UNIQUE,
          commodity_name VARCHAR(300) NOT NULL,
          category VARCHAR(200),
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create dim_supplier table
      await client.query(`
        CREATE TABLE IF NOT EXISTS dim_supplier (
          id SERIAL PRIMARY KEY,
          supplier_code VARCHAR(300) NOT NULL UNIQUE,
          supplier_name VARCHAR(400) NOT NULL,
          commodity_category VARCHAR(200),
          embedding vector(768),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for dim_hfm_entity
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_entity_code 
        ON dim_hfm_entity(entity_code);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_entity_parent 
        ON dim_hfm_entity(parent_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_entity_level 
        ON dim_hfm_entity(hierarchy_level);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_entity_embedding 
        ON dim_hfm_entity USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create indexes for dim_cost_center
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_cost_center_code 
        ON dim_cost_center(cost_center_code);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_cost_center_entity 
        ON dim_cost_center(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_cost_center_group 
        ON dim_cost_center(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_cost_center_embedding 
        ON dim_cost_center USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create indexes for dim_commodity
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_commodity_code 
        ON dim_commodity(commodity_code);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_commodity_category 
        ON dim_commodity(category);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_commodity_embedding 
        ON dim_commodity USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create indexes for dim_supplier
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_supplier_code 
        ON dim_supplier(supplier_code);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_supplier_category 
        ON dim_supplier(commodity_category);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dim_supplier_embedding 
        ON dim_supplier USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      console.log('Dimension tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Dimension tables setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupFactTableViews() {
    const client = await this.getClient();
    
    try {
      // Create view_spend_by_hierarchy - Union ALL 4 fact tables with data completeness scoring
      await client.query(`
        CREATE OR REPLACE VIEW view_spend_by_hierarchy AS
        SELECT 
          id,
          p2p_transaction_id,
          data_source,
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
          amount_yearly,
          transaction_count,
          CASE 
            WHEN data_source = 'baan+coupa' THEN 100
            WHEN data_source IN ('coupa_only', 'baan_only') THEN 60
            ELSE 20
          END as data_completeness_score
        FROM fact_full_hierarchy
        UNION ALL
        SELECT 
          id,
          p2p_transaction_id,
          data_source,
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
          amount_yearly,
          transaction_count,
          CASE 
            WHEN data_source = 'baan+coupa' THEN 100
            WHEN data_source IN ('coupa_only', 'baan_only') THEN 60
            ELSE 20
          END as data_completeness_score
        FROM fact_financial_only
        UNION ALL
        SELECT 
          id,
          p2p_transaction_id,
          data_source,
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
          amount_yearly,
          transaction_count,
          CASE 
            WHEN data_source = 'baan+coupa' THEN 100
            WHEN data_source IN ('coupa_only', 'baan_only') THEN 60
            ELSE 20
          END as data_completeness_score
        FROM fact_operational_only
        UNION ALL
        SELECT 
          id,
          p2p_transaction_id,
          data_source,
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
          amount_yearly,
          transaction_count,
          CASE 
            WHEN data_source = 'baan+coupa' THEN 100
            WHEN data_source IN ('coupa_only', 'baan_only') THEN 60
            ELSE 20
          END as data_completeness_score
        FROM fact_orphan
      `);

      // Create view_monthly_rollup - Monthly aggregations across all tiers
      await client.query(`
        CREATE OR REPLACE VIEW view_monthly_rollup AS
        SELECT 
          fiscal_year,
          fiscal_month,
          hfm_entity,
          cost_center,
          commodity,
          supplier,
          SUM(amount_monthly) as total_monthly_spend,
          COUNT(DISTINCT p2p_transaction_id) as transaction_count,
          STRING_AGG(DISTINCT data_source, ', ' ORDER BY data_source) as data_source
        FROM view_spend_by_hierarchy
        WHERE fiscal_month IS NOT NULL
        GROUP BY 
          fiscal_year,
          fiscal_month,
          hfm_entity,
          cost_center,
          commodity,
          supplier
      `);

      // Create view_quarterly_rollup - Quarterly aggregations across all tiers
      await client.query(`
        CREATE OR REPLACE VIEW view_quarterly_rollup AS
        SELECT 
          fiscal_year,
          fiscal_quarter,
          hfm_entity,
          hfm_cost_group,
          fim_account,
          SUM(amount_quarterly) as total_quarterly_spend,
          COUNT(DISTINCT p2p_transaction_id) as transaction_count,
          STRING_AGG(DISTINCT data_source, ', ' ORDER BY data_source) as data_source
        FROM view_spend_by_hierarchy
        WHERE fiscal_quarter IS NOT NULL
        GROUP BY 
          fiscal_year,
          fiscal_quarter,
          hfm_entity,
          hfm_cost_group,
          fim_account
      `);

      console.log('Fact table views setup completed successfully');
      return true;
    } catch (error) {
      console.error('Fact table views setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupInsightsTable() {
    const client = await this.getClient()
    
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS ai_insights (
          id SERIAL PRIMARY KEY,
          title VARCHAR(200) NOT NULL,
          description TEXT NOT NULL,
          category VARCHAR(100),
          priority VARCHAR(20),
          impact TEXT,
          savings_amount DECIMAL(15,2),
          savings_percentage DECIMAL(5,2),
          evidence_sql TEXT,
          evidence_summary TEXT,
          chart_type VARCHAR(50),
          confidence DECIMAL(3,2),
          status VARCHAR(20) DEFAULT 'pending',
          
          deep_dive_summary TEXT,
          deep_dive_questions JSONB,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_category 
        ON ai_insights(category);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_priority 
        ON ai_insights(priority);
      `);

      console.log('Insights table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Insights table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupQueryHistoryTable() {
    const client = await this.getClient()
    
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS query_history (
          id SERIAL PRIMARY KEY,
          query TEXT NOT NULL,
          persona VARCHAR(50),
          location VARCHAR(100),
          classification JSONB,
          tool_used VARCHAR(50),
          strategy VARCHAR(50),
          data_source VARCHAR(20),
          row_count INTEGER,
          execution_time_ms INTEGER,
          confidence DECIMAL(3,2),
          sql_generated TEXT,
          success BOOLEAN DEFAULT TRUE,
          error_message TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_history_persona 
        ON query_history(persona);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_history_tool 
        ON query_history(tool_used);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_history_created_at 
        ON query_history(created_at DESC);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_history_success 
        ON query_history(success);
      `);

      console.log('Query history table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Query history table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupSchemaEmbeddings() {
    const client = await this.getClient()
    
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_embeddings (
          id SERIAL PRIMARY KEY,
          element_type VARCHAR(50) NOT NULL,
          element_id VARCHAR(200) NOT NULL,
          element_name VARCHAR(200) NOT NULL,
          description TEXT NOT NULL,
          natural_language_terms TEXT[] NOT NULL,
          embedding vector(768),
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS schema_embeddings_vector_idx 
        ON schema_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS schema_embeddings_type_idx 
        ON schema_embeddings(element_type);
      `);

      console.log('Schema embeddings table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Schema embeddings table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async logQueryExecution(params: {
    query: string;
    persona: string;
    location: string;
    classification: any;
    toolUsed: string;
    strategy: string;
    dataSource: string;
    rowCount: number;
    executionTime: number;
    confidence: number;
    sqlGenerated: string;
    success: boolean;
    errorMessage?: string;
  }) {
    try {
      await this.query(`
        INSERT INTO query_history (
          query, persona, location, classification, tool_used, strategy, 
          data_source, row_count, execution_time_ms, confidence, 
          sql_generated, success, error_message
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        params.query,
        params.persona,
        params.location,
        JSON.stringify(params.classification),
        params.toolUsed,
        params.strategy,
        params.dataSource,
        params.rowCount,
        params.executionTime,
        params.confidence,
        params.sqlGenerated,
        params.success,
        params.errorMessage || null
      ]);
    } catch (error) {
      console.error('Failed to log query execution:', error);
    }
  }

  static async setupDatabase() {
    const client = await this.getClient();
    
    try {
      // Enable pgvector extension
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      
      // Create the financial_data table based on CSV structure
      await client.query(`
        CREATE TABLE IF NOT EXISTS financial_data (
          id SERIAL PRIMARY KEY,
          fiscal_year_number INTEGER,
          fiscal_year_month VARCHAR(10),
          fiscal_year_week VARCHAR(10),
          fiscal_day DATE,
          finalization_date DATE,
          hfm_entity VARCHAR(100),
          hfm_cost_group VARCHAR(100),
          fim_account VARCHAR(100),
          account_code VARCHAR(20),
          account VARCHAR(200),
          cost_center_code VARCHAR(20),
          cost_center VARCHAR(200),
          amount DECIMAL(15,2),
          
          -- Vector columns for semantic search
          entity_embedding vector(1536),
          cost_group_embedding vector(1536),
          account_embedding vector(1536),
          cost_center_embedding vector(1536),
          combined_text_embedding vector(1536),
          
          -- Full text search
          search_text TEXT,
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_fiscal_year 
        ON financial_data(fiscal_year_number);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_entity 
        ON financial_data(hfm_entity);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_cost_group 
        ON financial_data(hfm_cost_group);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_amount 
        ON financial_data(amount);
      `);

      // Create vector similarity search indexes
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_entity_embedding 
        ON financial_data USING ivfflat (entity_embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_combined_embedding 
        ON financial_data USING ivfflat (combined_text_embedding vector_cosine_ops)
        WITH (lists = 100);
      `);

      // Create full text search index
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_financial_data_search_text 
        ON financial_data USING gin(to_tsvector('english', search_text));
      `);

      // Create user chat sessions table
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_chat_sessions (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          session_id VARCHAR(255) NOT NULL UNIQUE,
          title VARCHAR(500),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          message_count INTEGER DEFAULT 0
        )
      `);

      // Create chat messages table
      await client.query(`
        CREATE TABLE IF NOT EXISTS chat_messages (
          id SERIAL PRIMARY KEY,
          session_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          message_id VARCHAR(255) NOT NULL UNIQUE,
          role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant')),
          content TEXT NOT NULL,
          reasoning TEXT,
          sql_query TEXT,
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          FOREIGN KEY (session_id) REFERENCES user_chat_sessions(session_id) ON DELETE CASCADE
        )
      `);

      // Create stored message data table for SQL queries and evidence
      await client.query(`
        CREATE TABLE IF NOT EXISTS stored_message_data (
          id SERIAL PRIMARY KEY,
          message_id VARCHAR(255) NOT NULL UNIQUE,
          user_id VARCHAR(255) NOT NULL,
          sql_query TEXT,
          response_data JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create saved chats table for persisting conversations
      await client.query(`
        CREATE TABLE IF NOT EXISTS saved_chats (
          id SERIAL PRIMARY KEY,
          title VARCHAR(500) NOT NULL,
          messages JSONB NOT NULL,
          mode VARCHAR(20) DEFAULT 'analyst',
          created_at TIMESTAMP DEFAULT NOW() NOT NULL,
          updated_at TIMESTAMP DEFAULT NOW() NOT NULL
        )
      `);

      // Create indexes for chat tables
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_chat_sessions_user_id 
        ON user_chat_sessions(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_chat_sessions_updated_at 
        ON user_chat_sessions(updated_at DESC);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id 
        ON chat_messages(session_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id 
        ON chat_messages(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_stored_message_data_message_id 
        ON stored_message_data(message_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_stored_message_data_user_id 
        ON stored_message_data(user_id);
      `);

      // Create indexes for saved_chats table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_saved_chats_created_at 
        ON saved_chats(created_at DESC);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_saved_chats_mode 
        ON saved_chats(mode);
      `);

      // Add new columns to saved_chats table for enhanced functionality
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS folder VARCHAR(100) DEFAULT 'Uncategorized';
      `);
      
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS artifacts JSONB DEFAULT '[]'::jsonb;
      `);
      
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb;
      `);
      
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS share_id VARCHAR(100);
      `);
      
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS is_shared BOOLEAN DEFAULT false;
      `);
      
      await client.query(`
        ALTER TABLE saved_chats 
        ADD COLUMN IF NOT EXISTS category VARCHAR(100);
      `);

      // Create indexes for new saved_chats columns
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_saved_chats_folder 
        ON saved_chats(folder);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_saved_chats_share_id 
        ON saved_chats(share_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_saved_chats_is_shared 
        ON saved_chats(is_shared);
      `);

      // Add new columns to existing chat_messages table if they don't exist
      await client.query(`
        ALTER TABLE chat_messages 
        ADD COLUMN IF NOT EXISTS mode VARCHAR(50) DEFAULT 'analyst' CHECK (mode IN ('analyst', 'executive'));
      `);
      
      await client.query(`
        ALTER TABLE chat_messages 
        ADD COLUMN IF NOT EXISTS evidence_reference_id VARCHAR(255);
      `);

      // Add new columns to existing user_conversation_profiles table if they don't exist
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS default_mode VARCHAR(50) DEFAULT 'analyst' CHECK (default_mode IN ('analyst', 'executive'));
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS analysis_depth VARCHAR(50) DEFAULT 'detailed' CHECK (analysis_depth IN ('quick', 'detailed', 'comprehensive'));
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS visualization_style VARCHAR(50) DEFAULT 'mixed' CHECK (visualization_style IN ('charts', 'tables', 'mixed'));
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS response_format VARCHAR(50) DEFAULT 'standard' CHECK (response_format IN ('concise', 'standard', 'detailed'));
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS follow_up_suggestions BOOLEAN DEFAULT true;
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS data_source VARCHAR(50) DEFAULT 'combined' CHECK (data_source IN ('coupa', 'baan', 'combined'));
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS confidence_display BOOLEAN DEFAULT true;
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS location_preferences JSONB;
      `);
      
      await client.query(`
        ALTER TABLE user_conversation_profiles 
        ADD COLUMN IF NOT EXISTS analytics_preferences JSONB;
      `);

      // Create message feedback table for thumbs up/down feedback
      await client.query(`
        CREATE TABLE IF NOT EXISTS message_feedback (
          id SERIAL PRIMARY KEY,
          message_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          rating VARCHAR(20) NOT NULL CHECK (rating IN ('positive', 'negative')),
          notes TEXT,
          evidence_reference_id VARCHAR(255),
          feedback_type VARCHAR(50) DEFAULT 'general' CHECK (feedback_type IN ('general', 'accuracy', 'relevance', 'completeness')),
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          UNIQUE(message_id, user_id)
        )
      `);

      // Create evidence references table for linking messages to evidence
      await client.query(`
        CREATE TABLE IF NOT EXISTS evidence_references (
          id SERIAL PRIMARY KEY,
          evidence_id VARCHAR(255) NOT NULL UNIQUE,
          message_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          evidence_type VARCHAR(50) NOT NULL CHECK (evidence_type IN (
            'sql_query', 'data_analysis', 'chart', 'report', 'insight',
            'file_pdf', 'file_excel', 'file_word', 'file_csv', 'file_image', 'file_document'
          )),
          evidence_data JSONB NOT NULL,
          metadata JSONB,
          confidence_score DECIMAL(5,2),
          data_sources JSONB,
          artifact_url TEXT,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create file uploads table for tracking uploaded files
      await client.query(`
        CREATE TABLE IF NOT EXISTS file_uploads (
          id SERIAL PRIMARY KEY,
          file_id VARCHAR(255) NOT NULL UNIQUE,
          user_id VARCHAR(255) NOT NULL,
          original_filename VARCHAR(500),
          file_type VARCHAR(100),
          file_size BIGINT,
          mime_type VARCHAR(200),
          object_path TEXT,
          upload_context JSONB,
          processing_status VARCHAR(50) DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
          processing_result JSONB,
          chat_context JSONB,
          error_message TEXT,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          processed_at TIMESTAMP
        )
      `);

      // Create enhanced conversation context tables
      await client.query(`
        CREATE TABLE IF NOT EXISTS user_conversation_profiles (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL UNIQUE,
          query_patterns JSONB,
          user_preferences JSONB,
          data_source_usage JSONB,
          preferred_agent VARCHAR(50),
          frequent_queries JSONB,
          expertise_level VARCHAR(50) DEFAULT 'beginner',
          interaction_style VARCHAR(50) DEFAULT 'detailed',
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS conversation_episodes (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          conversation_id VARCHAR(255) NOT NULL,
          start_time TIMESTAMP NOT NULL,
          end_time TIMESTAMP,
          topic_summary TEXT,
          key_insights JSONB,
          user_satisfaction INTEGER,
          query_types JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for file uploads table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_file_uploads_user_id 
        ON file_uploads(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_file_uploads_file_id 
        ON file_uploads(file_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_file_uploads_status 
        ON file_uploads(processing_status);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_file_uploads_created_at 
        ON file_uploads(created_at DESC);
      `);

      // Create indexes for conversation context tables
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_user_id 
        ON user_conversation_profiles(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_user_id 
        ON conversation_episodes(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_conversation_id 
        ON conversation_episodes(conversation_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_end_time 
        ON conversation_episodes(end_time DESC);
      `);

      // Create indexes for new tables and columns
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_chat_messages_mode 
        ON chat_messages(mode);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_chat_messages_evidence_reference_id 
        ON chat_messages(evidence_reference_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_message_feedback_message_id 
        ON message_feedback(message_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_message_feedback_user_id 
        ON message_feedback(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_message_feedback_rating 
        ON message_feedback(rating);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_message_feedback_evidence_reference_id 
        ON message_feedback(evidence_reference_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_evidence_references_evidence_id 
        ON evidence_references(evidence_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_evidence_references_message_id 
        ON evidence_references(message_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_evidence_references_user_id 
        ON evidence_references(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_evidence_references_type 
        ON evidence_references(evidence_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_evidence_references_confidence 
        ON evidence_references(confidence_score DESC);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_default_mode 
        ON user_conversation_profiles(default_mode);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_data_source 
        ON user_conversation_profiles(data_source);
      `);

      // Create bulk insight jobs table for orchestrated analytics
      await client.query(`
        CREATE TABLE IF NOT EXISTS bulk_insight_jobs (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          analysis_type VARCHAR(100) NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'pending',
          insights JSONB,
          execution_time INTEGER DEFAULT 0,
          confidence DECIMAL(5,2) DEFAULT 0,
          data_sources_used JSONB,
          total_queries INTEGER DEFAULT 0,
          records_analyzed INTEGER DEFAULT 0,
          created_at TIMESTAMP DEFAULT NOW(),
          completed_at TIMESTAMP,
          error TEXT
        )
      `);

      // Create indexes for bulk insight jobs
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_user_id 
        ON bulk_insight_jobs(user_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_status 
        ON bulk_insight_jobs(status);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_created_at 
        ON bulk_insight_jobs(created_at DESC);
      `);

      // Setup Baan database tables
      await this.setupBaanDatabase();

      // Setup Coupa database tables
      await this.setupCoupaDatabase();

      // Setup analytics tables
      await this.setupAnalyticsTables();

      // Setup validation tables
      await this.setupValidationTables();

      console.log('Database setup completed successfully');
      return true;
    } catch (error) {
      console.error('Database setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async importCSVData(csvData: any[]) {
    const client = await this.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Clear existing data
      await client.query('TRUNCATE TABLE financial_data RESTART IDENTITY');
      
      const insertQuery = `
        INSERT INTO financial_data (
          fiscal_year_number, fiscal_year_month, fiscal_year_week, 
          fiscal_day, finalization_date, hfm_entity, hfm_cost_group,
          fim_account, account_code, account, cost_center_code, 
          cost_center, amount, search_text
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      `;

      let importedCount = 0;
      
      for (const row of csvData) {
        try {
          // Parse amount (remove $ and commas)
          const amountStr = row.Amount?.toString().replace(/[$,\s]/g, '') || '0';
          const amount = parseFloat(amountStr) || 0;
          
          // Parse dates
          const fiscalDay = row['Fiscal Day'] ? new Date(row['Fiscal Day']) : null;
          const finalizationDate = row['Finalization Date'] ? new Date(row['Finalization Date']) : null;
          
          // Create search text for full-text search
          const searchText = [
            row['HFM Entity'],
            row['HFM Cost Group'],
            row['Account'],
            row['Cost Center']
          ].filter(Boolean).join(' ');

          await client.query(insertQuery, [
            parseInt(row['Fiscal Year Number']) || null,
            row['Fiscal Year Month'],
            row['Fiscal Year Week'],
            fiscalDay,
            finalizationDate,
            row['HFM Entity'],
            row['HFM Cost Group'],
            row['FIM Account'],
            row['Account Code'],
            row['Account'],
            row['Cost Center Code'],
            row['Cost Center'],
            amount,
            searchText
          ]);
          
          importedCount++;
          
          if (importedCount % 1000 === 0) {
            console.log(`Imported ${importedCount} records...`);
          }
        } catch (rowError) {
          console.error(`Error importing row ${importedCount + 1}:`, rowError);
          // Continue with next row
        }
      }
      
      await client.query('COMMIT');
      console.log(`Successfully imported ${importedCount} records`);
      return importedCount;
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('CSV import failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async importBaanCSVData(csvData: any[]) {
    const client = await this.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Clear existing data
      await client.query('TRUNCATE TABLE baanspending RESTART IDENTITY');
      
      const insertQuery = `
        INSERT INTO baanspending (
          invoice_created_date, year, month, quarter, quarter_year,
          commodity, description, supplier, reporting_total, po_ship_to_city,
          chart_of_accounts, accounting_currency, invoice_number, search_text
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      `;

      let importedCount = 0;
      
      for (const row of csvData) {
        try {
          // Parse amount (remove $ and commas)
          const amountStr = row['Reporting Total']?.toString().replace(/[$,\s]/g, '') || '0';
          const amount = parseFloat(amountStr) || 0;
          
          // Parse invoice created date
          const invoiceDate = row['Invoice Created Date'] ? new Date(row['Invoice Created Date']) : null;
          
          // Create search text for full-text search
          const searchText = [
            row['Commodity'],
            row['Description'],
            row['Supplier'],
            row['PO Ship-To City']
          ].filter(Boolean).join(' ');

          await client.query(insertQuery, [
            invoiceDate,
            parseInt(row['Year']) || null,
            parseInt(row['Month']) || null,
            row['Quarter'],
            row['QY'],
            row['Commodity'],
            row['Description'],
            row['Supplier'],
            amount,
            row['PO Ship-To City'],
            row['Chart Of Accounts'],
            row['Accounting Total Currency'],
            row['Invoice #'],
            searchText
          ]);
          
          importedCount++;
          
          if (importedCount % 1000 === 0) {
            console.log(`Imported ${importedCount} Baan records...`);
          }
        } catch (rowError) {
          console.error(`Error importing Baan row ${importedCount + 1}:`, rowError);
          // Continue with next row
        }
      }
      
      await client.query('COMMIT');
      console.log(`Successfully imported ${importedCount} Baan records`);
      return importedCount;
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Baan CSV import failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async importCoupaData(csvData: any[], limit?: number) {
    const client = await this.getClient();
    
    try {
      await client.query('BEGIN');
      
      // Clear existing data
      await client.query('TRUNCATE TABLE coupaspending RESTART IDENTITY');
      
      const insertQuery = `
        INSERT INTO coupaspending (
          fiscal_year_number, fiscal_quarter_number, fiscal_year_month, fiscal_year_week, 
          fiscal_day, finalization_date, hfm_entity, hfm_cost_group,
          fim_account, account_code, account, cost_center, 
          transaction_type_code, reference, amount, search_text
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      `;

      let importedCount = 0;
      const dataToImport = limit ? csvData.slice(0, limit) : csvData;
      
      for (const row of dataToImport) {
        try {
          // Parse amount (remove $ and commas)
          const amountStr = row.Amount?.toString().replace(/[$,\s]/g, '') || '0';
          const amount = parseFloat(amountStr) || 0;
          
          // Parse dates
          const fiscalDay = row['Fiscal Day'] ? new Date(row['Fiscal Day']) : null;
          const finalizationDate = row['Finalization Date'] ? new Date(row['Finalization Date']) : null;
          
          // Get fiscal quarter (can read from CSV or derive as fallback)
          const fiscalQuarter = parseInt(row['Fiscal Quarter Number']) || this.deriveFiscalQuarter(row['Fiscal Year Month']);
          
          // Create search text for full-text search
          const searchText = [
            row['HFM Entity'],
            row['HFM Cost Group'],
            row['Account'],
            row['Cost Center']
          ].filter(Boolean).join(' ');

          await client.query(insertQuery, [
            parseInt(row['Fiscal Year Number']) || null,
            fiscalQuarter,
            row['Fiscal Year Month'],
            row['Fiscal Year Week'],
            fiscalDay,
            finalizationDate,
            row['HFM Entity'],
            row['HFM Cost Group'],
            row['FIM Account'],
            row['Account Code'],
            row['Account'],
            row['Cost Center'],
            row['Transaction Type Code'] || null,
            row['Reference'] || null,
            amount,
            searchText
          ]);
          
          importedCount++;
          
          if (importedCount % 1000 === 0) {
            console.log(`Imported ${importedCount} Coupa records...`);
          }
        } catch (rowError) {
          console.error(`Error importing Coupa row ${importedCount + 1}:`, rowError);
          // Continue with next row
        }
      }
      
      await client.query('COMMIT');
      console.log(`Successfully imported ${importedCount} Coupa records`);
      return importedCount;
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Coupa CSV import failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async semanticSearch(query: string, embedding: number[], limit: number = 10, tableName: string = 'financial_data') {
    const client = await this.getClient();
    
    try {
      const searchQuery = `
        SELECT 
          *,
          1 - (combined_text_embedding <=> $1::vector) AS similarity_score
        FROM ${tableName} 
        WHERE combined_text_embedding IS NOT NULL
        ORDER BY combined_text_embedding <=> $1::vector
        LIMIT $2
      `;
      
      const result = await client.query(searchQuery, [JSON.stringify(embedding), limit]);
      return result.rows;
    } catch (error) {
      console.error('Semantic search failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async textSearch(query: string, limit: number = 10, tableName: string = 'financial_data') {
    const client = await this.getClient();
    
    try {
      const searchQuery = `
        SELECT *,
               ts_rank(to_tsvector('english', search_text), plainto_tsquery('english', $1)) as rank
        FROM ${tableName} 
        WHERE to_tsvector('english', search_text) @@ plainto_tsquery('english', $1)
        ORDER BY rank DESC
        LIMIT $2
      `;
      
      const result = await client.query(searchQuery, [query, limit]);
      return result.rows;
    } catch (error) {
      console.error('Text search failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async getFinancialSummary(filters: any = {}, tableName: string = 'financial_data') {
    const client = await this.getClient();
    
    try {
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];
      let paramCount = 0;

      if (filters.entity) {
        paramCount++;
        whereClause += ` AND hfm_entity ILIKE $${paramCount}`;
        params.push(`%${filters.entity}%`);
      }

      if (filters.costGroup) {
        paramCount++;
        whereClause += ` AND hfm_cost_group ILIKE $${paramCount}`;
        params.push(`%${filters.costGroup}%`);
      }

      if (filters.year) {
        paramCount++;
        whereClause += ` AND fiscal_year_number = $${paramCount}`;
        params.push(filters.year);
      }

      const summaryQuery = `
        SELECT 
          hfm_entity,
          hfm_cost_group,
          COUNT(*) as transaction_count,
          SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as total_amount,
          AVG(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as avg_amount,
          MIN(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as min_amount,
          MAX(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as max_amount
        FROM ${tableName} 
        ${whereClause}
        AND CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2)) > 0
        GROUP BY hfm_entity, hfm_cost_group
        ORDER BY total_amount DESC
        LIMIT 50
      `;
      
      const result = await client.query(summaryQuery, params);
      return result.rows;
    } catch (error) {
      console.error('Financial summary failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async getBaanSummary(filters: any = {}) {
    const client = await this.getClient();
    
    try {
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];
      let paramCount = 0;

      if (filters.entity) {
        paramCount++;
        whereClause += ` AND supplier ILIKE $${paramCount}`;
        params.push(`%${filters.entity}%`);
      }

      if (filters.costGroup) {
        paramCount++;
        whereClause += ` AND commodity ILIKE $${paramCount}`;
        params.push(`%${filters.costGroup}%`);
      }

      if (filters.year) {
        paramCount++;
        whereClause += ` AND year = $${paramCount}`;
        params.push(filters.year);
      }

      if (filters.quarter) {
        paramCount++;
        whereClause += ` AND quarter = $${paramCount}`;
        params.push(`Q${filters.quarter}`);
      }

      const summaryQuery = `
        SELECT 
          supplier as hfm_entity,
          commodity as hfm_cost_group,
          COUNT(*) as transaction_count,
          SUM(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as total_amount,
          AVG(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as avg_amount,
          MIN(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as min_amount,
          MAX(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as max_amount
        FROM baanspending 
        ${whereClause}
        AND CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2)) > 0
        GROUP BY supplier, commodity
        ORDER BY total_amount DESC
        LIMIT 50
      `;
      
      const result = await client.query(summaryQuery, params);
      return result.rows;
    } catch (error) {
      console.error('Baan summary failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupMetadataAndContextTables() {
    const client = await this.getClient();
    
    try {
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      
      // Data Dictionary table - stores field definitions with embeddings
      await client.query(`
        CREATE TABLE IF NOT EXISTS data_dictionary (
          id SERIAL PRIMARY KEY,
          table_name VARCHAR(100) NOT NULL,
          field_name VARCHAR(100) NOT NULL,
          display_name VARCHAR(200),
          data_type VARCHAR(50),
          description TEXT,
          business_rules TEXT,
          example_values TEXT,
          is_required BOOLEAN DEFAULT false,
          location VARCHAR(100) DEFAULT 'Asheville NC',
          category VARCHAR(100),
          
          -- Vector embedding for semantic search (768-dim for Gemini)
          embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          
          UNIQUE(table_name, field_name)
        )
      `);
      
      // Schema Metadata table - stores table relationships and structure
      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_metadata (
          id SERIAL PRIMARY KEY,
          table_name VARCHAR(100) NOT NULL UNIQUE,
          display_name VARCHAR(200),
          description TEXT,
          primary_key VARCHAR(100),
          location VARCHAR(100) DEFAULT 'Asheville NC',
          data_source VARCHAR(50),
          record_count INTEGER,
          relationships JSONB,
          
          -- Vector embedding for semantic search
          embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      
      // Financial Glossary table - manufacturing overhead and procurement terms
      await client.query(`
        CREATE TABLE IF NOT EXISTS financial_glossary (
          id SERIAL PRIMARY KEY,
          term VARCHAR(200) NOT NULL UNIQUE,
          abbreviation VARCHAR(50),
          definition TEXT NOT NULL,
          category VARCHAR(100),
          usage_examples TEXT,
          related_terms TEXT[],
          manufacturing_context TEXT,
          
          -- Vector embedding for semantic search
          embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      
      // Query Patterns table - common manufacturing overhead queries
      await client.query(`
        CREATE TABLE IF NOT EXISTS query_patterns (
          id SERIAL PRIMARY KEY,
          pattern_name VARCHAR(200) NOT NULL UNIQUE,
          natural_language_query TEXT NOT NULL,
          intent_category VARCHAR(100),
          required_fields TEXT[],
          suggested_sql TEXT,
          expected_result_structure JSONB,
          manufacturing_context TEXT,
          
          -- Vector embedding for semantic search
          embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      
      // Conversation Context table - tracks entities and Q&A for multi-turn conversations
      await client.query(`
        CREATE TABLE IF NOT EXISTS conversation_context (
          id SERIAL PRIMARY KEY,
          session_id VARCHAR(255) NOT NULL,
          message_id VARCHAR(255),
          
          -- Extracted entities
          suppliers TEXT[],
          cost_centers TEXT[],
          time_periods TEXT[],
          locations TEXT[],
          metrics TEXT[],
          
          -- Questions and answers for progressive disclosure
          questions_asked JSONB,
          answers_provided JSONB,
          
          -- Query mapping
          original_query TEXT,
          enriched_query TEXT,
          resolved_references JSONB,
          
          -- Conversation phase
          phase VARCHAR(50) DEFAULT 'initial',
          
          -- Vector embedding for semantic recall
          context_embedding vector(768),
          
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      
      // Update AI Insights table with governance fields
      await client.query(`
        ALTER TABLE ai_insights 
        ADD COLUMN IF NOT EXISTS governance_status VARCHAR(50) DEFAULT 'draft',
        ADD COLUMN IF NOT EXISTS review_notes TEXT,
        ADD COLUMN IF NOT EXISTS approved_by VARCHAR(255),
        ADD COLUMN IF NOT EXISTS approval_date TIMESTAMP,
        ADD COLUMN IF NOT EXISTS data_source_trace TEXT,
        ADD COLUMN IF NOT EXISTS source_tables TEXT[],
        ADD COLUMN IF NOT EXISTS source_query TEXT
      `);
      
      // Create indexes for data_dictionary
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_data_dict_table_name 
        ON data_dictionary(table_name);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_data_dict_field_name 
        ON data_dictionary(field_name);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_data_dict_location 
        ON data_dictionary(location);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_data_dict_embedding 
        ON data_dictionary USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 50);
      `);
      
      // Create indexes for schema_metadata
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_schema_meta_table_name 
        ON schema_metadata(table_name);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_schema_meta_location 
        ON schema_metadata(location);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_schema_meta_embedding 
        ON schema_metadata USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 50);
      `);
      
      // Create indexes for financial_glossary
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_glossary_term 
        ON financial_glossary(term);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_glossary_category 
        ON financial_glossary(category);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_glossary_embedding 
        ON financial_glossary USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 50);
      `);
      
      // Create indexes for query_patterns
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_patterns_intent 
        ON query_patterns(intent_category);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_query_patterns_embedding 
        ON query_patterns USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 50);
      `);
      
      // Create indexes for conversation_context
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conv_context_session 
        ON conversation_context(session_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conv_context_phase 
        ON conversation_context(phase);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_conv_context_embedding 
        ON conversation_context USING ivfflat (context_embedding vector_cosine_ops)
        WITH (lists = 50);
      `);
      
      // Create indexes for ai_insights governance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_governance_status 
        ON ai_insights(governance_status);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_approved_by 
        ON ai_insights(approved_by);
      `);

      console.log('Metadata and context tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Metadata and context tables setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupBatchInsightsGeneration() {
    const client = await this.getClient()
    
    try {
      // Enhance ai_insights table for batch generation
      await client.query(`
        ALTER TABLE ai_insights 
        ADD COLUMN IF NOT EXISTS generation_method VARCHAR(50) DEFAULT 'manual',
        ADD COLUMN IF NOT EXISTS batch_id VARCHAR(255),
        ADD COLUMN IF NOT EXISTS source_data JSONB,
        ADD COLUMN IF NOT EXISTS validation_metrics JSONB,
        ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS rejection_reason TEXT
      `);

      // Create insight_generation_jobs table
      await client.query(`
        CREATE TABLE IF NOT EXISTS insight_generation_jobs (
          id VARCHAR(255) PRIMARY KEY,
          status VARCHAR(50) DEFAULT 'running',
          
          -- Job parameters
          timeframe VARCHAR(100),
          categories TEXT[],
          quality_threshold VARCHAR(50),
          quantity INTEGER,
          
          -- Progress tracking
          total_insights INTEGER DEFAULT 0,
          generated_insights INTEGER DEFAULT 0,
          failed_insights INTEGER DEFAULT 0,
          
          -- Results summary
          high_confidence_count INTEGER DEFAULT 0,
          medium_confidence_count INTEGER DEFAULT 0,
          low_confidence_count INTEGER DEFAULT 0,
          
          -- Metadata
          triggered_by VARCHAR(255),
          error_message TEXT,
          
          created_at TIMESTAMP DEFAULT NOW(),
          started_at TIMESTAMP,
          completed_at TIMESTAMP,
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);

      // Create indexes for batch insights
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_generation_method 
        ON ai_insights(generation_method);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_batch_id 
        ON ai_insights(batch_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_approved_at 
        ON ai_insights(approved_at);
      `);

      // Create indexes for jobs table
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_jobs_status 
        ON insight_generation_jobs(status);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_jobs_created_at 
        ON insight_generation_jobs(created_at DESC);
      `);

      console.log('Batch insights generation tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Batch insights setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupJobQueueTable() {
    const client = await this.getClient()
    
    try {
      console.log('Setting up job queue table for Replit native background jobs...');
      
      // Create job_queue table for background job processing
      await client.query(`
        CREATE TABLE IF NOT EXISTS job_queue (
          id SERIAL PRIMARY KEY,
          
          -- Job identification
          job_id VARCHAR(100) UNIQUE NOT NULL,
          job_type VARCHAR(50) NOT NULL,
          
          -- Job payload and configuration
          payload JSONB NOT NULL,
          priority INTEGER DEFAULT 0,
          
          -- Status tracking
          status VARCHAR(50) DEFAULT 'pending',
          
          -- Retry logic
          attempts INTEGER DEFAULT 0,
          max_attempts INTEGER DEFAULT 3,
          
          -- Results and errors
          result_data JSONB,
          error_message TEXT,
          
          -- Performance tracking
          duration_ms INTEGER,
          
          -- Worker assignment and locking
          worker_id VARCHAR(100),
          locked_at TIMESTAMP,
          lock_expires_at TIMESTAMP,
          
          -- Scheduling
          scheduled_for TIMESTAMP,
          
          -- Timestamps
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          completed_at TIMESTAMP,
          
          -- Constraints
          CONSTRAINT valid_status CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'retrying'))
        )
      `);

      // Create optimized indexes for job queue operations
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_status_priority 
        ON job_queue(status, priority DESC, created_at ASC)
        WHERE status = 'pending';
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_job_id 
        ON job_queue(job_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_job_type 
        ON job_queue(job_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_worker_id 
        ON job_queue(worker_id) WHERE worker_id IS NOT NULL;
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_scheduled 
        ON job_queue(scheduled_for) WHERE scheduled_for IS NOT NULL;
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_job_queue_created_at 
        ON job_queue(created_at DESC);
      `);

      console.log('✅ Job queue table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Job queue table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupInsightEvidenceFilesTable() {
    const client = await this.getClient();
    
    try {
      // Create insight_evidence_files table for storing evidence file metadata
      await client.query(`
        CREATE TABLE IF NOT EXISTS insight_evidence_files (
          id SERIAL PRIMARY KEY,
          insight_id INTEGER NOT NULL,
          evidence_type VARCHAR(100) NOT NULL,
          file_path TEXT NOT NULL,
          record_count INTEGER NOT NULL DEFAULT 0,
          total_spend DECIMAL(15,2),
          generated_at TIMESTAMP DEFAULT NOW(),
          
          CONSTRAINT unique_insight_evidence UNIQUE(insight_id, evidence_type)
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_evidence_files_insight_id 
        ON insight_evidence_files(insight_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_evidence_files_evidence_type 
        ON insight_evidence_files(evidence_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_evidence_files_generated_at 
        ON insight_evidence_files(generated_at DESC);
      `);

      console.log('✅ Insight evidence files table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Insight evidence files table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupInsightFeedbackTable() {
    const client = await this.getClient();
    
    try {
      // Create insight_feedback table for storing executive feedback on insights
      await client.query(`
        CREATE TABLE IF NOT EXISTS insight_feedback (
          id SERIAL PRIMARY KEY,
          insight_id INTEGER NOT NULL REFERENCES ai_insights(id) ON DELETE CASCADE,
          insight_title VARCHAR(500),
          feedback_from_person VARCHAR(200) NOT NULL,
          feedback_text TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          created_by VARCHAR(200) NOT NULL
        )
      `);

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_feedback_insight_id 
        ON insight_feedback(insight_id);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_feedback_created_at 
        ON insight_feedback(created_at DESC);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_feedback_created_by 
        ON insight_feedback(created_by);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insight_feedback_person 
        ON insight_feedback(feedback_from_person);
      `);

      console.log('✅ Insight feedback table setup completed successfully');
      return true;
    } catch (error) {
      console.error('Insight feedback table setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupMaterializedViews() {
    const client = await this.getClient();
    
    try {
      // Create mv_monthly_spend_by_entity - Monthly HFM entity aggregations
      await client.query(`
        CREATE MATERIALIZED VIEW IF NOT EXISTS mv_monthly_spend_by_entity AS
        SELECT 
          fiscal_year,
          fiscal_month,
          hfm_entity,
          hfm_cost_group,
          SUM(amount_monthly) as total_spend,
          COUNT(DISTINCT p2p_transaction_id) as transaction_count,
          AVG(data_completeness_score) as avg_data_quality
        FROM view_spend_by_hierarchy
        WHERE hfm_entity IS NOT NULL
        GROUP BY fiscal_year, fiscal_month, hfm_entity, hfm_cost_group
        ORDER BY fiscal_year DESC, fiscal_month DESC, total_spend DESC
      `);

      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_monthly_entity 
        ON mv_monthly_spend_by_entity(fiscal_year, fiscal_month, hfm_entity, hfm_cost_group)
      `);

      console.log('✅ Created materialized view: mv_monthly_spend_by_entity');

      // Create mv_commodity_supplier_rollup - Commodity-supplier cross-dimensional analysis
      await client.query(`
        CREATE MATERIALIZED VIEW IF NOT EXISTS mv_commodity_supplier_rollup AS
        SELECT 
          fiscal_year,
          commodity,
          supplier,
          SUM(amount_yearly) as total_spend,
          COUNT(*) as transaction_count
        FROM fact_full_hierarchy
        WHERE commodity IS NOT NULL AND supplier IS NOT NULL
        GROUP BY fiscal_year, commodity, supplier
      `);

      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_commodity_supplier 
        ON mv_commodity_supplier_rollup(fiscal_year, commodity, supplier)
      `);

      console.log('✅ Created materialized view: mv_commodity_supplier_rollup');

      // Create mv_quarterly_cost_center - Quarterly cost center performance
      await client.query(`
        CREATE MATERIALIZED VIEW IF NOT EXISTS mv_quarterly_cost_center AS
        SELECT
          fiscal_year,
          fiscal_quarter,
          cost_center,
          hfm_entity,
          SUM(amount_quarterly) as total_spend,
          COUNT(*) as transaction_count
        FROM view_spend_by_hierarchy
        WHERE cost_center IS NOT NULL
        GROUP BY fiscal_year, fiscal_quarter, cost_center, hfm_entity
      `);

      await client.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_quarterly_cc 
        ON mv_quarterly_cost_center(fiscal_year, fiscal_quarter, cost_center)
      `);

      console.log('✅ Created materialized view: mv_quarterly_cost_center');

      // Create mv_data_quality_summary - Precomputed data quality metrics
      await client.query(`
        CREATE MATERIALIZED VIEW IF NOT EXISTS mv_data_quality_summary AS
        SELECT
          'fact_full_hierarchy' as fact_table,
          COUNT(*) as transaction_count,
          SUM(amount_yearly) as total_value,
          100 as completeness_score
        FROM fact_full_hierarchy
        UNION ALL
        SELECT 'fact_financial_only', COUNT(*), SUM(amount_yearly), 66
        FROM fact_financial_only
        UNION ALL
        SELECT 'fact_operational_only', COUNT(*), SUM(amount_yearly), 66
        FROM fact_operational_only
        UNION ALL
        SELECT 'fact_orphan', COUNT(*), SUM(amount_yearly), 33
        FROM fact_orphan
      `);

      console.log('✅ Created materialized view: mv_data_quality_summary');

      console.log('✅ All materialized views setup completed successfully');
      return true;
    } catch (error) {
      console.error('Materialized views setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async refreshMaterializedViews(): Promise<void> {
    const client = await this.getClient();
    
    try {
      console.log('🔄 Refreshing materialized views...');

      // Refresh all materialized views concurrently
      // CONCURRENTLY allows queries to continue reading the old data while refreshing
      await Promise.all([
        client.query('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_monthly_spend_by_entity'),
        client.query('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_commodity_supplier_rollup'),
        client.query('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_quarterly_cost_center'),
        client.query('REFRESH MATERIALIZED VIEW mv_data_quality_summary')
      ]);

      console.log('✅ All materialized views refreshed successfully');
    } catch (error) {
      console.error('Materialized views refresh failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async addInsightDimensionalColumns() {
    const client = await this.getClient();
    
    try {
      console.log('🔄 Adding dimensional hierarchy and data lineage columns to ai_insights...');

      // Phase 1.1: Add dimensional hierarchy columns
      await client.query(`
        ALTER TABLE ai_insights 
        ADD COLUMN IF NOT EXISTS cost_center VARCHAR(200),
        ADD COLUMN IF NOT EXISTS cost_centers JSONB,
        ADD COLUMN IF NOT EXISTS fim_account VARCHAR(100),
        ADD COLUMN IF NOT EXISTS fim_accounts JSONB,
        ADD COLUMN IF NOT EXISTS account VARCHAR(200),
        ADD COLUMN IF NOT EXISTS accounts JSONB,
        ADD COLUMN IF NOT EXISTS primary_commodity VARCHAR(200),
        ADD COLUMN IF NOT EXISTS commodities JSONB,
        ADD COLUMN IF NOT EXISTS primary_supplier VARCHAR(300),
        ADD COLUMN IF NOT EXISTS suppliers JSONB
      `);

      console.log('✅ Added dimensional hierarchy columns');

      // Phase 1.2: Add data lineage & quality tracking columns
      await client.query(`
        ALTER TABLE ai_insights 
        ADD COLUMN IF NOT EXISTS fact_table_sources JSONB,
        ADD COLUMN IF NOT EXISTS data_completeness_percentage DECIMAL(5,2),
        ADD COLUMN IF NOT EXISTS dimensional_breakdown JSONB,
        ADD COLUMN IF NOT EXISTS hierarchy_path TEXT,
        ADD COLUMN IF NOT EXISTS evidence_fact_table VARCHAR(50),
        ADD COLUMN IF NOT EXISTS evidence_query_router_decision JSONB,
        ADD COLUMN IF NOT EXISTS evidence_union_view_used BOOLEAN DEFAULT false
      `);

      console.log('✅ Added data lineage and quality tracking columns');

      // Create indexes for performance
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_cost_center 
        ON ai_insights(cost_center);
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_fim_account 
        ON ai_insights(fim_account);
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_primary_commodity 
        ON ai_insights(primary_commodity);
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_primary_supplier 
        ON ai_insights(primary_supplier);
      `);

      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_insights_data_completeness 
        ON ai_insights(data_completeness_percentage DESC);
      `);

      console.log('✅ Created performance indexes on new columns');
      console.log('✅ All dimensional columns added successfully to ai_insights table');
      
      return true;
    } catch (error) {
      console.error('Failed to add dimensional columns:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async setupSemanticEmbeddingTables() {
    const client = await this.getClient();
    
    try {
      console.log('🔄 Setting up semantic embedding tables...');
      
      // Enable vector extension
      await client.query('CREATE EXTENSION IF NOT EXISTS vector');
      
      // 1. Create dimension_embeddings table
      await client.query(`
        CREATE TABLE IF NOT EXISTS dimension_embeddings (
          id SERIAL PRIMARY KEY,
          dimension_type VARCHAR(50) NOT NULL CHECK (dimension_type IN (
            'hfm_entity', 'cost_group', 'cost_center', 'commodity', 'supplier'
          )),
          dimension_value VARCHAR(500) NOT NULL,
          display_text TEXT NOT NULL,
          context_description TEXT,
          embedding vector(768),
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          CONSTRAINT unique_dimension_value UNIQUE (dimension_type, dimension_value)
        )
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dimension_embeddings_type 
        ON dimension_embeddings(dimension_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dimension_embeddings_value 
        ON dimension_embeddings(dimension_value);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_dimension_embeddings_vector 
        ON dimension_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      console.log('✅ Created dimension_embeddings table');
      
      // 2. Create accounting_terminology_embeddings table
      await client.query(`
        CREATE TABLE IF NOT EXISTS accounting_terminology_embeddings (
          id SERIAL PRIMARY KEY,
          term VARCHAR(500) NOT NULL,
          term_type VARCHAR(50) NOT NULL CHECK (term_type IN (
            'gl_account', 'cost_center', 'commodity', 'procurement_term', 'general'
          )),
          definition TEXT NOT NULL,
          synonyms TEXT[],
          examples TEXT[],
          context TEXT,
          embedding vector(768),
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          CONSTRAINT unique_accounting_term UNIQUE (term, term_type)
        )
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_accounting_terminology_type 
        ON accounting_terminology_embeddings(term_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_accounting_terminology_term 
        ON accounting_terminology_embeddings(term);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_accounting_terminology_vector 
        ON accounting_terminology_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_accounting_terminology_synonyms 
        ON accounting_terminology_embeddings USING gin(synonyms);
      `);
      
      console.log('✅ Created accounting_terminology_embeddings table');
      
      // 3. Create fact_table_embeddings table
      await client.query(`
        CREATE TABLE IF NOT EXISTS fact_table_embeddings (
          id SERIAL PRIMARY KEY,
          object_type VARCHAR(50) NOT NULL CHECK (object_type IN (
            'fact_table', 'materialized_view', 'view', 'dimension_table'
          )),
          object_name VARCHAR(200) NOT NULL,
          display_name VARCHAR(300) NOT NULL,
          description TEXT NOT NULL,
          use_cases TEXT[],
          query_patterns TEXT[],
          natural_language_terms TEXT[],
          dimensions_available TEXT[],
          data_grain VARCHAR(100),
          embedding vector(768),
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          CONSTRAINT unique_fact_table_object UNIQUE (object_type, object_name)
        )
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_table_embeddings_type 
        ON fact_table_embeddings(object_type);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_table_embeddings_name 
        ON fact_table_embeddings(object_name);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_table_embeddings_vector 
        ON fact_table_embeddings USING ivfflat (embedding vector_cosine_ops)
        WITH (lists = 100);
      `);
      
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_fact_table_embeddings_nl_terms 
        ON fact_table_embeddings USING gin(natural_language_terms);
      `);
      
      console.log('✅ Created fact_table_embeddings table');
      
      console.log('✅ All semantic embedding tables setup completed successfully');
      return true;
    } catch (error) {
      console.error('Semantic embedding tables setup failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  static async close() {
    await pool.end();
  }
}

export default Database;