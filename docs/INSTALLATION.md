# FinSight Platform - Local Installation Guide

**Last Updated**: December 12, 2025

Complete guide to installing and running FinSight locally on your development machine.

---

## Prerequisites

### Required Software

| Software | Minimum Version | Purpose |
|----------|----------------|---------|
| Node.js | 18.x or 20.x | Runtime environment |
| npm | 9.x+ | Package manager |
| PostgreSQL | 14.x+ | Database with pgvector |
| Git | 2.x+ | Version control |

### Required API Keys

| Service | Purpose | Required |
|---------|---------|----------|
| Google Cloud | Gemini 2.5 Flash API (primary LLM) | Yes |
| Better Auth | Authentication secret | Yes |
| OpenRouter | Claude Sonnet 4.5 / GPT-5 Mini | Optional |
| OpenAI | GPT-4o Mini (fallback) | Optional |

---

## Quick Start (5 Minutes)

```bash
# 1. Clone the repository
git clone https://github.com/your-org/finsight.git
cd finsight

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env.local
# Edit .env.local with your API keys

# 4. Set up database (see Database Setup below)
# Run PostgreSQL setup scripts manually - see Step 5

# 5. Start development server
npm run dev
```

Open http://localhost:5000 in your browser.

---

## Step-by-Step Installation

### Step 1: Clone Repository

```bash
git clone https://github.com/your-org/finsight.git
cd finsight
```

### Step 2: Install Dependencies

```bash
npm install
```

**What this installs:**
- Next.js 15 framework
- React 18 + TypeScript
- Vercel AI SDK 5.0
- PostgreSQL client (pg)
- pgvector extension support
- Tailwind CSS + shadcn/ui components
- Better Auth authentication
- TanStack Query for data fetching

### Step 3: PostgreSQL Database Setup

#### Option A: Local PostgreSQL

1. Install PostgreSQL 14+:
```bash
# macOS
brew install postgresql@14
brew services start postgresql@14

# Ubuntu/Debian
sudo apt install postgresql-14 postgresql-contrib-14

# Windows
# Download from https://www.postgresql.org/download/windows/
```

2. Install pgvector extension:
```bash
# macOS
brew install pgvector

# Ubuntu/Debian
sudo apt install postgresql-14-pgvector

# From source
git clone https://github.com/pgvector/pgvector.git
cd pgvector
make && sudo make install
```

3. Create database:
```bash
createdb finsight
psql finsight -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

#### Option B: Docker (Recommended for Quick Setup)

```bash
docker run --name finsight-db \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=finsight \
  -p 5432:5432 \
  -d ankane/pgvector
```

### Step 4: Environment Configuration

Create `.env.local` with the following variables:

```env
# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/finsight

# Authentication (generate with: openssl rand -base64 32)
BETTER_AUTH_SECRET=your-secret-key-here

# AI Services (Required)
GOOGLE_API_KEY=your-google-api-key

# AI Services (Optional - for enhanced models)
OPENROUTER_API_KEY=your-openrouter-key
OPENAI_API_KEY=your-openai-key

# Application
NEXT_PUBLIC_APP_URL=http://localhost:5000
```

### Step 5: Initialize Database Schema

The project uses direct SQL for schema management (no ORM migrations).

```bash
# Create core tables - execute in PostgreSQL
psql $DATABASE_URL -f migrations/add_performance_indexes.sql

# For full schema, tables are created by the application on first run
# or via SQL scripts in the scripts/ directory
```

**Note**: Most tables are auto-created when the application starts or when data import scripts run.

### Step 6: Import Sample Data (Optional)

If you have CSV data files:

```bash
# Import Coupa spending data
npm run import-coupa

# Build entity relationship graph
npm run build-graph

# Regenerate embeddings for semantic search
npm run db:regenerate-embeddings
```

### Step 7: Start Development Server

```bash
npm run dev
```

The application will be available at http://localhost:5000

---

## Data Import Guide

### Required Data Files

Place CSV files in the `data/` directory:

| File | Description | Required Columns |
|------|-------------|-----------------|
| `coupa_spending.csv` | Financial transactions | fiscal_day, amount, hfm_entity, cost_center, account |
| `baan_spending.csv` | Procurement transactions | invoice_created_date, supplier, commodity, reporting_total |

### Import Commands

```bash
# Full Coupa import (creates coupaspending table)
npm run import-coupa

# Build entity graph (populates baan_coupa_matched)
npm run build-graph

# Generate semantic embeddings
npm run db:regenerate-embeddings
```

---

## Verification Checklist

After installation, verify these components:

| Component | How to Verify |
|-----------|---------------|
| Database | `psql finsight -c "SELECT 1"` returns successfully |
| pgvector | `psql finsight -c "SELECT '[1,2,3]'::vector"` works |
| App Startup | No errors in terminal after `npm run dev` |
| Homepage | http://localhost:5000 loads |
| Chat | `/chat` page responds to queries |
| Data Catalog | `/data-catalog` shows tables |

---

## Common Issues

### Issue: pgvector Extension Not Found

```
ERROR: could not open extension control file "vector"
```

**Solution:** Install pgvector extension (see Step 3).

### Issue: Database Connection Failed

```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solution:** Ensure PostgreSQL is running:
```bash
# macOS
brew services start postgresql@14

# Linux
sudo systemctl start postgresql
```

### Issue: Missing Environment Variables

```
Error: GOOGLE_API_KEY is not defined
```

**Solution:** Ensure `.env.local` exists and contains all required variables.

### Issue: Port 5000 Already in Use

```
Error: listen EADDRINUSE: address already in use :::5000
```

**Solution:** Kill the existing process or use a different port:
```bash
# Kill existing process
lsof -ti:5000 | xargs kill -9

# Or use different port
npm run dev -- --port 3000
```

---

## Production Build

```bash
# Build for production
npm run build

# Start production server
npm run start
```

---

## Development Tools

### Available Scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run test` | Run Jest tests |
| `npm run lint` | ESLint check |
| `npm run db:regenerate-embeddings` | Regenerate semantic embeddings |

### IDE Setup

**VSCode Extensions:**
- ESLint
- Prettier
- Tailwind CSS IntelliSense
- TypeScript Importer

**Recommended Settings:**
```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "typescript.preferences.importModuleSpecifier": "non-relative"
}
```

---

## Next Steps

After successful installation:

1. **Explore the Chat**: Go to `/chat` and try sample queries
2. **Browse Data Catalog**: Visit `/data-catalog` to see table schemas
3. **View Insights**: Check `/insights` for cost savings opportunities
4. **Run Evaluations**: Use `npm run eval:demo` to test query quality
