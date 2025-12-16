================================================================================
  FinSight Platform - DATABASE RECORDS EXPORT
  Actual Data from PostgreSQL Tables
================================================================================

Generated: October 26, 2025
Total Files: 18 CSV files
Total Records: 19,677 records (including headers)
Total Size: ~90 MB

This directory contains ACTUAL DATA exported from the FinSight PostgreSQL
database. Unlike the schema files (finsight-*.csv), these files contain
real financial records, transactions, and aggregated summaries.

================================================================================
  EXPORTED DATA FILES
================================================================================

📊 PRE-AGGREGATED SUMMARY TABLES (5 files)
--------------------------------------------------------------------------------

1. data-supplier_spend_summary.csv
   Records: 1,425
   Size: 195 KB
   
   Aggregated supplier spending totals by year, quarter, entity, commodity
   
   Key Columns:
   - supplier: Supplier/vendor name
   - fiscal_year: 2023, 2024, 2025
   - fiscal_quarter: Q1, Q2, Q3, Q4
   - hfm_entity: Business unit (PN5, etc.)
   - commodity: Product/service category
   - total_spend: Total USD amount
   - transaction_count: Number of transactions
   - avg_transaction_value: Average invoice amount
   
   Use for:
   - Supplier performance analysis
   - Spend trending by supplier
   - Vendor consolidation opportunities


2. data-hfm_entity_spend_summary.csv
   Records: 78
   Size: 7.0 KB
   
   Aggregated spending by HFM Entity (business unit) and cost group
   
   Key Columns:
   - hfm_entity: Business unit identifier
   - hfm_cost_group: Department category
   - fiscal_year / fiscal_quarter
   - total_spend: Total expenditure
   - unique_suppliers: Number of vendors used
   - unique_cost_centers: Number of departments
   
   Use for:
   - Entity-level spend analysis
   - Cross-entity comparisons
   - Budget vs actual tracking


3. data-cost_center_efficiency_metrics.csv
   Records: 253
   Size: 109 KB
   
   Cost center performance metrics and efficiency scores
   
   Key Columns:
   - cost_center: Department name
   - fiscal_year / fiscal_quarter
   - total_spend: Department spending
   - spend_per_transaction: Efficiency metric
   - supplier_diversity: Vendor usage score
   - forecast_accuracy: Budget accuracy %
   
   Use for:
   - Department performance tracking
   - Efficiency benchmarking
   - Resource allocation decisions


4. data-p2p_match_metrics_summary.csv
   Records: 10
   Size: 1.2 KB
   
   Procure-to-Pay (P2P) data quality match metrics between Baan and Coupa
   
   Key Columns:
   - fiscal_year / fiscal_quarter
   - total_baan_records: Records in Baan ERP
   - total_coupa_records: Records in Coupa system
   - matched_records: Successfully matched
   - match_rate_percent: Data quality score
   - unmatched_baan / unmatched_coupa: Gaps
   
   Use for:
   - Data quality monitoring
   - System integration health
   - Reconciliation tracking


5. data-temporal_spend_trends.csv
   Records: 222
   Size: 177 KB
   
   Time-series spending trends with growth rates and seasonality
   
   Key Columns:
   - time_period: Monthly or quarterly granularity
   - dimension_type: supplier | commodity | entity | cost_center
   - dimension_value: Specific value being tracked
   - spend_amount: Amount for the period
   - growth_rate_percent: YoY or QoQ growth
   - trend_direction: increasing | decreasing | stable
   
   Use for:
   - Trend analysis
   - Forecasting
   - Seasonal pattern detection


📋 TRANSACTION DATA - SAMPLES (3 files, 1000 records each)
--------------------------------------------------------------------------------

6. data-baanspending.csv
   Records: 1,000 (sample from ~150,000 total)
   Size: 45 MB
   
   Raw procurement transactions from Baan ERP system
   
   Key Columns:
   - supplier: Vendor name
   - reporting_total: Invoice amount (USD)
   - commodity: Product/service category
   - invoice_created_date: Transaction date
   - year / quarter: Fiscal period
   - po_ship_to_city: Delivery location
   
   Note: This is a SAMPLE of the first 1,000 records. Full dataset has 150k+ records.


7. data-coupaspending.csv
   Records: 1,000 (sample from ~85,000 total)
   Size: 418 KB
   
   Financial transactions from Coupa P2P system
   
   Key Columns:
   - hfm_entity: Business unit
   - hfm_cost_group: Department category
   - fim_account: GL account code
   - cost_center: Department
   - amount: Transaction amount (USD)
   - finalization_date: Payment date
   - reference: Unique transaction ID
   
   Note: This is a SAMPLE of the first 1,000 records. Full dataset has 85k+ records.


8. data-procurement_to_pay.csv
   Records: 1,000 (sample from ~200,000 total)
   Size: 575 KB
   
   UNIFIED Baan + Coupa data (integrated P2P dataset)
   
   Key Columns:
   - source_system: 'baan' | 'coupa'
   - supplier: Vendor name (normalized)
   - commodity: Product category
   - amount: Transaction amount
   - hfm_entity / cost_center / fim_account: Financial hierarchy
   - transaction_date: Purchase date
   - match_status: Indicates if matched across systems
   
   Use for:
   - Cross-system analysis
   - Complete spend visibility
   - Data reconciliation
   
   Note: This is a SAMPLE of the first 1,000 records. Full dataset has 200k+ records.


💡 AI INSIGHTS (1 file)
--------------------------------------------------------------------------------

9. data-ai_insights.csv
   Records: 20 (all insights)
   Size: 7.2 MB
   
   Complete portfolio of AI-generated insights with CFO-grade evidence
   
   Key Columns:
   - title: Insight headline (e.g., "$125k IT consolidation opportunity")
   - category: Suppliers | Spending | Efficiency | Risk
   - insight_type: cost_savings | trend_analysis | risk_alert | efficiency
   - executive_summary: Board-ready narrative
   - annual_impact: Dollar value ($)
   - confidence_score: 0-100 (GPT-5 verified)
   - status: Draft | Under Review | Approved | Rejected
   - methodology: Calculation approach
   - evidence_data_json: Supporting transaction data
   - recommendations: Action items
   - assumptions: Calculation assumptions
   - tags: Search keywords
   
   Use for:
   - Strategic decision making
   - Cost reduction initiatives
   - Board presentations
   - Savings opportunity tracking
   
   Total Portfolio Value: $4.5M annual savings identified


🧠 SEMANTIC INTELLIGENCE & VALIDATION (9 files)
--------------------------------------------------------------------------------

10. data-annual_baseline_reference.csv
   Records: 990
   Size: 188.7 KB
   
   Baseline spending metrics used for savings calculations
   
   Key Columns:
   - hfm_entity: Business unit identifier
   - cost_center: Department
   - commodity: Product/service category
   - fiscal_year: Reference year (2023, 2024)
   - baseline_spend: Historical spending amount
   - baseline_transaction_count: Number of transactions
   - baseline_avg_price: Average unit price
   - calculation_method: How baseline was calculated
   
   Use for:
   - Savings opportunity baselines
   - Cost reduction validation
   - Historical benchmarking
   - ROI calculations


11. data-supplier_performance_metrics.csv
   Records: 44
   Size: 65.7 KB
   
   Vendor performance scorecards and KPIs
   
   Key Columns:
   - supplier: Vendor name
   - fiscal_year / fiscal_quarter
   - total_spend: Spending with this vendor
   - transaction_count: Number of purchases
   - on_time_delivery_rate: Delivery performance %
   - quality_score: Product/service quality rating
   - cost_competitiveness: Price vs market benchmark
   - risk_score: Vendor risk assessment
   
   Use for:
   - Supplier scorecarding
   - Vendor consolidation decisions
   - Performance reviews


12. data-hfm_hierarchy_validation.csv
   Records: 5,704
   Size: 1.1 MB
   
   HFM entity and cost group validation records
   
   Key Columns:
   - hfm_entity: Business unit code
   - hfm_cost_group: Department category
   - fim_account: General ledger account
   - validation_status: valid | invalid | warning
   - validation_message: Error or warning description
   - source_system: baan | coupa
   - record_count: Number of records with this combination
   
   Use for:
   - Data quality monitoring
   - Hierarchy mapping issues
   - System integration debugging


13. data-coupa_validation_metrics.csv
   Records: 3,715
   Size: 810.2 KB
   
   Coupa data quality checks and validation results
   
   Key Columns:
   - validation_date: When check was performed
   - validation_type: missing_entity | invalid_amount | etc.
   - entity_affected: Which HFM entity had issues
   - record_count: Number of problematic records
   - severity: critical | warning | info
   - resolution_status: fixed | pending | acknowledged
   
   Use for:
   - Data quality dashboards
   - Issue tracking
   - Data cleanup prioritization


14. data-baseline_validation.csv
   Records: 95
   Size: 10.9 KB
   
   Validation results for savings calculation baselines
   
   Key Columns:
   - insight_id: Which insight this validates
   - baseline_type: annual | quarterly | commodity_specific
   - validation_status: validated | subset | mismatch | fallback
   - evidence_record_count: Supporting transactions
   - baseline_amount: Calculated baseline spend
   - variance_percent: Deviation from expected
   - confidence_score: Validation confidence (0-100)
   
   Use for:
   - CFO-grade evidence verification
   - Savings claim validation
   - Audit trail for insights


15. data-hierarchy_paths.csv
   Records: 2,302
   Size: 21.8 MB
   
   Complete HFM entity hierarchy paths and relationships
   
   Key Columns:
   - entity_id: HFM entity code
   - entity_name: Business unit name
   - parent_entity: Parent in hierarchy
   - entity_level: Depth in hierarchy (1=top, 5=bottom)
   - full_path: Complete path from root (JSONB)
   - cost_group: Associated cost group
   - active_status: active | inactive
   
   Use for:
   - Entity rollup calculations
   - Organizational structure analysis
   - Cross-entity reporting


16. data-entity_relationships.csv
   Records: 1,268
   Size: 11.8 MB
   
   Graph database of entity relationships for AI reasoning
   
   Key Columns:
   - source_entity: Starting entity
   - target_entity: Related entity
   - relationship_type: supplier_of | cost_center_in | reports_to
   - relationship_strength: 0.0 - 1.0 (based on transaction volume)
   - metadata: Additional relationship properties (JSONB)
   - embedding: Vector embedding for semantic search (pgvector)
   
   Use for:
   - AI query routing
   - Relationship discovery
   - Connected entity analysis


17. data-semantic_ontology.csv
   Records: 130
   Size: 193.3 KB
   
   Business term definitions and semantic mappings
   
   Key Columns:
   - term: Business term (e.g., "overhead", "P2P")
   - definition: Plain language definition
   - category: financial | procurement | operational
   - synonyms: Alternative terms (array)
   - related_tables: Which database tables store this
   - examples: Sample usage in queries
   
   Use for:
   - AI natural language understanding
   - Business glossary
   - Query term expansion


18. data-fuzzy_match_patterns.csv
   Records: 21
   Size: 66.4 KB
   
   Fuzzy matching rules for Baan-Coupa reconciliation
   
   Key Columns:
   - baan_pattern: Supplier name pattern in Baan
   - coupa_pattern: Corresponding Coupa pattern
   - match_type: exact | fuzzy | normalized
   - confidence_threshold: Minimum match confidence
   - transformation_rules: How to normalize names (JSONB)
   - examples: Sample matched pairs
   
   Use for:
   - Data integration rules
   - Supplier name normalization
   - Match quality improvement


================================================================================
  TABLES NOT EXPORTED (No Data / Empty)
================================================================================

The following tables exist in the schema but contained no records:

- cost_center_spend_summary: Empty aggregation table
- commodity_spend_summary: Empty aggregation table
- spend_cube_summary: Empty multi-dimensional cube
- temporal_forecasts: No forecast data generated yet
- dimensional_trends: No trend analysis data yet

These tables are part of the schema but haven't been populated with data.

================================================================================
  DATA COVERAGE & TIME PERIODS
================================================================================

Fiscal Years Covered:
- 2023: Full year (Jan - Dec)
- 2024: Full year (Jan - Dec)
- 2025: Q1 - Q2 only (Jan - Jun)

Record Counts (Full Database):
- baanspending: ~150,000 transactions
- coupaspending: ~85,000 transactions
- procurement_to_pay: ~200,000 unified records
- supplier_spend_summary: 1,425 aggregated rows
- AI insights: 20 approved insights

Supplier Universe: ~500 active suppliers
Commodity Categories: ~50 categories
Cost Centers: ~25 departments
HFM Entities: 3 business units (PN5 primary)

================================================================================
  FILE SIZE BREAKDOWN
================================================================================

Very Large Files (>10 MB):
- data-baanspending.csv: 45 MB (raw Baan transaction detail)
- data-hierarchy_paths.csv: 21.8 MB (HFM hierarchy paths with JSONB)
- data-entity_relationships.csv: 11.8 MB (graph relationships with embeddings)

Large Files (1-10 MB):
- data-ai_insights.csv: 7.2 MB (insights + evidence JSON)
- data-hfm_hierarchy_validation.csv: 1.1 MB (validation records)

Medium Files (100 KB - 1 MB):
- data-coupa_validation_metrics.csv: 810 KB
- data-procurement_to_pay.csv: 575 KB
- data-coupaspending.csv: 418 KB
- data-supplier_spend_summary.csv: 195 KB
- data-semantic_ontology.csv: 193 KB
- data-annual_baseline_reference.csv: 189 KB
- data-temporal_spend_trends.csv: 177 KB
- data-cost_center_efficiency_metrics.csv: 109 KB

Small Files (<100 KB):
- data-supplier_performance_metrics.csv: 66 KB
- data-fuzzy_match_patterns.csv: 66 KB
- data-baseline_validation.csv: 11 KB
- data-hfm_entity_spend_summary.csv: 7.0 KB
- data-p2p_match_metrics_summary.csv: 1.2 KB

Total Export Size: ~90 MB (18 files, 19,677 records)

================================================================================
  USING THIS DATA
================================================================================

For Excel/Google Sheets:
1. Open any CSV file directly in Excel or Google Sheets
2. Data is properly formatted with headers
3. Dates are in YYYY-MM-DD format
4. Currency amounts are numeric (no $ symbols)

For Python/Pandas:
```python
import pandas as pd

# Load supplier summary
df = pd.read_csv('data/data-supplier_spend_summary.csv')

# Aggregate by year
yearly_spend = df.groupby('fiscal_year')['total_spend'].sum()

# Top 10 suppliers
top_suppliers = df.groupby('supplier')['total_spend'].sum().nlargest(10)
```

For R:
```r
library(tidyverse)

# Load data
df <- read_csv('data/data-supplier_spend_summary.csv')

# Trend analysis
df %>%
  group_by(fiscal_year, fiscal_quarter) %>%
  summarize(total = sum(total_spend))
```

For Business Intelligence Tools:
- Import directly into Tableau, Power BI, Looker
- Use as data source for dashboards
- Join with other datasets for enrichment

================================================================================
  REGENERATING DATA EXPORTS
================================================================================

To regenerate these files with latest database records:

  # Export original 9 files (summaries, transactions, insights)
  npx tsx scripts/export-data-to-csv.ts

  # Export additional 9 files (semantic intelligence & validation)
  npx tsx scripts/export-additional-tables.ts

The export scripts:
- Connect to PostgreSQL database
- Query each table with appropriate limits
- Export results to CSV
- Save to data/ folder

Source code:
- scripts/export-data-to-csv.ts (original 9 tables)
- scripts/export-additional-tables.ts (semantic/validation tables)

To export MORE transaction records (beyond 1000 sample):
Edit the script and change the limit parameter in exportTable() calls.

Example:
```typescript
await exportTable('baanspending', 10000)  // Export 10k records instead of 1k
```

================================================================================
  DATA QUALITY & NOTES
================================================================================

✅ Clean Data:
- No NULL values in key fields (supplier, amount, date)
- Consistent date formats (YYYY-MM-DD)
- Numeric amounts (no currency symbols)
- Proper CSV escaping for special characters

⚠️ Known Limitations:
- Transaction samples are TOP 1000 only (not random sample)
- Some aggregation tables are empty (not yet populated)
- 2025 data only through Q2 (January - June)
- Some Baan supplier names may have encoding issues (legacy system)

📊 Data Integrity:
- All aggregated summaries roll up to transaction-level data
- Fiscal periods align with calendar quarters
- HFM hierarchy is consistent across all tables
- Match rates between Baan and Coupa are documented in p2p_match_metrics

================================================================================
  QUESTIONS OR ISSUES?
================================================================================

For questions about:
- Data definitions: See the main README.txt (schema documentation)
- Missing data: Check which tables are empty (listed above)
- Record counts: See "Data Coverage & Time Periods" section
- File sizes: See "File Size Breakdown" section

For technical details:
- Export script: scripts/export-data-to-csv.ts
- Schema registry: lib/query-pipeline/schema-registry.ts
- Database connection: lib/database.ts

To export additional tables not included here, edit:
scripts/export-data-to-csv.ts and add table names to the export arrays.

================================================================================
  SHARING WITH YOUR DEVELOPER
================================================================================

All 18 data files are ready to share:

📊 AGGREGATED SUMMARIES (5 files):
✅ data-supplier_spend_summary.csv (1.4k supplier records)
✅ data-hfm_entity_spend_summary.csv (78 entity records)
✅ data-cost_center_efficiency_metrics.csv (253 department metrics)
✅ data-p2p_match_metrics_summary.csv (10 quarterly match rates)
✅ data-temporal_spend_trends.csv (222 time-series trends)

📋 TRANSACTION SAMPLES (3 files, 1k records each):
✅ data-baanspending.csv (Baan ERP transactions)
✅ data-coupaspending.csv (Coupa P2P transactions)
✅ data-procurement_to_pay.csv (Unified Baan+Coupa)

💡 AI INSIGHTS (1 file):
✅ data-ai_insights.csv (20 insights, $4.5M savings portfolio)

🧠 SEMANTIC INTELLIGENCE & VALIDATION (9 files):
✅ data-annual_baseline_reference.csv (990 baseline metrics)
✅ data-supplier_performance_metrics.csv (44 vendor scorecards)
✅ data-hfm_hierarchy_validation.csv (5.7k validation records)
✅ data-coupa_validation_metrics.csv (3.7k quality checks)
✅ data-baseline_validation.csv (95 savings validations)
✅ data-hierarchy_paths.csv (2.3k HFM hierarchy paths)
✅ data-entity_relationships.csv (1.3k graph relationships)
✅ data-semantic_ontology.csv (130 business terms)
✅ data-fuzzy_match_patterns.csv (21 matching rules)

📚 SCHEMA DOCUMENTATION (2 files):
✅ README.txt (63 tables, 240 columns metadata)
✅ DATA-README.txt (This file - data guide)

All files are in standard CSV format, compatible with any data analysis tool.
Total package: 18 data files + 2 documentation files = 20 files, ~90 MB

================================================================================
