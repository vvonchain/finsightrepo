================================================================================
  FinSight Platform - Database Schema Documentation (CSV Export)
================================================================================

Generated: October 26, 2025
Total Tables: 63
Total Columns: 240
Total Relationships: 5 (semantic/graph relationships)

📌 LOOKING FOR ACTUAL DATA RECORDS?
   See DATA-README.txt for 9 CSV files with 5,408+ real transactions,
   aggregated summaries, and AI insights (~53 MB total).

================================================================================

This directory contains CSV exports of the complete FinSight database schema,
extracted from the live schema registry used by the AI query engine.

================================================================================
  FILE DESCRIPTIONS
================================================================================

1. finsight-tables-catalog.csv (15 KB)
   ----------------------------------------
   Complete catalog of all 63 database tables with metadata
   
   Columns:
   - Table Name: PostgreSQL table name
   - Description: Purpose and content of the table
   - Type: transaction | aggregated | semantic | metadata | chat | system
   - Primary Key: Primary key column name
   - Evidence Relevance: high | medium | low | none (for insight evidence)
   - Aggregation Strategy: precomputed | dynamic | hybrid
   - Query Complexity: simple | moderate | complex
   - Column Count: Number of columns in the table
   - Natural Language Terms: AI-friendly search terms (semicolon-separated)
   
   Use this to:
   - Understand the full database structure
   - Find tables by category or purpose
   - Identify which tables are pre-aggregated vs. transactional


2. finsight-columns-catalog.csv (26 KB)
   ----------------------------------------
   Complete catalog of all 240 columns across all tables
   
   Columns:
   - Table Name: Parent table
   - Column Name: PostgreSQL column name
   - Data Type: varchar | decimal | integer | timestamp | jsonb | vector
   - Description: Column purpose and content
   - Aggregatable: Yes/No - Can be used with SUM, AVG, COUNT
   - Filterable: Yes/No - Can be used in WHERE clauses
   - Example Values: Sample data (semicolon-separated)
   - Natural Language Terms: AI-friendly search terms
   
   Use this to:
   - Find columns by data type or purpose
   - Understand which columns support aggregation
   - See example values for each field
   - Map business terms to database columns


3. finsight-relationships-catalog.csv (647 bytes)
   ----------------------------------------
   Entity relationships and semantic connections
   
   Columns:
   - Source Table: Starting table
   - Target Table: Related table
   - Join Column: Foreign key or join field
   - Relationship Type: one-to-many | many-to-one | many-to-many | Graph | Hierarchy | Semantic
   - Description: Relationship explanation
   
   Includes:
   - Standard foreign key relationships
   - entity_relationships: Graph connections (supplier-commodity, account-costcenter)
   - hierarchy_paths: Materialized hierarchies (Entity → Cost Group → Account → Cost Center)
   - semantic_ontology: Business term mappings with synonyms


4. finsight-table-categories.csv (2.0 KB)
   ----------------------------------------
   Tables organized by business function categories
   
   Categories:
   - Core Transaction Data (2 tables)
   - Integrated & Performance (3 tables)
   - Pre-Aggregated Summaries (8 tables)
   - Data Quality & Validation (5 tables)
   - Temporal Analytics (2 tables)
   - Semantic & Intelligence (6 tables)
   - Knowledge & Patterns (3 tables)
   - AI Insights & Evidence (8 tables)
   - Chat & Conversation (10 tables)
   - Background Jobs & Workflow (3 tables)
   - Semantic Catalog (3 tables)
   - System & Artifacts (10 tables)
   
   Use this to:
   - Understand table organization
   - Find tables by business function
   - Navigate the schema by category

================================================================================
  KEY TABLE CATEGORIES EXPLAINED
================================================================================

📊 Core Transaction Data (2 tables)
   - baanspending: Baan ERP procurement data (legacy system)
   - coupaspending: Coupa P2P procurement data (modern system)
   
   These are the raw source tables with 200k+ transactions covering 2023-2025.


📈 Pre-Aggregated Summaries (8 tables)
   - commodity_spend_summary
   - cost_center_efficiency_metrics
   - cost_center_spend_summary
   - hfm_entity_spend_summary
   - p2p_match_metrics_summary
   - spend_cube_summary
   - supplier_spend_summary
   - temporal_spend_trends
   
   Pre-calculated totals for fast query performance. Used instead of slow
   GROUP BY queries on transaction tables.


🧠 Semantic & Intelligence (6 tables)
   - semantic_ontology: Business terms, definitions, synonyms
   - hierarchy_paths: Materialized financial hierarchies with embeddings
   - fuzzy_match_patterns: Cross-system matching rules (Baan ↔ Coupa)
   - entity_relationships: Graph connections (supplier-commodity, account-costcenter)
   - schema_embeddings: Vector embeddings for semantic search (768-dim)
   - data_dictionary: Column metadata and lineage
   
   These power the AI query engine's natural language understanding.


💡 AI Insights & Evidence (8 tables)
   - ai_insights: Generated insights portfolio ($4.5M annual savings)
   - insight_evidence_files: Supporting CSV evidence data
   - verification_reports: GPT-5 verification results
   - insight_audit_log / insight_changelog / insight_history: Change tracking
   - validation_logs: Data quality audit trail
   - evidence_references: Source citations
   
   Stores the 20 curated insights with complete CFO-grade evidence traceability.


💬 Chat & Conversation (10 tables)
   - chat_messages / saved_chats / chat_folders: Persistent chat sessions
   - conversation_context / conversation_history: Chat context and memory
   - user_conversation_profiles: User preferences
   - message_feedback: User ratings on responses
   
   Powers the 3-mode AI chat system (Quick/Pro/Insight).

================================================================================
  DATA TYPES REFERENCE
================================================================================

Numeric Types:
- decimal(15,2): Currency amounts (e.g., $125,430.00)
- integer: Counts, IDs, fiscal years
- double precision: Statistical calculations, confidence scores

Text Types:
- varchar: Standard text fields (supplier names, descriptions)
- text: Long-form content (insight narratives, chat messages)

Temporal Types:
- timestamp: Date/time with timezone
- date: Date only (invoice dates, fiscal periods)

Advanced Types:
- jsonb: Flexible metadata storage (parsed JSON with indexing)
- vector(768): pgvector embeddings for semantic search
- uuid: Universally unique identifiers

================================================================================
  FINANCIAL HIERARCHY (PN5 Structure)
================================================================================

Level 1: HFM Entity (Business Unit/Location)
         Example: "PN5", "Asheville"
         
Level 2: HFM Cost Group (Department Category)
         Example: "Manufacturing Overhead", "Quality Assurance"
         
Level 3: FIM Account (GL Code / Sub-Account)
         Example: "5100 - Factory Supplies", "6200 - Professional Services"
         
Level 4: Cost Center (Department / Organizational Unit)
         Example: "Production", "Maintenance", "Quality Lab"

Full Path Example:
PN5 → Manufacturing Overhead → 5100 Factory Supplies → Production

This hierarchy is materialized in the hierarchy_paths table with vector
embeddings for semantic drill-down queries.

================================================================================
  DATA COVERAGE & TIME PERIODS
================================================================================

Historical Data: 2023 - 2024 (full year)
Current Data: 2025 Q1 - Q2 (January - June)
H2 2025 Data: Projected/Forecasted (temporal_forecasts table)

Transaction Count:
- baanspending: ~150,000 records
- coupaspending: ~85,000 records
- procurement_to_pay: ~200,000 unified records

Supplier Count: ~500 active suppliers
Commodity Categories: ~50 categories
Cost Centers: ~25 departments
HFM Entities: 3 business units (PN5 primary)

================================================================================
  USING THIS DATA WITH YOUR DEVELOPER
================================================================================

For Database Design:
1. Share finsight-tables-catalog.csv for overall structure
2. Use finsight-table-categories.csv to understand business domains
3. Reference finsight-columns-catalog.csv for detailed field specs

For Query Development:
1. Check "Aggregatable" column to know which fields support SUM/AVG
2. Check "Filterable" column for WHERE clause compatibility
3. Use "Example Values" to understand data formats
4. Use "Natural Language Terms" for search functionality

For Integration Projects:
1. Review finsight-relationships-catalog.csv for joins
2. Check semantic_ontology (in Semantic & Intelligence category)
3. Review fuzzy_match_patterns for cross-system matching rules

For Analytics/BI:
1. Use Pre-Aggregated Summary tables for fast dashboards
2. Check temporal_forecasts for forward-looking metrics
3. Use dimensional_trends for time-series analysis
4. Reference variance_attribution for root cause analysis

================================================================================
  REGENERATING THESE FILES
================================================================================

To regenerate these CSV files from the latest schema:

  npx tsx scripts/export-schema-to-csv.ts

The export script reads from:
  lib/query-pipeline/schema-registry.ts

Output location:
  data/finsight-*.csv

================================================================================
  QUESTIONS OR ISSUES?
================================================================================

For questions about:
- Table structure: Check finsight-tables-catalog.csv
- Column details: Check finsight-columns-catalog.csv
- Relationships: Check finsight-relationships-catalog.csv
- Organization: Check finsight-table-categories.csv

For technical details:
- Source code: lib/query-pipeline/schema-registry.ts (4,364 lines)
- Export script: scripts/export-schema-to-csv.ts

================================================================================
  SCHEMA VERSION INFO
================================================================================

Schema Registry Version: 2.0
Last Updated: October 2025
Total Tables Registered: 63
Vector Embedding Dimension: 768 (Google text-embedding-004)
Supported Query Types: 10+ (aggregation, semantic search, graph traversal,
                          temporal analysis, variance attribution, etc.)

================================================================================
