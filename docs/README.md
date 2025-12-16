# FinSight Platform

**AI-Powered Manufacturing Overhead Analytics & Executive Reporting**

**Last Updated**: December 12, 2025

FinSight is a CFO-grade financial analytics platform for bio-lab manufacturing operations. It provides unified procure-to-pay (P2P) insights, overhead rate optimization, cost variance analysis, and ROI-driven recommendations through an intelligent AI chat system.

---

## Key Features

### AI Chat System
- **Pro Mode**: Detailed analytical responses with real-time thinking traces, SQL evidence, and data visualizations
- **Insight Mode**: Context-aware responses focused on specific cost savings insights
- **Auto-save**: Chat sessions persist automatically after the first message exchange
- **Artifacts**: SQL queries, evidence tables, and charts displayed in navigation panel

### Executive Analytics
- 8-section CFO-grade comprehensive reports
- Validation pivots and evidence verification
- Confidence scoring with 7-layer validation architecture
- Interactive charts and data tables

### Data Platform
- **Transaction Search**: Full-text search across 100K+ transactions with table-based filtering
- **Data Catalog**: Browse raw and aggregated table schemas with column metadata
- **Visualize Dashboard**: Interactive charts for spend analysis (trends, breakdowns, top suppliers/commodities)

### Evaluation System
- 96 direct CFO queries across 22 categories
- LLM judge for response quality assessment
- Batch evaluation runner with pass/fail metrics

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, React 18, TailwindCSS, Radix UI, shadcn/ui |
| State | Zustand, TanStack Query |
| Backend | Next.js API Routes, TypeScript |
| AI | Vercel AI SDK 5.0, Claude Sonnet 4, GPT-5 Mini, Gemini 2.5 Flash Lite |
| Database | PostgreSQL with pgvector for semantic search |
| Auth | Better Auth with email/password |
| Storage | Replit Object Storage, Replit KV Cache |

---

## Quick Start

See [INSTALLATION.md](./INSTALLATION.md) for complete setup instructions.

```bash
# Clone and install
git clone <repository-url>
cd finsight
npm install

# Set environment variables
cp .env.example .env.local
# Edit .env.local with your credentials

# Database tables are auto-created on first run
# Or import data with: npm run import-coupa

# Start development server
npm run dev
```

Open [http://localhost:5000](http://localhost:5000) to access the application.

---

## Documentation Index

| Document | Description | Audience |
|----------|-------------|----------|
| [INSTALLATION.md](./INSTALLATION.md) | Complete local setup guide | Developers |
| [DATABASE_TABLES.md](./DATABASE_TABLES.md) | Full database schema reference | Developers, Analysts |
| [FILE_INDEX.md](./FILE_INDEX.md) | Project structure and file organization | Developers |
| [AGENTIC_ARCHITECTURE.md](./AGENTIC_ARCHITECTURE.md) | Services, pipelines, and system design | Developers, Architects |
| [INSIGHTS_SERVICE.md](./INSIGHTS_SERVICE.md) | Insight generation and validation | Developers |
| [INSIGHTS_PAGE.md](./INSIGHTS_PAGE.md) | User guide for insights dashboard | Users, Analysts |

---

## Core Concepts

### Data Sources
| Table | Purpose | Use Case |
|-------|---------|----------|
| `baanspending` | Source system with supplier, commodity columns | Supplier/commodity analysis |
| `coupaspending` | Authoritative for totals, temporal data, HFM hierarchy | Temporal/entity analysis |
| `baan_coupa_matched` | Cross-dimensional matched transactions | Supplier + entity queries |

### Financial Hierarchy
- **HFM Entity**: Top-level organizational unit (e.g., LEAsheville, LETiger)
- **HFM Cost Group**: Cost classification (Manufacturing Overhead, Service Overhead, R&D)
- **FIM Account**: Detailed account categories (Professional Fees, Supplies)

### Query Processing Pipeline
1. **Context Ingestion**: Parse query, extract entities, detect time periods
2. **Intent Grounding**: Classify intent, resolve dimensions, select table
3. **Execution**: Generate SQL, retrieve data, format narrative response

---

## NPM Scripts

```bash
# Development
npm run dev              # Start dev server on port 5000

# Database
npm run db:regenerate-embeddings  # Regenerate semantic embeddings

# Testing
npm run test             # Run Jest tests
npm run test:watch       # Watch mode
npm run test:coverage    # Coverage report

# Evaluation
npm run eval:run         # Run query evaluation
npm run eval:full        # Full evaluation suite
npm run eval:demo        # Demo evaluation

# Data Import
npm run import-coupa     # Import Coupa spending data
npm run build-graph      # Build entity relationship graph
```

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `GOOGLE_API_KEY` | Yes | Google Gemini API key |
| `BETTER_AUTH_SECRET` | Yes | Authentication secret |
| `OPENROUTER_API_KEY` | Optional | OpenRouter for Claude/GPT |
| `OPENAI_API_KEY` | Optional | OpenAI GPT-4o Mini |

---

## License

Proprietary - All rights reserved.
