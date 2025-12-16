# FinSight Platform - File Index

**Last Updated**: December 12, 2025

Complete index of all major files in the FinSight codebase.

---

## Directory Structure

```
finsight/
├── app/                    # Next.js 15 App Router pages
│   ├── api/                # API routes
│   ├── chat/               # Chat interface
│   ├── insights/           # Insights dashboard
│   ├── data-catalog/       # Data catalog browser
│   ├── transactions/       # Transaction search
│   ├── visualize/          # Data visualization
│   └── ...                 # Other pages
├── components/             # React UI components
│   ├── chat/               # Chat components
│   ├── insights/           # Insight components
│   ├── ui/                 # shadcn/ui primitives
│   └── ...                 # Other components
├── lib/                    # Core business logic
│   ├── query-pipeline/     # Query processing pipeline
│   ├── services/           # Business services
│   ├── eval/               # Evaluation system
│   ├── types/              # TypeScript types
│   └── utils/              # Utility functions
├── hooks/                  # Custom React hooks
├── scripts/                # Utility scripts
├── docs/                   # Documentation
└── data/                   # Data files (CSV imports)
```

---

## Root Configuration

| File | Description |
|------|-------------|
| `package.json` | Dependencies, scripts, project metadata |
| `tsconfig.json` | TypeScript compiler configuration |
| `tailwind.config.ts` | Tailwind CSS configuration |
| `next.config.mjs` | Next.js 15 configuration |
| `postcss.config.mjs` | PostCSS configuration |
| `components.json` | shadcn/ui component configuration |
| `middleware.ts` | Next.js middleware (auth) |
| `replit.md` | Project overview and preferences |

---

## App Routes (`app/`)

### Core Pages

| Path | File | Description |
|------|------|-------------|
| `/` | `page.tsx` | Landing page / home |
| `/chat` | `chat/page.tsx` | Main AI chat interface |
| `/insights` | `insights/page.tsx` | Insights dashboard |
| `/insights/[id]` | `insights/[id]/page.tsx` | Individual insight detail |
| `/data-catalog` | `data-catalog/page.tsx` | Data catalog browser |
| `/transactions` | `transactions/page.tsx` | Transaction search |
| `/visualize` | `visualize/page.tsx` | Data visualization charts |
| `/dashboard` | `dashboard/page.tsx` | Executive dashboard |
| `/chats` | `chats/page.tsx` | Chat history browser |
| `/settings` | `settings/page.tsx` | User settings |

### Authentication

| Path | File | Description |
|------|------|-------------|
| `/sign-in` | `sign-in/[[...sign-in]]/page.tsx` | Sign-in page |
| `/sign-up` | `sign-up/[[...sign-up]]/page.tsx` | Sign-up page |
| `/auth` | `auth/page.tsx` | Auth callback handler |

### Admin

| Path | File | Description |
|------|------|-------------|
| `/admin` | `admin/page.tsx` | Admin dashboard |
| `/eval` | `eval/page.tsx` | Evaluation dashboard |

---

## API Routes (`app/api/`)

### Chat API

| Route | Method | Description |
|-------|--------|-------------|
| `/api/chat` | POST | Main chat endpoint (streaming SSE) |
| `/api/chat/analyst` | POST | Legacy analyst endpoint |
| `/api/chat/history` | GET | Get chat history |
| `/api/chat/[id]` | GET/DELETE | Get or delete specific chat |

### Insights API

| Route | Method | Description |
|-------|--------|-------------|
| `/api/insights` | GET/POST | List or create insights |
| `/api/insights/[id]` | GET/PATCH/DELETE | Insight CRUD |
| `/api/insights/[id]/governance` | POST | Governance actions |
| `/api/insights/[id]/generate-deep-dive` | POST | Generate deep dive report |
| `/api/insights/[id]/validation-pivots` | GET | Get validation pivots |

### Data API

| Route | Method | Description |
|-------|--------|-------------|
| `/api/data-catalog` | GET | Get table metadata |
| `/api/transactions/search` | GET | Search transactions |
| `/api/evidence` | GET | Get evidence data |

### Evaluation API

| Route | Method | Description |
|-------|--------|-------------|
| `/api/eval/batch` | POST | Run batch evaluation |
| `/api/eval/run-query` | POST | Run single eval query |
| `/api/eval/results` | GET | Get eval results |

---

## Core Services (`lib/services/`)

### Query Processing

| File | Class/Function | Description |
|------|----------------|-------------|
| `streamlined-pipeline.ts` | StreamlinedPipeline | Main 3-stage query pipeline |
| `entity-resolution-service.ts` | EntityResolutionService | Fuzzy entity matching |
| `dimension-resolver.ts` | DimensionResolver | Dimension disambiguation |
| `filter-builder.ts` | FilterBuilder | SQL WHERE clause builder |
| `query-enrichment.ts` | QueryEnrichmentService | Query context enrichment |

### AI & Generation

| File | Class/Function | Description |
|------|----------------|-------------|
| `executive-report-generator.ts` | ExecutiveReportGenerator | CFO-grade report generation |
| `insight-enhancement.ts` | InsightEnhancementService | Insight improvement |
| `ai-insight-enhancer.ts` | AIInsightEnhancer | AI-powered enhancement |
| `response-synthesis-service.ts` | ResponseSynthesisService | Narrative generation |
| `follow-up-generator.ts` | FollowUpGenerator | Suggested questions |

### Data Aggregation

| File | Class/Function | Description |
|------|----------------|-------------|
| `analytics-aggregator.ts` | AnalyticsAggregator | Generate aggregated metrics |
| `p2p-join.ts` | P2PJoinService | Baan-Coupa transaction matching |
| `temporal-analysis-service.ts` | TemporalAnalysisService | Time-series analysis |
| `analytical-query-service.ts` | AnalyticalQueryService | Spend breakdowns |

### Artifacts & Export

| File | Class/Function | Description |
|------|----------------|-------------|
| `artifact-generator.ts` | ArtifactGenerator | SQL, chart, table artifacts |
| `artifact-factory.ts` | ArtifactFactory | Standardized artifact creation |
| `artifact-bundler.ts` | ArtifactBundler | ZIP export bundler |
| `object-storage-service.ts` | ObjectStorageService | File storage |

### Validation & Quality

| File | Class/Function | Description |
|------|----------------|-------------|
| `insight-quality-service.ts` | InsightQualityService | CFO-grade quality gates |
| `insight-narrative-validator.ts` | InsightNarrativeValidator | Narrative consistency |
| `confidence-scoring.ts` | ConfidenceScoringService | Confidence calculation |

### Caching

| File | Class/Function | Description |
|------|----------------|-------------|
| `cache-manager.ts` | CacheManager | Multi-layer cache coordinator |
| `replit-kv-cache.ts` | ReplitKVCache | Replit KV store adapter |

---

## Query Pipeline (`lib/query-pipeline/`)

| File | Description |
|------|-------------|
| `streamlined-pipeline.ts` | Main 3-stage pipeline orchestrator |
| `enhanced-pipeline.ts` | Enhanced 5-stage pipeline |
| `schema-registry.ts` | Table schema definitions |
| `schema-semantic-search.ts` | Semantic search over schema |

---

## Components (`components/`)

### Chat Components

| File | Description |
|------|-------------|
| `chat/RedesignedChat.tsx` | Main chat interface |
| `chat/MessageList.tsx` | Message rendering |
| `chat/ChatInput.tsx` | Input with send button |
| `chat/ThinkingTrace.tsx` | AI thinking visualization |
| `chat/ArtifactPanel.tsx` | SQL/chart artifact panel |

### Insight Components

| File | Description |
|------|-------------|
| `insights/InsightCard.tsx` | Insight card display |
| `insights/DeepDiveModal.tsx` | Full-screen report modal |
| `insights/EvidenceTable.tsx` | Evidence data table |
| `insights/ValidationPivots.tsx` | Validation pivot display |

### UI Primitives

| File | Description |
|------|-------------|
| `ui/button.tsx` | Button component |
| `ui/card.tsx` | Card component |
| `ui/dialog.tsx` | Modal dialog |
| `ui/table.tsx` | Data table |
| `ui/tabs.tsx` | Tab navigation |
| `ui/toast.tsx` | Toast notifications |

---

## Evaluation System (`lib/eval/`)

| File | Description |
|------|-------------|
| `types.ts` | Evaluation types |
| `query-set.ts` | 50 base evaluation queries |
| `expanded-query-set.ts` | Extended query set (96 total) |
| `gemini-judge.ts` | LLM judge using Gemini |

---

## Scripts (`scripts/`)

| Script | Purpose |
|--------|---------|
| `import-coupa-full.ts` | Import Coupa CSV data |
| `build-entity-graph.ts` | Build entity relationships |
| `run-sample-queries.ts` | Run sample queries, save to markdown |
| `run-v2-evaluation.ts` | Run v2 evaluation suite |
| `llm-judge.ts` | LLM judge for eval scoring |

---

## Hooks (`hooks/`)

| Hook | Purpose |
|------|---------|
| `use-toast.ts` | Toast notification hook |
| `use-mobile.tsx` | Mobile detection |
| `use-chat-state.ts` | Chat state management |

---

## Types (`lib/types/`)

| File | Description |
|------|-------------|
| `insights.ts` | Insight types and interfaces |
| `chat.ts` | Chat message types |
| `artifacts.ts` | Artifact types |
| `eval.ts` | Evaluation types |

---

## Configuration (`lib/config/`)

| File | Description |
|------|-------------|
| `sample-queries.ts` | Sample queries for chat page |
| `model-config.ts` | AI model configuration |

---

## Documentation (`docs/`)

| File | Description |
|------|-------------|
| `README.md` | Main documentation index |
| `INSTALLATION.md` | Local installation guide |
| `DATABASE_TABLES.md` | Database schema reference |
| `FILE_INDEX.md` | This file |
| `AGENTIC_ARCHITECTURE.md` | System architecture |
| `INSIGHTS_SERVICE.md` | Insights system docs |
| `INSIGHTS_PAGE.md` | User guide for insights |
| `SAMPLE_QUERY_RESPONSES.md` | Sample query test results |
