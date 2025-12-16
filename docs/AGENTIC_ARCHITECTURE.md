# FinSight Agentic Architecture

**Last Updated**: December 12, 2025

Comprehensive documentation of FinSight's AI-powered query processing pipeline and service architecture.

---

## Overview

FinSight uses a **3-stage agentic pipeline** to process natural language queries and generate CFO-grade financial insights. The system employs TypeScript services with AI-powered components for context understanding, intent classification, and response synthesis.

### Core Philosophy

- **Service Specialization**: Each service has a specific responsibility
- **Type Safety**: Discriminated unions enforce valid execution paths
- **Observable Reasoning**: AI decisions logged as "thinking traces"
- **Self-Correction**: SQL validation and retry mechanisms
- **Multi-Layer Caching**: Embeddings, queries, and responses cached

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    USER QUERY                                │
│         "Show me top suppliers by spend in FY2024"          │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│           STAGE 1: CONTEXT INGESTION                         │
│  • Entity Resolution (3-tier: exact → fuzzy → semantic)     │
│  • Dimension Extraction (supplier, commodity, entity)       │
│  • Year/Period Detection                                     │
│  • Aggregate Query Detection                                 │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│           STAGE 2: INTENT GROUNDING                          │
│  • Table Classification (baanspending vs coupaspending)     │
│  • Strategy Selection (4 strategies available)               │
│  • Execution Plan Generation (typed discriminated union)     │
│  • QueryIntent Ruleset (explicit routing rules)              │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│           STAGE 3: EXECUTION                                 │
│  • SQL Generation (type-safe query builders)                │
│  • Database Query Execution                                  │
│  • LLM-Powered Narrative Synthesis                          │
│  • Artifact Generation (SQL, tables, charts)                │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              FORMATTED RESPONSE                              │
│  • Persona-Specific Formatting (Pro/Insight)                │
│  • Streaming SSE to Frontend                                 │
│  • Evidence Tables with Citations                            │
└─────────────────────────────────────────────────────────────┘
```

---

## Stage 1: Context Ingestion

**Purpose**: Extract structured information from natural language query

### Entity Resolution Service

**Location**: `lib/services/entity-resolution-service.ts`

3-tier resolution strategy:
1. **Exact Match**: Direct lookup in `dimension_values` table
2. **Fuzzy Match**: Pattern matching with `fuzzy_match_patterns`
3. **Semantic Match**: Embedding similarity search

```typescript
interface ResolvedEntity {
  type: 'supplier' | 'commodity' | 'hfm_entity' | 'cost_center' | 'fim_account'
  original: string
  resolved: string
  confidence: number
  matchType: 'exact' | 'fuzzy' | 'semantic'
}
```

### Supplier Synonym Dictionary

**Location**: `lib/utils/supplier-fuzzy-matcher.ts`

Maps common supplier names to SQL ILIKE patterns:
- "amazon" → `['AMAZON%', 'AWS%', 'AMAZON.COM%']`
- "thermo" → `['THERMO%', 'THERMO FISHER%']`

### Dimension Resolver

**Location**: `lib/services/dimension-resolver.ts`

Disambiguates tokens with dual meanings:
- "Professional Fees" → FIM Account (not commodity)
- "Professional Services" → Commodity

---

## Stage 2: Intent Grounding

**Purpose**: Classify query intent and select execution strategy

### QueryIntent Ruleset

**Location**: `lib/services/query-intent-ruleset.ts`

Explicit routing rules for known patterns:

| Rule | Pattern | Table | Notes |
|------|---------|-------|-------|
| `entity_top_suppliers` | "LEAsheville top 10 suppliers" | baan_coupa_matched | GROUP BY supplier only |
| `multi_cost_group_compare` | "Manufacturing vs Service Overhead" | coupaspending | IN clause |
| `yoy_total_spend` | "FY2023 vs FY2024 total spend" | coupaspending | Year comparison |
| `fim_account_professional_fees` | "Professional Fees total spend" | coupaspending | fim_account filter |

### Table Classification

| Query Type | Primary Table | Reason |
|------------|---------------|--------|
| Temporal/YoY | coupaspending | Fiscal year columns |
| Entity Totals | coupaspending | HFM hierarchy |
| Supplier Analysis | baanspending | Supplier column |
| Commodity Analysis | baanspending | Commodity column |
| Cross-Dimensional | baan_coupa_matched | Both systems |

### Strategy Selection

4 available strategies:

```typescript
type Strategy = 
  | 'direct_sql'       // Simple aggregation query
  | 'temporal_compare' // YoY or period comparison
  | 'dimensional'      // Multi-dimension breakdown
  | 'insight_lookup'   // Insight-specific queries
```

---

## Stage 3: Execution

**Purpose**: Generate SQL, retrieve data, synthesize response

### SQL Generation

Type-safe query builders with:
- Parameterized queries (SQL injection safe)
- Fiscal year handling (FY vs calendar year)
- Entity/cost group filters from context
- Aggregation with proper GROUP BY

### SQLPlanInspector Guardrail

**Location**: `lib/utils/sql-plan-inspector.ts`

Pre-execution validation:
- `validateParameterAlignment()`: Placeholders match parameter count
- `validateRequiredColumns()`: Table has referenced columns
- `validateAggregation()`: GROUP BY alignment with SELECT

### Response Synthesis

**Location**: `lib/services/response-synthesis-service.ts`

Combines query results into CFO-grade narratives:
- Key metrics highlighted with bold formatting
- Numbered lists for findings and recommendations
- Data source attribution
- Confidence indicators

---

## Core Services

### Query Pipeline

| Service | Location | Purpose |
|---------|----------|---------|
| StreamlinedPipeline | `lib/query-pipeline/streamlined-pipeline.ts` | Main 3-stage orchestrator |
| SchemaSemanticSearch | `lib/query-pipeline/schema-semantic-search.ts` | Schema element matching |
| SchemaRegistry | `lib/query-pipeline/schema-registry.ts` | Table/column definitions |

### AI Services

| Service | Location | Purpose |
|---------|----------|---------|
| ExecutiveReportGenerator | `lib/services/executive-report-generator.ts` | 8-section CFO reports |
| InsightEnhancementService | `lib/services/insight-enhancement.ts` | Insight improvement |
| AIInsightEnhancer | `lib/services/ai-insight-enhancer.ts` | GPT-powered enhancement |
| FollowUpGenerator | `lib/services/follow-up-generator.ts` | Suggested questions |

### Data Services

| Service | Location | Purpose |
|---------|----------|---------|
| AnalyticsAggregator | `lib/services/analytics-aggregator.ts` | Metric aggregation |
| P2PJoinService | `lib/services/p2p-join.ts` | Baan-Coupa matching |
| TemporalAnalysisService | `lib/services/temporal-analysis-service.ts` | Time-series analysis |
| AnalyticalQueryService | `lib/services/analytical-query-service.ts` | Spend breakdowns |

### Validation Services

| Service | Location | Purpose |
|---------|----------|---------|
| InsightQualityService | `lib/services/insight-quality-service.ts` | 5-stage quality gates |
| InsightNarrativeValidator | `lib/services/insight-narrative-validator.ts` | Narrative consistency |
| ConfidenceScoringService | `lib/services/confidence-scoring.ts` | Confidence calculation |

---

## AI Model Routing

**ModelRouter** selects optimal LLM based on task:

| Task | Model | Reason |
|------|-------|--------|
| SQL Generation | Claude Sonnet 4 | High accuracy |
| Validation | Claude Sonnet 4 | Critical decisions |
| Chat Narratives | GPT-5 Mini | Fast, conversational |
| Embeddings | text-embedding-004 | Google model |
| Planning | Gemini 2.5 Flash Lite | Efficient reasoning |

---

## Caching Architecture

### Multi-Layer Cache

1. **Embedding Cache**: Google text-embedding-004 vectors (30 min TTL)
2. **Schema Search Cache**: Table/column matches (30 min TTL)
3. **Query Result Cache**: SQL results (configurable TTL)
4. **Response Cache**: Full responses (Replit KV)

### Cache Manager

**Location**: `lib/services/cache-manager.ts`

Coordinates cache invalidation across:
- Replit KV Store
- FunctionCache (in-memory)
- Query result cache (PostgreSQL)

---

## Context Management

### Session Context

**Location**: `lib/conversation-context-manager.ts`

Features:
- **Tiered Memory**: Recent turns + episodic summaries
- **Entity Caching**: Resolved entities cached per session (30 min TTL)
- **Query Context Stacking**: Previous query SQL, table, filters for follow-ups
- **Session Defaults**: Persistent year/entity/cost group defaults
- **Token Budget**: Per-model budgets with 30% context allocation

### Follow-up Detection

Conservative follow-up patterns trigger filter inheritance:
- Explicit references: "for that supplier", "in the same period"
- Pronoun references: "show me more", "break that down"

---

## Insight System

### Insight Categories

| Category | Description |
|----------|-------------|
| Strategic Initiative | Large-scale optimization projects |
| Governance | Policy and process improvements |
| Compliance | Regulatory and standard adherence |
| Operational | Day-to-day efficiency gains |

### Quality Gates (5-Stage)

1. **Data Completeness**: All required fields present
2. **Calculation Accuracy**: Baseline math verified
3. **Evidence Quality**: SQL returns expected data
4. **Narrative Consistency**: Description matches evidence
5. **CFO Readiness**: Executive-appropriate language

### 7-Layer Validation Architecture

1. Schema Validation
2. Business Rule Validation
3. Temporal Consistency
4. Cross-Reference Validation
5. Calculation Verification
6. Evidence Traceability
7. Confidence Scoring

---

## Evaluation System

### Query Set

- **Base Set**: 50 queries across 12 categories
- **Expanded Set**: 96 total queries for comprehensive testing

### Categories

| Category | Count | Examples |
|----------|-------|----------|
| HFM Entity | 10 | "LEAsheville total spend" |
| HFM Cost Group | 8 | "Manufacturing Overhead by entity" |
| FIM Account | 6 | "Professional Fees suppliers" |
| Supplier | 6 | "Top 10 suppliers" |
| Commodity | 5 | "Professional Services trend" |
| Temporal | 4 | "FY2023 vs FY2024" |
| Insight | 4 | "Top savings opportunities" |

### LLM Judge

**Location**: `lib/eval/gemini-judge.ts`

Evaluates responses on:
- Accuracy (data correctness)
- Completeness (all requested info)
- Formatting (CFO-appropriate)
- Evidence Quality (citations present)

---

## API Endpoints

### Chat API

```
POST /api/chat
Request: { message: string, persona: 'pro' | 'insight', insightContext?: object }
Response: SSE stream with text, data, thinking, artifacts
```

### Evaluation API

```
POST /api/eval/batch
Request: { queryIds?: number[], runAll?: boolean, includeGeminiScoring?: boolean }
Response: { batchId, results, summary }
```

### Insights API

```
GET /api/insights - List all insights
POST /api/insights - Create insight
PATCH /api/insights/[id] - Update insight
POST /api/insights/[id]/governance - Governance actions
```

---

## Performance Optimizations

### Database

- Indexed on all filter columns
- Pre-aggregated summary tables
- Materialized views for complex queries
- Connection pooling

### Caching

- Embedding vectors cached (expensive to compute)
- Query results cached (configurable TTL)
- Schema metadata cached (rarely changes)

### Frontend

- Streaming SSE for real-time updates
- Zustand for efficient state management
- TanStack Query for request deduplication

---

## Error Handling

### SQL Errors

- Validation before execution
- Retry with corrected SQL
- Fallback to simpler query

### AI Errors

- Timeout handling (120s max)
- Model fallback chain
- Graceful degradation

### User-Facing

- Clear error messages
- Suggested corrections
- Retry options
