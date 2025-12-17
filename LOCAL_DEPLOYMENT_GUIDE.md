# FinSight Platform - Local Deployment Guide

**Complete Setup for Local Development Environment**

This guide will walk you through setting up FinSight on your local machine from scratch.

---

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Quick Setup (Docker Recommended)](#quick-setup-docker-recommended)
3. [Manual Setup](#manual-setup)
4. [Configuration](#configuration)
5. [Database Initialization](#database-initialization)
6. [Running the Application](#running-the-application)
7. [Data Import](#data-import)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### System Requirements
- **OS**: macOS, Linux, or Windows with WSL2
- **RAM**: 8GB minimum, 16GB recommended
- **Disk Space**: 5GB free space

### Required Software

| Software | Version | Installation |
|----------|---------|--------------|
| Node.js | 18.x or 20.x | https://nodejs.org/ |
| npm | 9.x+ | Included with Node.js |
| Docker | 20.x+ | https://www.docker.com/ |
| Git | 2.x+ | https://git-scm.com/ |

### API Keys Required

You'll need at least **one** of the following API keys:

| Service | Purpose | Get Key |
|---------|---------|---------|
| Google Cloud | Gemini 2.5 Flash (recommended) | https://aistudio.google.com/app/apikey |
| OpenAI | GPT-4o Mini | https://platform.openai.com/api-keys |
| Anthropic | Claude Sonnet | https://console.anthropic.com/ |

---

## Quick Setup (Docker Recommended)

This is the fastest way to get FinSight running locally.

### Step 1: Clone Repository

```bash
git clone https://github.com/your-org/finsightrepo.git
cd finsightrepo
```

### Step 2: Start Database with Docker

```bash
# Pull and run PostgreSQL with pgvector
docker run --name finsight-postgres \
  -e POSTGRES_USER=finsight \
  -e POSTGRES_PASSWORD=finsight123 \
  -e POSTGRES_DB=finsight \
  -p 5432:5432 \
  -d ankane/pgvector:latest

# Verify it's running
docker ps | grep finsight-postgres
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment

```bash
# Copy example environment file
cp .env.example .env.local

# Edit .env.local with your settings
nano .env.local  # or use your preferred editor
```

**Minimum required configuration:**

```env
# Database
DATABASE_URL=postgresql://finsight:finsight123@localhost:5432/finsight

# Authentication (generate with: openssl rand -base64 32)
BETTER_AUTH_SECRET=your-randomly-generated-secret-here
BETTER_AUTH_URL=http://localhost:5000

# AI API Key (at least one required)
GOOGLE_API_KEY=your-google-api-key-here

# Application
NODE_ENV=development
NEXT_PUBLIC_APP_URL=http://localhost:5000
```

### Step 5: Initialize Database

The database schema will be created automatically when you first run the application, but you can also initialize it manually:

```bash
# Start the dev server (this will create tables automatically)
npm run dev
```

Open http://localhost:5000 in your browser.

---

## Manual Setup

If you prefer not to use Docker, follow these steps for a manual PostgreSQL installation.

### Step 1: Install PostgreSQL with pgvector

#### macOS (using Homebrew)

```bash
# Install PostgreSQL
brew install postgresql@14

# Install pgvector
brew install pgvector

# Start PostgreSQL
brew services start postgresql@14
```

#### Ubuntu/Debian

```bash
# Install PostgreSQL
sudo apt update
sudo apt install postgresql-14 postgresql-contrib-14

# Install pgvector
sudo apt install postgresql-14-pgvector

# Start PostgreSQL
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

#### Windows (WSL2)

```bash
# Follow Ubuntu instructions above in WSL2
# Or download PostgreSQL installer from:
# https://www.postgresql.org/download/windows/
```

### Step 2: Create Database

```bash
# Create database user
sudo -u postgres createuser -s finsight

# Create database
sudo -u postgres createdb finsight

# Set password for user
sudo -u postgres psql -c "ALTER USER finsight WITH PASSWORD 'finsight123';"

# Enable pgvector extension
psql -U finsight -d finsight -c "CREATE EXTENSION IF NOT EXISTS vector;"
psql -U finsight -d finsight -c "CREATE EXTENSION IF NOT EXISTS pg_trgm;"
```

### Step 3: Verify Database Connection

```bash
# Test connection
psql -U finsight -d finsight -c "SELECT version();"

# Test pgvector
psql -U finsight -d finsight -c "SELECT '[1,2,3]'::vector;"
```

### Step 4-5: Follow Steps 3-5 from Quick Setup

Continue with installing dependencies and configuring environment variables.

---

## Configuration

### Environment Variables Explained

#### Required Variables

```env
# Database Connection
DATABASE_URL=postgresql://[user]:[password]@[host]:[port]/[database]
# Example: postgresql://finsight:finsight123@localhost:5432/finsight

# Authentication Secret (MUST be random and secure)
BETTER_AUTH_SECRET=[generate-with-openssl-rand-base64-32]
BETTER_AUTH_URL=http://localhost:5000

# AI API Key (choose at least one)
GOOGLE_API_KEY=[your-key]        # Recommended: Fast and cost-effective
OPENAI_API_KEY=[your-key]        # Alternative
ANTHROPIC_API_KEY=[your-key]     # Alternative

# Application URL
NEXT_PUBLIC_APP_URL=http://localhost:5000
```

#### Optional Variables (Advanced Configuration)

```env
# Model Routing (for production optimization)
MODEL_ROUTER_ENABLED=true
MODEL_ROUTER_SQL_ENGINE=claude-sonnet-4
MODEL_ROUTER_NARRATIVE_ENGINE=gpt-5-mini
MODEL_ROUTER_CHAT_ENGINE=gpt-5-mini

# OpenRouter (for Claude/GPT access)
OPENROUTER_API_KEY=[your-key]

# Agent Network (experimental)
NEXT_PUBLIC_USE_AGENT_NETWORK=false

# Node Environment
NODE_ENV=development
```

### Generate Secure Secrets

```bash
# Generate BETTER_AUTH_SECRET
openssl rand -base64 32

# Alternative (if openssl not available)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

---

## Database Initialization

### Automatic Initialization (Recommended)

The application will automatically create all necessary tables on first run:

```bash
npm run dev
```

The following tables will be created automatically:
- `baanspending` - Procurement transaction data
- `coupaspending` - Financial transaction data
- `baan_coupa_matched` - Cross-dimensional matched records
- `coupa_directspend` - Purchase order records
- `ai_insights` - Cost savings insights
- `query_history` - Query execution logs
- `saved_chats` - Persisted chat sessions
- Authentication tables (via Better Auth)

### Manual Schema Creation (Optional)

If you prefer to create tables manually:

```bash
# Connect to database
psql -U finsight -d finsight

# Enable extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

# Tables will still be created by the app on first run
# Or you can run the setup functions from lib/database.ts
```

### Verify Database Setup

```bash
# List all tables
psql -U finsight -d finsight -c "\dt"

# Check pgvector extension
psql -U finsight -d finsight -c "\dx"
```

---

## Running the Application

### Development Mode

```bash
# Start development server (with hot reload)
npm run dev

# The app will be available at:
# http://localhost:5000
```

### Production Build

```bash
# Build for production
npm run build

# Start production server
npm run start
```

### Verify Application is Running

1. **Homepage**: http://localhost:5000
2. **Chat Interface**: http://localhost:5000/chat
3. **Data Catalog**: http://localhost:5000/data-catalog
4. **Insights Dashboard**: http://localhost:5000/insights

---

## Data Import

### Sample Data (Optional)

If you have CSV data files, place them in the `data/` directory and import:

```bash
# Import Coupa spending data
npm run import-coupa

# Build entity relationship graph
npm run build-graph

# Regenerate semantic embeddings
npm run db:regenerate-embeddings
```

### Expected CSV Format

#### Coupa Spending CSV
Required columns:
- `Fiscal Year Number`
- `Fiscal Day`
- `HFM Entity`
- `HFM Cost Group`
- `FIM Account`
- `Account`
- `Cost Center`
- `Amount`

#### Baan Spending CSV
Required columns:
- `Invoice Created Date`
- `Year`
- `Supplier`
- `Commodity`
- `Reporting Total`

---

## Troubleshooting

### Common Issues

#### Issue 1: Database Connection Failed

**Error:**
```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Solutions:**
```bash
# Check if PostgreSQL is running
# macOS
brew services list

# Linux
sudo systemctl status postgresql

# Docker
docker ps | grep finsight-postgres

# Start PostgreSQL
brew services start postgresql@14  # macOS
sudo systemctl start postgresql    # Linux
docker start finsight-postgres    # Docker
```

#### Issue 2: pgvector Extension Not Found

**Error:**
```
ERROR: could not open extension control file "vector"
```

**Solutions:**
```bash
# macOS
brew install pgvector

# Ubuntu/Debian
sudo apt install postgresql-14-pgvector

# Verify installation
psql -U finsight -d finsight -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

#### Issue 3: Port 5000 Already in Use

**Error:**
```
Error: listen EADDRINUSE: address already in use :::5000
```

**Solutions:**
```bash
# Find and kill process using port 5000
lsof -ti:5000 | xargs kill -9

# Or use a different port
npm run dev -- --port 3000
```

#### Issue 4: Missing Environment Variables

**Error:**
```
Error: GOOGLE_API_KEY is not defined
```

**Solution:**
- Ensure `.env.local` exists in the project root
- Verify all required variables are set
- Restart the development server after changes

#### Issue 5: npm install Fails

**Error:**
```
npm ERR! code ERESOLVE
```

**Solutions:**
```bash
# Clear npm cache
npm cache clean --force

# Delete node_modules and reinstall
rm -rf node_modules package-lock.json
npm install

# Use legacy peer deps if needed
npm install --legacy-peer-deps
```

#### Issue 6: Database Tables Not Created

**Solution:**
```bash
# Tables are created automatically on first run
# If not created, check database connection and logs

# Manual verification
psql -U finsight -d finsight -c "\dt"

# Check application logs for errors
npm run dev | grep -i "error"
```

### Getting Help

If you encounter issues not covered here:

1. **Check application logs** in the terminal
2. **Check database logs**:
   ```bash
   # Docker
   docker logs finsight-postgres
   
   # Manual PostgreSQL
   tail -f /usr/local/var/postgres/server.log  # macOS
   tail -f /var/log/postgresql/postgresql-14-main.log  # Linux
   ```
3. **Review the documentation** in the `docs/` folder
4. **Check GitHub issues** for similar problems

---

## Next Steps

After successful deployment:

1. **Create Admin User**:
   - Navigate to http://localhost:5000/auth
   - Register with your email and password
   - Or run: `npm run test-auth` to create a test user

2. **Test the Chat Interface**:
   - Go to http://localhost:5000/chat
   - Try queries like:
     - "What is our total spend for 2024?"
     - "Show me top suppliers"
     - "Analyze Professional Services spending"

3. **Import Your Data**:
   - Place CSV files in `data/` directory
   - Run import scripts (see Data Import section)

4. **Explore Features**:
   - **Data Catalog**: Browse available tables and schemas
   - **Insights**: View AI-generated cost savings opportunities
   - **Visualize**: Interactive spend analysis charts

5. **Run Evaluations** (optional):
   ```bash
   npm run eval:demo
   ```

---

## Performance Tips

### Development Mode

```bash
# Reduce memory usage
NODE_OPTIONS=--max-old-space-size=4096 npm run dev

# Disable source maps for faster builds
NEXT_DISABLE_SOURCE_MAPS=true npm run dev
```

### Production Mode

```bash
# Build with optimizations
npm run build

# Start with multiple workers (if supported)
npm run start
```

---

## Security Checklist

- [ ] Changed `BETTER_AUTH_SECRET` from default
- [ ] Using environment variables (not hardcoded credentials)
- [ ] `.env.local` is in `.gitignore`
- [ ] Database password is secure (not 'postgres')
- [ ] Only required API keys are configured
- [ ] Application is not exposed to public internet (for dev)

---

## System Architecture

```
┌─────────────────────────────────────────────┐
│          Browser (localhost:5000)           │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│       Next.js 15 Application                │
│  ┌──────────────┬──────────────────────┐    │
│  │  Frontend    │  API Routes          │    │
│  │  (React 18)  │  (TypeScript)        │    │
│  └──────────────┴──────────────────────┘    │
└─────────────────┬───────────────────────────┘
                  │
┌─────────────────▼───────────────────────────┐
│     PostgreSQL with pgvector                │
│  ┌──────────────────────────────────────┐   │
│  │  Tables:                             │   │
│  │  - baanspending                      │   │
│  │  - coupaspending                     │   │
│  │  - baan_coupa_matched                │   │
│  │  - ai_insights                       │   │
│  │  - saved_chats                       │   │
│  └──────────────────────────────────────┘   │
└─────────────────────────────────────────────┘

External APIs:
  ├── Google Gemini (AI)
  ├── OpenAI GPT (AI)
  └── Anthropic Claude (AI)
```

---

## Resources

- **Documentation**: `docs/` folder
- **Database Schema**: `docs/DATABASE_TABLES.md`
- **Architecture**: `docs/AGENTIC_ARCHITECTURE.md`
- **Installation Guide**: `docs/INSTALLATION.md`

---

## License

Proprietary - All rights reserved.
