#!/bin/bash

# FinSight Local Setup Script
# This script automates the local deployment setup process

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Print colored message
print_message() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Print header
clear
print_message "$BLUE" "================================================"
print_message "$BLUE" "  FinSight Platform - Local Setup Script"
print_message "$BLUE" "================================================"
echo ""

# Step 1: Check prerequisites
print_message "$YELLOW" "Step 1: Checking prerequisites..."
echo ""

# Check Node.js
if command_exists node; then
    NODE_VERSION=$(node -v)
    print_message "$GREEN" "✓ Node.js installed: $NODE_VERSION"
else
    print_message "$RED" "✗ Node.js not found. Please install Node.js 18.x or 20.x"
    print_message "$YELLOW" "  Download from: https://nodejs.org/"
    exit 1
fi

# Check npm
if command_exists npm; then
    NPM_VERSION=$(npm -v)
    print_message "$GREEN" "✓ npm installed: $NPM_VERSION"
else
    print_message "$RED" "✗ npm not found. Please install npm 9.x+"
    exit 1
fi

# Check Docker
if command_exists docker; then
    DOCKER_VERSION=$(docker --version)
    print_message "$GREEN" "✓ Docker installed: $DOCKER_VERSION"
    DOCKER_AVAILABLE=true
else
    print_message "$YELLOW" "⚠ Docker not found (optional but recommended)"
    DOCKER_AVAILABLE=false
fi

echo ""

# Step 2: Install dependencies
print_message "$YELLOW" "Step 2: Installing Node.js dependencies..."
echo ""

npm install

print_message "$GREEN" "✓ Dependencies installed successfully"
echo ""

# Step 3: Setup environment file
print_message "$YELLOW" "Step 3: Setting up environment configuration..."
echo ""

if [ -f ".env.local" ]; then
    print_message "$YELLOW" "⚠ .env.local already exists. Skipping..."
else
    if [ -f ".env.local.template" ]; then
        cp .env.local.template .env.local
        print_message "$GREEN" "✓ Created .env.local from template"
    elif [ -f ".env.example" ]; then
        cp .env.example .env.local
        print_message "$GREEN" "✓ Created .env.local from .env.example"
    else
        print_message "$RED" "✗ No template file found"
        exit 1
    fi
    
    # Generate BETTER_AUTH_SECRET
    print_message "$BLUE" "Generating secure authentication secret..."
    if command_exists openssl; then
        AUTH_SECRET=$(openssl rand -base64 32)
        if [[ "$OSTYPE" == "darwin"* ]]; then
            # macOS
            sed -i '' "s/your-randomly-generated-secret-key-here/$AUTH_SECRET/" .env.local
        else
            # Linux
            sed -i "s/your-randomly-generated-secret-key-here/$AUTH_SECRET/" .env.local
        fi
        print_message "$GREEN" "✓ Generated authentication secret"
    else
        print_message "$YELLOW" "⚠ openssl not found. Please manually set BETTER_AUTH_SECRET in .env.local"
    fi
fi

echo ""

# Step 4: Setup database
print_message "$YELLOW" "Step 4: Setting up database..."
echo ""

if [ "$DOCKER_AVAILABLE" = true ]; then
    print_message "$BLUE" "Starting PostgreSQL with Docker..."
    
    # Check if container already exists
    if docker ps -a | grep -q finsight-postgres; then
        print_message "$YELLOW" "⚠ finsight-postgres container already exists"
        
        # Check if it's running
        if docker ps | grep -q finsight-postgres; then
            print_message "$GREEN" "✓ Database is already running"
        else
            print_message "$BLUE" "Starting existing container..."
            docker start finsight-postgres
            print_message "$GREEN" "✓ Database started"
        fi
    else
        # Start new container
        if [ -f "docker-compose.yml" ]; then
            print_message "$BLUE" "Using docker-compose..."
            docker-compose up -d postgres
        else
            print_message "$BLUE" "Using docker run..."
            docker run --name finsight-postgres \
              -e POSTGRES_USER=finsight \
              -e POSTGRES_PASSWORD=finsight123 \
              -e POSTGRES_DB=finsight \
              -p 5432:5432 \
              -d ankane/pgvector:latest
        fi
        
        print_message "$BLUE" "Waiting for database to be ready..."
        sleep 5
        print_message "$GREEN" "✓ Database started successfully"
    fi
else
    print_message "$YELLOW" "⚠ Docker not available. Please install PostgreSQL manually:"
    print_message "$YELLOW" "  macOS: brew install postgresql@14 pgvector"
    print_message "$YELLOW" "  Linux: sudo apt install postgresql-14 postgresql-14-pgvector"
    print_message "$YELLOW" ""
    print_message "$YELLOW" "Then create database:"
    print_message "$YELLOW" "  createdb finsight"
    print_message "$YELLOW" "  psql finsight -c 'CREATE EXTENSION IF NOT EXISTS vector;'"
fi

echo ""

# Step 5: API Keys reminder
print_message "$YELLOW" "Step 5: API Keys Configuration"
echo ""
print_message "$YELLOW" "⚠ IMPORTANT: You need to configure at least one AI API key in .env.local"
echo ""
print_message "$BLUE" "Available options:"
print_message "$BLUE" "  1. Google Cloud (Recommended): https://aistudio.google.com/app/apikey"
print_message "$BLUE" "  2. OpenAI: https://platform.openai.com/api-keys"
print_message "$BLUE" "  3. Anthropic: https://console.anthropic.com/"
echo ""
print_message "$YELLOW" "Please edit .env.local and add your API key before starting the application."
echo ""

# Step 6: Final instructions
print_message "$GREEN" "================================================"
print_message "$GREEN" "  Setup Complete!"
print_message "$GREEN" "================================================"
echo ""
print_message "$BLUE" "Next steps:"
print_message "$BLUE" "  1. Edit .env.local and add your AI API key (REQUIRED)"
print_message "$BLUE" "  2. Run: npm run dev"
print_message "$BLUE" "  3. Open: http://localhost:5000"
echo ""
print_message "$YELLOW" "Configuration file: .env.local"
print_message "$YELLOW" "Documentation: LOCAL_DEPLOYMENT_GUIDE.md"
echo ""

# Ask if user wants to open .env.local
read -p "Would you like to edit .env.local now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    # Try to open with default editor
    if [ -n "$EDITOR" ]; then
        $EDITOR .env.local
    elif command_exists nano; then
        nano .env.local
    elif command_exists vim; then
        vim .env.local
    elif command_exists vi; then
        vi .env.local
    else
        print_message "$YELLOW" "Please manually edit .env.local with your preferred editor"
    fi
fi

echo ""
print_message "$GREEN" "Setup script completed successfully!"
print_message "$BLUE" "Run 'npm run dev' to start the application"
echo ""
