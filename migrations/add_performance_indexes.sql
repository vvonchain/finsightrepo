-- Performance Optimization Indexes
-- Created: 2025-10-11
-- Purpose: Eliminate query timeouts and improve query performance for cost center and HFM entity queries

-- Index 1: Cost Center + Month queries (Query 9, 15, etc.)
-- Speeds up queries filtering by cost center and grouping by month
CREATE INDEX IF NOT EXISTS idx_cost_center_code_month 
  ON coupaspending(cost_center_code, fiscal_year_month) 
  WHERE cost_center_code IS NOT NULL;

-- Index 2: HFM Entity + Quarter queries (Query 11, etc.)
-- Speeds up quarterly HFM entity comparisons and variance calculations
CREATE INDEX IF NOT EXISTS idx_hfm_entity_quarter 
  ON coupaspending(hfm_entity, fiscal_year_number, fiscal_quarter_number)
  WHERE hfm_entity IS NOT NULL;

-- Index 3: Supplier + Commodity cross-dimensional queries (Query 14, etc.)
-- Speeds up P2P queries filtering by supplier and commodity
CREATE INDEX IF NOT EXISTS idx_supplier_commodity
  ON procurement_to_pay(baan_supplier, baan_commodity, baan_year)
  WHERE baan_supplier IS NOT NULL AND baan_commodity IS NOT NULL;

-- Index 4: GL Account + Year for account-specific queries (Query 6, 7, etc.)
CREATE INDEX IF NOT EXISTS idx_gl_account_year
  ON coupaspending(account_code, fiscal_year_number)
  WHERE account_code IS NOT NULL;

-- Index 5: HFM Cost Group for fast cost group lookups (Query 12, 13, etc.)
CREATE INDEX IF NOT EXISTS idx_hfm_cost_group
  ON coupaspending(hfm_cost_group, fiscal_year_number)
  WHERE hfm_cost_group IS NOT NULL;

-- Verify indexes created successfully
SELECT 
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE indexname IN (
  'idx_cost_center_code_month',
  'idx_hfm_entity_quarter',
  'idx_supplier_commodity',
  'idx_gl_account_year',
  'idx_hfm_cost_group'
)
ORDER BY tablename, indexname;
