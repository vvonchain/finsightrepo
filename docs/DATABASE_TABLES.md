# FinSight Database Tables

**Last Updated**: December 12, 2025

Complete reference of all database tables in the FinSight platform.

---

## Table Categories

| Category | Count | Description |
|----------|-------|-------------|
| Transaction Tables | 3 | Raw spending data from source systems |
| Summary Tables | 9 | Pre-aggregated metrics for fast queries |
| Dimension Tables | 7 | Entity/hierarchy reference data |
| Materialized Views | 5 | Pre-computed analytics |
| AI/Insights Tables | 8 | Insights, validation, and AI artifacts |
| System Tables | 20+ | Auth, cache, embeddings, eval |

---

## Primary Transaction Tables

### baanspending
**Type**: Transaction table  
**Source**: Baan ERP System  
**Purpose**: Procurement transaction data - supplier invoices, purchase orders, commodity spend

| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `supplier` | varchar(300) | Vendor/supplier name |
| `commodity` | varchar(200) | Product/service category |
| `reporting_total` | numeric | Invoice amount (USD) |
| `year` | integer | Calendar year (2023, 2024) |
| `month` | integer | Month of transaction (1-12) |
| `quarter` | varchar(5) | Quarter identifier (Q1, Q2, Q3, Q4) |
| `quarter_year` | varchar(10) | Quarter and year (e.g., "Q1 2023") |
| `invoice_number` | varchar(100) | Invoice reference number |
| `invoice_created_date` | date | Date invoice was created |
| `description` | text | Transaction description |
| `po_ship_to_city` | varchar(100) | Ship-to city |
| `chart_of_accounts` | varchar(50) | Chart of accounts reference |
| `accounting_currency` | varchar(10) | Currency code |

**Use Case**: Supplier analysis, commodity spending, procurement queries

---

### coupaspending
**Type**: Transaction table  
**Source**: Coupa Financial System  
**Purpose**: Financial accounting data - cost centers, HFM entities, GL accounts

| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `fiscal_day` | date | Transaction date |
| `reference` | varchar | Transaction reference number |
| `hfm_entity` | varchar | Legal business entity (LEAsheville, LETiger, etc.) |
| `hfm_cost_group` | varchar | Expense category (Manufacturing Overhead, R&D, G&A) |
| `fim_account` | varchar | FIM account name |
| `account` | varchar | GL account name |
| `account_code` | varchar | GL account code |
| `cost_center` | varchar | Department/division name |
| `amount` | numeric | Transaction amount (USD) |
| `fiscal_year_number` | integer | Fiscal year (2023, 2024) |
| `fiscal_quarter_number` | integer | Fiscal quarter (1-4) |
| `fiscal_year_month` | varchar | Year-month (e.g., "2024-01") |
| `fiscal_year_week` | varchar | Year-week identifier |
| `finalization_date` | date | Finalization date |
| `transaction_type_code` | varchar | Transaction type |

**Use Case**: Entity analysis, cost center queries, temporal analysis, HFM hierarchy queries

---

### baan_coupa_matched
**Type**: Cross-dimensional matched transactions  
**Purpose**: Enables cross-system dimensional analysis (supplier + entity queries)

| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `baan_id` | integer | Foreign key to baanspending |
| `coupa_id` | integer | Foreign key to coupaspending |
| `baan_supplier` | varchar | Supplier from Baan system |
| `baan_commodity` | varchar | Commodity from Baan system |
| `coupa_hfm_entity` | varchar | HFM entity from Coupa system |
| `coupa_hfm_cost_group` | varchar | Cost group from Coupa |
| `coupa_cost_center` | varchar | Cost center from Coupa system |
| `coupa_fim_account` | varchar | FIM account from Coupa |
| `matched_amount` | numeric | Matched transaction amount |
| `fiscal_year` | integer | Fiscal year |
| `match_type` | varchar | Match type (exact, fuzzy) |
| `match_confidence` | numeric | Match confidence score |

**Row Count**: ~12,655 matched transactions  
**Match Rate**: ~86% of Baan records  
**Use Case**: Cross-dimensional queries like "supplier breakdown by entity"

---

## Summary Tables (Pre-Aggregated)

### supplier_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `supplier_name` | varchar | Supplier name |
| `fiscal_year` | integer | Fiscal year |
| `fiscal_quarter` | integer | Fiscal quarter |
| `total_spend` | numeric | Total spend amount |
| `transaction_count` | integer | Number of transactions |
| `avg_transaction_amount` | numeric | Average transaction size |

### commodity_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `commodity` | varchar | Commodity name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |
| `transaction_count` | integer | Number of transactions |

### hfm_entity_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `hfm_entity` | varchar | Entity name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### hfm_cost_group_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `hfm_entity` | varchar | Entity name |
| `hfm_cost_group` | varchar | Cost group |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### fim_account_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `hfm_entity` | varchar | Entity name |
| `fim_account` | varchar | FIM account |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### supplier_spend_by_entity_summary
| Column | Type | Description |
|--------|------|-------------|
| `supplier` | varchar | Supplier name |
| `hfm_entity` | varchar | Entity name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### commodity_spend_by_entity_summary
| Column | Type | Description |
|--------|------|-------------|
| `commodity` | varchar | Commodity name |
| `hfm_entity` | varchar | Entity name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### cost_center_spend_summary
| Column | Type | Description |
|--------|------|-------------|
| `cost_center` | varchar | Cost center name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

### cost_center_spend_by_entity_summary
| Column | Type | Description |
|--------|------|-------------|
| `cost_center` | varchar | Cost center name |
| `hfm_entity` | varchar | Entity name |
| `fiscal_year` | integer | Fiscal year |
| `total_spend` | numeric | Total spend amount |

---

## Dimension Tables

### dim_hfm_entity
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `entity_code` | varchar | Entity code |
| `entity_name` | varchar | Full entity name |
| `region` | varchar | Geographic region |

### dim_hfm_cost_group
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `cost_group_code` | varchar | Cost group code |
| `cost_group_name` | varchar | Full name |
| `category` | varchar | Category type |

### dim_fim_account
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `account_code` | varchar | Account code |
| `account_name` | varchar | Full account name |
| `cost_group_id` | integer | FK to dim_hfm_cost_group |

### dim_supplier
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `supplier_name` | varchar | Supplier name |
| `normalized_name` | varchar | Normalized for matching |

### dim_commodity
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `commodity_name` | varchar | Commodity name |
| `category` | varchar | Category |

### dim_cost_center
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `cost_center_code` | varchar | Cost center code |
| `cost_center_name` | varchar | Full name |

### dimension_values
| Column | Type | Description |
|--------|------|-------------|
| `id` | integer | Primary key |
| `dimension_type` | varchar | Type (entity, supplier, commodity) |
| `value` | varchar | Dimension value |
| `canonical_value` | varchar | Canonical form |

---

## Materialized Views

### mv_temporal_spend_summary
Pre-computed temporal aggregations for fast time-series queries.

### mv_dimension_aggregates
Pre-computed dimensional aggregates for entity/cost group breakdowns.

### mv_supplier_concentration
Supplier concentration metrics by entity.

### mv_commodity_trends
Commodity trend analysis over time.

### mv_variance_analysis
Variance analysis between periods.

---

## AI & Insights Tables

### ai_insights
| Column | Type | Description |
|--------|------|-------------|
| `id` | serial | Primary key |
| `title` | varchar | Insight title |
| `description` | text | Full description |
| `savings_amount` | varchar | Estimated savings |
| `savings_percentage` | varchar | Savings as percentage |
| `status` | varchar | draft, pending_approval, approved, rejected |
| `category` | varchar | Insight category |
| `confidence` | numeric | Confidence score (0-1) |
| `evidence_sql` | text | SQL query for evidence |
| `structured_summary` | jsonb | Pre-generated summary JSON |
| `created_at` | timestamp | Creation timestamp |
| `updated_at` | timestamp | Last update |

### insight_changelog
Tracks changes to insights for governance.

### evidence_approvals
Tracks evidence approval workflow.

### baseline_validation
Stores baseline calculation validation results.

---

## System Tables

### User & Auth
- `user` - User accounts
- `session` - Active sessions
- `verification` - Email verification tokens

### Chat
- `saved_chats` - Persisted chat sessions
- `chat_messages` - Individual messages
- `chat_session_context` - Session context state

### Embeddings
- `schema_embeddings` - Database schema embeddings
- `dimension_embeddings` - Dimension value embeddings
- `fact_table_embeddings` - Fact table embeddings

### Evaluation
- `eval_queries` - Evaluation query definitions
- `eval_results` - Query evaluation results
- `eval_runs` - Batch evaluation runs

### Cache
- `query_cache` - Query result cache
- `query_results_cache` - Structured query results

---

## Data Source Selection Rules

| Query Type | Primary Table | Fallback |
|------------|---------------|----------|
| Total Revenue/Spend | coupaspending | - |
| Temporal Data | coupaspending | - |
| HFM Hierarchy | coupaspending | - |
| Supplier Analysis | baanspending | baan_coupa_matched |
| Commodity Analysis | baanspending | baan_coupa_matched |
| Cross-Dimensional | baan_coupa_matched | - |

---

## Indexes

Key performance indexes:
- `baanspending`: supplier, commodity, year, invoice_created_date
- `coupaspending`: hfm_entity, hfm_cost_group, fiscal_year_number, fiscal_day
- `baan_coupa_matched`: baan_supplier, coupa_hfm_entity, fiscal_year
- All summary tables: indexed on primary dimensions and fiscal_year
