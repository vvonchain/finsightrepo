# FinSight Platform - AI-Powered Manufacturing Overhead Analytics & Executive Reporting

## Overview
FinSight is an AI-powered platform designed for manufacturing overhead analytics and executive reporting. Its core purpose is to unify procure-to-pay (P2P) insights, optimize overhead rates, analyze cost variances, and provide ROI-driven recommendations for manufacturing operations. The platform features a 2-persona AI chat system, comprehensive executive reports, semantic search, and a professional Data Explorer. It aims to provide CFO-grade verification for savings claims using extensive transaction data, temporal analysis, business rule validation, and AI-generated narratives with confidence scoring.

## User Preferences
- Preferred communication style: Simple, everyday language.
- Professional Services Queries: Always use commodity "Professional Services" from `baanspending` table. Do NOT use "Professional Fees" for commodity queries (Professional Fees is a FIM Account name, not a commodity).
- TanStack Query: Consider migrating API calls to TanStack Query for better caching, automatic refetching, and reduced boilerplate (already installed: `@tanstack/react-query`).
- Unified Pro Mode: Single unified Pro mode (Quick mode deprecated). All queries use full currency formatting with commas, no abbreviations.
- Example Queries: Focus on cost savings opportunities, supplier analysis, and temporal comparisons.
- Response Context: Responses include contextual information (HFM entity, cost group, cost center, year/quarter breakdowns).
- Followup Queries: Only suggest queries that can be answered from the existing schema (baanspending, coupaspending, baan_coupa_matched, ai_insights tables).
- Formatting Standards: Key findings and recommendations use numbered lists (1., 2., 3.) not bullet points.

## System Architecture

### UI/UX Decisions
FinSight uses Next.js 15, a custom design system with Tailwind CSS, Radix UI, and shadcn/ui. The chat interface features a 2-column layout, Artifact Navigation Panel, "Thinking Traces" (Pro mode), and an Insights Mode Indicator. State management uses Zustand, and animations are handled by Framer Motion. It supports secure multi-modal file uploads and AI-generated educational modals. Persona-specific response formatting and inline evidence tables enhance user experience.

### Technical Implementations
The frontend uses React hooks and Fetch API, while the backend utilizes Next.js API Routes. AI integration is powered by Vercel AI SDK 5.0 with OpenRouter for diverse LLMs. A PostgreSQL database with pgvector enables semantic search and an intelligent data dictionary.

**Core Services Architecture (TypeScript + Vercel AI SDK):**
- `ModelRouter`: Intelligent LLM selection (e.g., Claude Sonnet 4.5 for SQL, GPT-5 Mini for chat).
- `StreamlinedPipeline`: Unified 3-stage query orchestrator (Context Ingestion → Intent Grounding → Execution).
- `RetrievalService`, `ResponseFormatter`, `InsightGenerator`, `EvidenceGenerator`.
- `GPT5ClaimVerifier`: 7-layer validation using Claude Sonnet 4.5.
- `InsightQualityService`: CFO-grade 5-stage quality gate.

**Query Processing Pipeline:**
1. QueryIntentRuleset: Business rule routing for known patterns.
2. Intent Detection: Classifies query types.
3. Entity Resolution: 3-tier lookup using `dimension_values`, `mv_hierarchy_paths`, `mv_dimension_aggregates`.
4. SQL Generation: Type-safe query builders with fiscal year handling.
5. Response Synthesis: Narrative generation with evidence.

**Data Source Priority (CRITICAL):**
Always query raw tables first (`baanspending`, `coupaspending`, `baan_coupa_matched`, `coupa_directspend`). Use aggregated/dimensional/summary tables only as a fallback.
- `coupaspending`: Authoritative for total spend, temporal data, HFM hierarchy.
- `baanspending`: For supplier and commodity analysis.
- `baan_coupa_matched`: For cross-dimensional queries (e.g., supplier + entity).
- `coupa_directspend`: For purchase order/order line queries. Contains 897 order records with PO numbers, items, suppliers, requesters, quantities, prices, and line totals. Query this table for order-related questions (e.g., "show recent orders", "orders from supplier X", "what did we order").

The system uses a 3-stage agentic pipeline, a type-safe discriminated union for execution plans, 5 strategy handlers for data retrieval (`PATTERN_SQL`, `SPEND_AGGREGATION`, `TEMPORAL_VARIANCE`, `INSIGHT_CATALOG`, `ORDER_LIST`), a metadata table classifier, and a graph table router. Triple-layer Number Validation, a comprehensive semantic layer supporting PN5 financial hierarchy and fuzzy matching, and a multi-layer intelligent caching system are also implemented.

### Feature Specifications
Key features include an Insights Approval Workflow, a 2-Persona AI Chat Assistant with real-time thinking traces and AI Artifacts. A GPT-5 Powered Verification System v3.0 employs a 7-Layer Validation Architecture, complemented by a CFO-Grade Insight Quality System. A GPT-5 Powered Insight Enhancement system generates executive summaries and recommendations. The Insights Factory & Business Rules system provides a staging area for insight development, and a Governance Workflow System offers change tracking and review. A Baseline Traceability Framework v1.0 ensures transparency. Deep Dive Comprehensive Reports & Validation Pivots provide 8-section CFO-grade reports via a full-screen modal system.

**Visualize Data Dashboard:**
A dedicated `/visualize` section provides interactive charts for spend analysis, including time trends, breakdowns by cost group/entity, top suppliers, and top commodities, with year and entity filters. It uses `coupaspending` for temporal/entity data and `baanspending` for supplier/commodity data.

**Auto-Sync Structured Summaries:**
Structured summaries in `ai_insights.structured_summary` are automatically regenerated upon insight modification to maintain business context synchronization.

### System Design Choices
The platform adheres to a 3-tier financial hierarchy (HFM Entity, HFM Cost Group, FIM Account). All insight baselines use consistent calculation approaches (2-year average for multi-year, current fiscal year for single-year). A single unified fact table (`fact_p2p_unified`) stores all P2P transactions with `data_source` and quality indicators, utilizing pre-computed aggregates.

A table-aware query filter system applies filters based on the selected table. Semantic embeddings leverage Google's `text-embedding-004` model with pgvector for natural language search. An automated evaluation framework uses an LLM Judge Service for AI response quality. Authentication is handled by Better Auth with PostgreSQL for secure email/password and role-based access control.

**Cross-Dimensional Query Capabilities:**
The `baan_coupa_matched` table facilitates cross-system dimensional analysis.

**Insight Aggregation Architecture:**
Seven materialized views link `ai_insights` to dimension tables for rapid insight analytics.

**Spend Summary Tables:**
Pre-aggregated summary tables with `hfm_entity` for fast dimensional queries, including `hfm_cost_group_spend_summary`, `fim_account_spend_summary`, `commodity_spend_by_entity_summary`, `supplier_spend_by_entity_summary`, and `cost_center_spend_by_entity_summary`, all with performance indexes.

**Structured Summary System:**
Pre-generated JSON summaries in `ai_insights.structured_summary` (key findings, recommendations, follow-ups, context, tags) for instant display.

**Context Management System:**
Centralized session state management with tiered memory (recent turns + episodic summaries), entity resolution caching (30-min TTL), query context stacking, conservative follow-up detection, session default filters, and token budget tracking.

**Supplier Synonym Dictionary:**
Located in `lib/utils/supplier-fuzzy-matcher.ts`, it maps common supplier names to SQL ILIKE patterns for enhanced entity resolution.

**QueryIntent Rules for Known Patterns:**
Located in `lib/services/query-intent-ruleset.ts`, provides explicit routing rules for specific query patterns (e.g., `entity_top_suppliers`, `multi_cost_group_compare`, `yoy_total_spend`, `fim_account_professional_fees`) that override LLM-based routing.

**Supplier Ranking Aggregation:**
For "top X suppliers" queries, `isSupplierRankingQuery` pattern detection ensures `GROUP BY supplier` only to prevent duplicate supplier entries.

**DimensionResolver Service:**
Located in `lib/services/dimension-resolver.ts`, disambiguates dimension tokens (e.g., "Professional Fees" vs "Professional Services") before SQL generation to prevent incorrect table/column selection.

**SQLPlanInspector Guardrail:**
Located in `lib/utils/sql-plan-inspector.ts`, validates execution plans before SQL generation (parameter alignment, required columns, aggregation).

**Global Supplier Query Fix:**
Supplier queries without explicit entity context (e.g., "Amazon total spend") now skip location filters to return worldwide totals.

**YoY Handler Enhancement:**
Year-over-year comparison handler now applies entity/cost_group filters, calculates delta and percentage change, and returns trend indicators.

**InsightAgent Service:**
Located in `lib/services/insight-agent.ts`, a dedicated agent handles insight-specific queries (explain, verify, recommend, list, deep_dive, compare, summary) by detecting explicit "insight" mentions. It integrates with `InsightQualityService` and `InsightQualityGate` for CFO-grade validation and uses fast-path routing in `app/api/chat/route.ts`.

**ORDER_LIST Strategy (coupa_directspend Chat Integration):**
The `ORDER_LIST` strategy in `lib/services/retrieval-service.ts` handles order-related queries from the `coupa_directspend` table (897 purchase order records). The pipeline automatically routes queries matching patterns like "show orders", "purchase orders", "orders from [supplier]" to this strategy via QueryIntentRuleset. Key components:
- `OrderListHandler`: Queries po_number, order_date, supplier, item, qty, price, line_total, order_status columns
- `formatOrderList`: ResponseFormatter method that displays orders in a formatted table with summary statistics
- Column mappings in `lib/utils/table-column-mapping.ts` for coupa_directspend (qty, line_total, order_date)
- Sample queries: "Show recent orders", "What orders are from Staples?", "List orders requested by Chris Bailey"

**Raw Transactions Evidence:**
When querying specific suppliers or commodities, the system now fetches individual transaction records alongside aggregated totals. This provides CFO-grade evidence with:
- Up to 25 individual transaction records for verification
- Invoice numbers, PO numbers, dates, and amounts
- Collapsible "Individual Transaction Records" section in evidence tables
- Located in `lib/services/retrieval-service.ts` (`fetchRawTransactionsForEvidence` method)

**Closed-Loop Text-to-SQL Framework:**
A learning-based SQL generation system improving via user feedback. Components include:
- **Knowledge Graph Tables**: `query_patterns`, `metric_definitions`, `join_paths`, `query_rules`.
- **ContextToolkit**: Runtime context retrieval using hybrid semantic + keyword search.
- **EvalBootstrapper**: Seeds Knowledge Graph from existing evaluation queries.
- **SQLSynthesisOrchestrator**: Pattern-grounded SQL generation with template adaptation or LLM fallback, including critical column mappings.
- **SafeQueryExecutor**: Executes SQL with validation, row limits, and timeouts.
- **ExperimentTracker**: Logs query runs, supports user feedback, and runs LLM Judge evaluation.
- **API Endpoints**: `/api/knowledge-graph/bootstrap`, `/api/knowledge-graph/synthesize`, `/api/knowledge-graph/feedback`.
- **Critical Column Mappings**: Defines spend and year columns for `baanspending`, `coupaspending`, and `baan_coupa_matched`.

## External Dependencies

### AI & ML Services
- Google Gemini 2.5 Flash Lite
- OpenAI GPT-4o Mini
- xAI Grok 4 Fast
- Vercel AI SDK 5.0
- OpenRouter

### Storage & Infrastructure
- PostgreSQL with pgvector
- Replit KV Store
- Replit Object Storage
- Replit Reserved VM

### UI & Component Libraries
- Radix UI Primitives
- Tailwind CSS
- Lucide React
- Recharts
- JSZip
- AI SDK React
- Framer Motion

### Authentication & Access Control
- Better Auth