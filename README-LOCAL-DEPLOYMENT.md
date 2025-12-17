# FinSight - Local Deployment Quick Reference

> Complete instructions: [LOCAL_DEPLOYMENT_GUIDE.md](./LOCAL_DEPLOYMENT_GUIDE.md)

## Quick Start (5 Minutes)

### Option 1: Automated Setup (Recommended)

```bash
# Run the setup script
./setup-local.sh

# Add your API key to .env.local
# Then start the app
npm run dev
```

### Option 2: Manual Setup

```bash
# 1. Start database with Docker
docker-compose up -d postgres

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.local.template .env.local
# Edit .env.local and add your API key

# 4. Start application
npm run dev
```

Open http://localhost:5000

---

## Prerequisites

| Required | Software | Version |
|----------|----------|---------|
| ✓ | Node.js | 18.x or 20.x |
| ✓ | npm | 9.x+ |
| ✓ | Docker | 20.x+ (or PostgreSQL) |
| ✓ | AI API Key | Google/OpenAI/Anthropic |

---

## Environment Variables

**Required in `.env.local`:**

```env
DATABASE_URL=postgresql://finsight:finsight123@localhost:5432/finsight
BETTER_AUTH_SECRET=[generate-with-openssl-rand-base64-32]
BETTER_AUTH_URL=http://localhost:5000
GOOGLE_API_KEY=[your-key]  # Or OPENAI_API_KEY or ANTHROPIC_API_KEY
NEXT_PUBLIC_APP_URL=http://localhost:5000
```

---

## Database Setup

### Using Docker (Recommended)

```bash
# Start PostgreSQL with pgvector
docker-compose up -d postgres

# Or manually:
docker run --name finsight-postgres \
  -e POSTGRES_USER=finsight \
  -e POSTGRES_PASSWORD=finsight123 \
  -e POSTGRES_DB=finsight \
  -p 5432:5432 \
  -d ankane/pgvector:latest
```

### Manual PostgreSQL Installation

**macOS:**
```bash
brew install postgresql@14 pgvector
brew services start postgresql@14
createdb finsight
psql finsight -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

**Linux:**
```bash
sudo apt install postgresql-14 postgresql-14-pgvector
sudo systemctl start postgresql
sudo -u postgres createdb finsight
psql finsight -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

---

## Common Commands

```bash
# Development
npm run dev                      # Start dev server (port 5000)
npm run build                    # Production build
npm run start                    # Start production server

# Database
npm run import-coupa             # Import Coupa data
npm run build-graph              # Build entity graph
npm run db:regenerate-embeddings # Generate embeddings

# Testing
npm run test                     # Run tests
npm run eval:demo                # Run evaluation suite

# Docker
docker-compose up -d             # Start all services
docker-compose down              # Stop all services
docker-compose logs postgres     # View database logs
```

---

## Troubleshooting

### Database Connection Error

```bash
# Check if PostgreSQL is running
docker ps | grep finsight-postgres

# Start if stopped
docker start finsight-postgres
```

### Port 5000 Already in Use

```bash
# Kill process on port 5000
lsof -ti:5000 | xargs kill -9

# Or use different port
npm run dev -- --port 3000
```

### Missing API Key

```bash
# Edit .env.local and add at least one:
# GOOGLE_API_KEY=your-key
# OPENAI_API_KEY=your-key
# ANTHROPIC_API_KEY=your-key
```

---

## Project Structure

```
finsightrepo/
├── app/                    # Next.js 15 app directory
├── components/             # React components
├── lib/                    # Core services & utilities
│   ├── database.ts        # PostgreSQL connection
│   ├── services/          # AI services
│   └── utils/             # Helper functions
├── docs/                   # Documentation
├── data/                   # CSV data files
├── .env.local             # Environment config (create this)
├── docker-compose.yml     # Docker services
└── setup-local.sh         # Automated setup script
```

---

## Key Features

✓ **AI Chat System** - Pro mode with SQL evidence  
✓ **Executive Reports** - CFO-grade 8-section reports  
✓ **Data Catalog** - Browse tables and schemas  
✓ **Visualize Dashboard** - Interactive spend charts  
✓ **Insights** - AI-generated cost savings  

---

## Getting API Keys

| Service | URL |
|---------|-----|
| Google Cloud (Gemini) | https://aistudio.google.com/app/apikey |
| OpenAI (GPT) | https://platform.openai.com/api-keys |
| Anthropic (Claude) | https://console.anthropic.com/ |

---

## Next Steps After Setup

1. **Register User**: http://localhost:5000/auth
2. **Try Chat**: http://localhost:5000/chat
   - "What is our total spend for 2024?"
   - "Show me top 10 suppliers"
   - "Analyze Professional Services spending"
3. **Browse Data**: http://localhost:5000/data-catalog
4. **View Insights**: http://localhost:5000/insights

---

## Documentation

- **Full Setup Guide**: [LOCAL_DEPLOYMENT_GUIDE.md](./LOCAL_DEPLOYMENT_GUIDE.md)
- **Database Schema**: [docs/DATABASE_TABLES.md](./docs/DATABASE_TABLES.md)
- **Architecture**: [docs/AGENTIC_ARCHITECTURE.md](./docs/AGENTIC_ARCHITECTURE.md)
- **Installation**: [docs/INSTALLATION.md](./docs/INSTALLATION.md)

---

## Support

For issues:
1. Check [LOCAL_DEPLOYMENT_GUIDE.md](./LOCAL_DEPLOYMENT_GUIDE.md) troubleshooting section
2. Review application logs: `npm run dev`
3. Check database logs: `docker logs finsight-postgres`

---

## System Requirements

- **OS**: macOS, Linux, or Windows with WSL2
- **RAM**: 8GB minimum, 16GB recommended
- **Disk**: 5GB free space
- **Network**: Internet connection for AI API calls

---

**License**: Proprietary - All rights reserved
