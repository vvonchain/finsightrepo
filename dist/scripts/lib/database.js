"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Database = void 0;
var pg_1 = require("pg");
var pool = new pg_1.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 20, // Maximum number of clients in the pool
    idleTimeoutMillis: 30000, // Close clients after 30 seconds of inactivity
    connectionTimeoutMillis: 10000, // Return error after 10 seconds if connection could not be established
    maxUses: 7500, // Close (and replace) a connection after it has been used 7500 times
});
// Handle pool errors
pool.on('error', function (err) {
    console.error('Unexpected error on idle client:', err);
    process.exit(-1);
});
var Database = /** @class */ (function () {
    function Database() {
    }
    Database.getClient = function () {
        return __awaiter(this, void 0, void 0, function () {
            var error_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        return [4 /*yield*/, pool.connect()];
                    case 1: return [2 /*return*/, _a.sent()];
                    case 2:
                        error_1 = _a.sent();
                        console.error('Database connection error:', error_1);
                        throw new Error('Failed to connect to database');
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    Database.query = function (text, params) {
        return __awaiter(this, void 0, void 0, function () {
            var client, result;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, , 4, 5]);
                        return [4 /*yield*/, client.query(text, params)];
                    case 3:
                        result = _a.sent();
                        return [2 /*return*/, result];
                    case 4:
                        client.release();
                        return [7 /*endfinally*/];
                    case 5: return [2 /*return*/];
                }
            });
        });
    };
    Database.setupBaanDatabase = function () {
        return __awaiter(this, void 0, void 0, function () {
            var client, error_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 16, 17, 18]);
                        // Enable pgvector extension
                        return [4 /*yield*/, client.query('CREATE EXTENSION IF NOT EXISTS vector')];
                    case 3:
                        // Enable pgvector extension
                        _a.sent();
                        // Create the baanspending table based on CSV structure
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS baanspending (\n          id SERIAL PRIMARY KEY,\n          invoice_created_date DATE,\n          year INTEGER,\n          month INTEGER,\n          quarter VARCHAR(5),\n          quarter_year VARCHAR(10),\n          commodity VARCHAR(200),\n          description TEXT,\n          supplier VARCHAR(300),\n          reporting_total DECIMAL(15,2),\n          po_ship_to_city VARCHAR(100),\n          chart_of_accounts VARCHAR(50),\n          accounting_currency VARCHAR(10),\n          invoice_number VARCHAR(100),\n          \n          -- Vector columns for semantic search\n          supplier_embedding vector(1536),\n          commodity_embedding vector(1536),\n          combined_text_embedding vector(1536),\n          \n          -- Full text search\n          search_text TEXT,\n          \n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 4:
                        // Create the baanspending table based on CSV structure
                        _a.sent();
                        // Create indexes for performance
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_invoice_date \n        ON baanspending(invoice_created_date);\n      ")];
                    case 5:
                        // Create indexes for performance
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_year \n        ON baanspending(year);\n      ")];
                    case 6:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_quarter \n        ON baanspending(quarter);\n      ")];
                    case 7:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_supplier \n        ON baanspending(supplier);\n      ")];
                    case 8:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_commodity \n        ON baanspending(commodity);\n      ")];
                    case 9:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_amount \n        ON baanspending(reporting_total);\n      ")];
                    case 10:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_city \n        ON baanspending(po_ship_to_city);\n      ")];
                    case 11:
                        _a.sent();
                        // Create vector similarity search indexes
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_supplier_embedding \n        ON baanspending USING ivfflat (supplier_embedding vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 12:
                        // Create vector similarity search indexes
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_commodity_embedding \n        ON baanspending USING ivfflat (commodity_embedding vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 13:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_combined_embedding \n        ON baanspending USING ivfflat (combined_text_embedding vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 14:
                        _a.sent();
                        // Create full text search index
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_baanspending_search_text \n        ON baanspending USING gin(to_tsvector('english', search_text));\n      ")];
                    case 15:
                        // Create full text search index
                        _a.sent();
                        console.log('Baan database setup completed successfully');
                        return [2 /*return*/, true];
                    case 16:
                        error_2 = _a.sent();
                        console.error('Baan database setup failed:', error_2);
                        throw error_2;
                    case 17:
                        client.release();
                        return [7 /*endfinally*/];
                    case 18: return [2 /*return*/];
                }
            });
        });
    };
    Database.setupCoupaDatabase = function () {
        return __awaiter(this, void 0, void 0, function () {
            var client, error_3;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 16, 17, 18]);
                        // Enable pgvector extension
                        return [4 /*yield*/, client.query('CREATE EXTENSION IF NOT EXISTS vector')];
                    case 3:
                        // Enable pgvector extension
                        _a.sent();
                        // Create the coupaspending table based on CSV structure
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS coupaspending (\n          id SERIAL PRIMARY KEY,\n          fiscal_year_number INTEGER,\n          fiscal_year_month VARCHAR(10),\n          fiscal_year_week VARCHAR(10),\n          fiscal_day DATE,\n          finalization_date DATE,\n          hfm_entity VARCHAR(100),\n          hfm_cost_group VARCHAR(100),\n          fim_account VARCHAR(100),\n          account_code VARCHAR(20),\n          account VARCHAR(200),\n          cost_center_code VARCHAR(20),\n          cost_center VARCHAR(200),\n          amount DECIMAL(15,2),\n          \n          -- Vector columns for semantic search (768-dimensional embeddings)\n          account_embedding_768 vector(768),\n          cost_center_embedding_768 vector(768),\n          combined_text_embedding_768 vector(768),\n          \n          -- Full text search\n          search_text TEXT,\n          \n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 4:
                        // Create the coupaspending table based on CSV structure
                        _a.sent();
                        // Create indexes for performance
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_fiscal_year \n        ON coupaspending(fiscal_year_number);\n      ")];
                    case 5:
                        // Create indexes for performance
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_fiscal_month \n        ON coupaspending(fiscal_year_month);\n      ")];
                    case 6:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_entity \n        ON coupaspending(hfm_entity);\n      ")];
                    case 7:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_group \n        ON coupaspending(hfm_cost_group);\n      ")];
                    case 8:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_account \n        ON coupaspending(account);\n      ")];
                    case 9:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_center \n        ON coupaspending(cost_center);\n      ")];
                    case 10:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_amount \n        ON coupaspending(amount);\n      ")];
                    case 11:
                        _a.sent();
                        // Create vector similarity search indexes (768-dimensional)
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_account_embedding \n        ON coupaspending USING ivfflat (account_embedding_768 vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 12:
                        // Create vector similarity search indexes (768-dimensional)
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_cost_center_embedding \n        ON coupaspending USING ivfflat (cost_center_embedding_768 vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 13:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_combined_embedding \n        ON coupaspending USING ivfflat (combined_text_embedding_768 vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 14:
                        _a.sent();
                        // Create full text search index
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_coupaspending_search_text \n        ON coupaspending USING gin(to_tsvector('english', search_text));\n      ")];
                    case 15:
                        // Create full text search index
                        _a.sent();
                        console.log('Coupa database setup completed successfully');
                        return [2 /*return*/, true];
                    case 16:
                        error_3 = _a.sent();
                        console.error('Coupa database setup failed:', error_3);
                        throw error_3;
                    case 17:
                        client.release();
                        return [7 /*endfinally*/];
                    case 18: return [2 /*return*/];
                }
            });
        });
    };
    Database.setupDatabase = function () {
        return __awaiter(this, void 0, void 0, function () {
            var client, error_4;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 64, 65, 66]);
                        // Enable pgvector extension
                        return [4 /*yield*/, client.query('CREATE EXTENSION IF NOT EXISTS vector')];
                    case 3:
                        // Enable pgvector extension
                        _a.sent();
                        // Create the financial_data table based on CSV structure
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS financial_data (\n          id SERIAL PRIMARY KEY,\n          fiscal_year_number INTEGER,\n          fiscal_year_month VARCHAR(10),\n          fiscal_year_week VARCHAR(10),\n          fiscal_day DATE,\n          finalization_date DATE,\n          hfm_entity VARCHAR(100),\n          hfm_cost_group VARCHAR(100),\n          fim_account VARCHAR(100),\n          account_code VARCHAR(20),\n          account VARCHAR(200),\n          cost_center_code VARCHAR(20),\n          cost_center VARCHAR(200),\n          amount DECIMAL(15,2),\n          \n          -- Vector columns for semantic search\n          entity_embedding vector(1536),\n          cost_group_embedding vector(1536),\n          account_embedding vector(1536),\n          cost_center_embedding vector(1536),\n          combined_text_embedding vector(1536),\n          \n          -- Full text search\n          search_text TEXT,\n          \n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 4:
                        // Create the financial_data table based on CSV structure
                        _a.sent();
                        // Create indexes for performance
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_fiscal_year \n        ON financial_data(fiscal_year_number);\n      ")];
                    case 5:
                        // Create indexes for performance
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_entity \n        ON financial_data(hfm_entity);\n      ")];
                    case 6:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_cost_group \n        ON financial_data(hfm_cost_group);\n      ")];
                    case 7:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_amount \n        ON financial_data(amount);\n      ")];
                    case 8:
                        _a.sent();
                        // Create vector similarity search indexes
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_entity_embedding \n        ON financial_data USING ivfflat (entity_embedding vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 9:
                        // Create vector similarity search indexes
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_combined_embedding \n        ON financial_data USING ivfflat (combined_text_embedding vector_cosine_ops)\n        WITH (lists = 100);\n      ")];
                    case 10:
                        _a.sent();
                        // Create full text search index
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_financial_data_search_text \n        ON financial_data USING gin(to_tsvector('english', search_text));\n      ")];
                    case 11:
                        // Create full text search index
                        _a.sent();
                        // Create user chat sessions table
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS user_chat_sessions (\n          id SERIAL PRIMARY KEY,\n          user_id VARCHAR(255) NOT NULL,\n          session_id VARCHAR(255) NOT NULL UNIQUE,\n          title VARCHAR(500),\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW(),\n          message_count INTEGER DEFAULT 0\n        )\n      ")];
                    case 12:
                        // Create user chat sessions table
                        _a.sent();
                        // Create chat messages table
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS chat_messages (\n          id SERIAL PRIMARY KEY,\n          session_id VARCHAR(255) NOT NULL,\n          user_id VARCHAR(255) NOT NULL,\n          message_id VARCHAR(255) NOT NULL UNIQUE,\n          role VARCHAR(50) NOT NULL CHECK (role IN ('user', 'assistant')),\n          content TEXT NOT NULL,\n          reasoning TEXT,\n          sql_query TEXT,\n          metadata JSONB,\n          created_at TIMESTAMP DEFAULT NOW(),\n          FOREIGN KEY (session_id) REFERENCES user_chat_sessions(session_id) ON DELETE CASCADE\n        )\n      ")];
                    case 13:
                        // Create chat messages table
                        _a.sent();
                        // Create stored message data table for SQL queries and evidence
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS stored_message_data (\n          id SERIAL PRIMARY KEY,\n          message_id VARCHAR(255) NOT NULL UNIQUE,\n          user_id VARCHAR(255) NOT NULL,\n          sql_query TEXT,\n          response_data JSONB,\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 14:
                        // Create stored message data table for SQL queries and evidence
                        _a.sent();
                        // Create indexes for chat tables
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_user_chat_sessions_user_id \n        ON user_chat_sessions(user_id);\n      ")];
                    case 15:
                        // Create indexes for chat tables
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_user_chat_sessions_updated_at \n        ON user_chat_sessions(updated_at DESC);\n      ")];
                    case 16:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id \n        ON chat_messages(session_id);\n      ")];
                    case 17:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id \n        ON chat_messages(user_id);\n      ")];
                    case 18:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_stored_message_data_message_id \n        ON stored_message_data(message_id);\n      ")];
                    case 19:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_stored_message_data_user_id \n        ON stored_message_data(user_id);\n      ")];
                    case 20:
                        _a.sent();
                        // Add new columns to existing chat_messages table if they don't exist
                        return [4 /*yield*/, client.query("\n        ALTER TABLE chat_messages \n        ADD COLUMN IF NOT EXISTS mode VARCHAR(50) DEFAULT 'analyst' CHECK (mode IN ('analyst', 'executive'));\n      ")];
                    case 21:
                        // Add new columns to existing chat_messages table if they don't exist
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE chat_messages \n        ADD COLUMN IF NOT EXISTS evidence_reference_id VARCHAR(255);\n      ")];
                    case 22:
                        _a.sent();
                        // Add new columns to existing user_conversation_profiles table if they don't exist
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS default_mode VARCHAR(50) DEFAULT 'analyst' CHECK (default_mode IN ('analyst', 'executive'));\n      ")];
                    case 23:
                        // Add new columns to existing user_conversation_profiles table if they don't exist
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS analysis_depth VARCHAR(50) DEFAULT 'detailed' CHECK (analysis_depth IN ('quick', 'detailed', 'comprehensive'));\n      ")];
                    case 24:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS visualization_style VARCHAR(50) DEFAULT 'mixed' CHECK (visualization_style IN ('charts', 'tables', 'mixed'));\n      ")];
                    case 25:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS response_format VARCHAR(50) DEFAULT 'standard' CHECK (response_format IN ('concise', 'standard', 'detailed'));\n      ")];
                    case 26:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS follow_up_suggestions BOOLEAN DEFAULT true;\n      ")];
                    case 27:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS data_source VARCHAR(50) DEFAULT 'combined' CHECK (data_source IN ('coupa', 'baan', 'combined'));\n      ")];
                    case 28:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS confidence_display BOOLEAN DEFAULT true;\n      ")];
                    case 29:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS location_preferences JSONB;\n      ")];
                    case 30:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        ALTER TABLE user_conversation_profiles \n        ADD COLUMN IF NOT EXISTS analytics_preferences JSONB;\n      ")];
                    case 31:
                        _a.sent();
                        // Create message feedback table for thumbs up/down feedback
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS message_feedback (\n          id SERIAL PRIMARY KEY,\n          message_id VARCHAR(255) NOT NULL,\n          user_id VARCHAR(255) NOT NULL,\n          rating VARCHAR(20) NOT NULL CHECK (rating IN ('positive', 'negative')),\n          notes TEXT,\n          evidence_reference_id VARCHAR(255),\n          feedback_type VARCHAR(50) DEFAULT 'general' CHECK (feedback_type IN ('general', 'accuracy', 'relevance', 'completeness')),\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW(),\n          UNIQUE(message_id, user_id)\n        )\n      ")];
                    case 32:
                        // Create message feedback table for thumbs up/down feedback
                        _a.sent();
                        // Create evidence references table for linking messages to evidence
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS evidence_references (\n          id SERIAL PRIMARY KEY,\n          evidence_id VARCHAR(255) NOT NULL UNIQUE,\n          message_id VARCHAR(255) NOT NULL,\n          user_id VARCHAR(255) NOT NULL,\n          evidence_type VARCHAR(50) NOT NULL CHECK (evidence_type IN (\n            'sql_query', 'data_analysis', 'chart', 'report', 'insight',\n            'file_pdf', 'file_excel', 'file_word', 'file_csv', 'file_image', 'file_document'\n          )),\n          evidence_data JSONB NOT NULL,\n          metadata JSONB,\n          confidence_score DECIMAL(5,2),\n          data_sources JSONB,\n          artifact_url TEXT,\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 33:
                        // Create evidence references table for linking messages to evidence
                        _a.sent();
                        // Create file uploads table for tracking uploaded files
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS file_uploads (\n          id SERIAL PRIMARY KEY,\n          file_id VARCHAR(255) NOT NULL UNIQUE,\n          user_id VARCHAR(255) NOT NULL,\n          original_filename VARCHAR(500),\n          file_type VARCHAR(100),\n          file_size BIGINT,\n          mime_type VARCHAR(200),\n          object_path TEXT,\n          upload_context JSONB,\n          processing_status VARCHAR(50) DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),\n          processing_result JSONB,\n          chat_context JSONB,\n          error_message TEXT,\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW(),\n          processed_at TIMESTAMP\n        )\n      ")];
                    case 34:
                        // Create file uploads table for tracking uploaded files
                        _a.sent();
                        // Create enhanced conversation context tables
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS user_conversation_profiles (\n          id SERIAL PRIMARY KEY,\n          user_id VARCHAR(255) NOT NULL UNIQUE,\n          query_patterns JSONB,\n          user_preferences JSONB,\n          data_source_usage JSONB,\n          preferred_agent VARCHAR(50),\n          frequent_queries JSONB,\n          expertise_level VARCHAR(50) DEFAULT 'beginner',\n          interaction_style VARCHAR(50) DEFAULT 'detailed',\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 35:
                        // Create enhanced conversation context tables
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS conversation_episodes (\n          id SERIAL PRIMARY KEY,\n          user_id VARCHAR(255) NOT NULL,\n          conversation_id VARCHAR(255) NOT NULL,\n          start_time TIMESTAMP NOT NULL,\n          end_time TIMESTAMP,\n          topic_summary TEXT,\n          key_insights JSONB,\n          user_satisfaction INTEGER,\n          query_types JSONB,\n          created_at TIMESTAMP DEFAULT NOW(),\n          updated_at TIMESTAMP DEFAULT NOW()\n        )\n      ")];
                    case 36:
                        _a.sent();
                        // Create indexes for file uploads table
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_file_uploads_user_id \n        ON file_uploads(user_id);\n      ")];
                    case 37:
                        // Create indexes for file uploads table
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_file_uploads_file_id \n        ON file_uploads(file_id);\n      ")];
                    case 38:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_file_uploads_status \n        ON file_uploads(processing_status);\n      ")];
                    case 39:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_file_uploads_created_at \n        ON file_uploads(created_at DESC);\n      ")];
                    case 40:
                        _a.sent();
                        // Create indexes for conversation context tables
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_user_id \n        ON user_conversation_profiles(user_id);\n      ")];
                    case 41:
                        // Create indexes for conversation context tables
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_user_id \n        ON conversation_episodes(user_id);\n      ")];
                    case 42:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_conversation_id \n        ON conversation_episodes(conversation_id);\n      ")];
                    case 43:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_conversation_episodes_end_time \n        ON conversation_episodes(end_time DESC);\n      ")];
                    case 44:
                        _a.sent();
                        // Create indexes for new tables and columns
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_chat_messages_mode \n        ON chat_messages(mode);\n      ")];
                    case 45:
                        // Create indexes for new tables and columns
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_chat_messages_evidence_reference_id \n        ON chat_messages(evidence_reference_id);\n      ")];
                    case 46:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_message_feedback_message_id \n        ON message_feedback(message_id);\n      ")];
                    case 47:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_message_feedback_user_id \n        ON message_feedback(user_id);\n      ")];
                    case 48:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_message_feedback_rating \n        ON message_feedback(rating);\n      ")];
                    case 49:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_message_feedback_evidence_reference_id \n        ON message_feedback(evidence_reference_id);\n      ")];
                    case 50:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_evidence_references_evidence_id \n        ON evidence_references(evidence_id);\n      ")];
                    case 51:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_evidence_references_message_id \n        ON evidence_references(message_id);\n      ")];
                    case 52:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_evidence_references_user_id \n        ON evidence_references(user_id);\n      ")];
                    case 53:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_evidence_references_type \n        ON evidence_references(evidence_type);\n      ")];
                    case 54:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_evidence_references_confidence \n        ON evidence_references(confidence_score DESC);\n      ")];
                    case 55:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_default_mode \n        ON user_conversation_profiles(default_mode);\n      ")];
                    case 56:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_user_conversation_profiles_data_source \n        ON user_conversation_profiles(data_source);\n      ")];
                    case 57:
                        _a.sent();
                        // Create bulk insight jobs table for orchestrated analytics
                        return [4 /*yield*/, client.query("\n        CREATE TABLE IF NOT EXISTS bulk_insight_jobs (\n          id VARCHAR(255) PRIMARY KEY,\n          user_id VARCHAR(255) NOT NULL,\n          analysis_type VARCHAR(100) NOT NULL,\n          status VARCHAR(50) NOT NULL DEFAULT 'pending',\n          insights JSONB,\n          execution_time INTEGER DEFAULT 0,\n          confidence DECIMAL(5,2) DEFAULT 0,\n          data_sources_used JSONB,\n          total_queries INTEGER DEFAULT 0,\n          records_analyzed INTEGER DEFAULT 0,\n          created_at TIMESTAMP DEFAULT NOW(),\n          completed_at TIMESTAMP,\n          error TEXT\n        )\n      ")];
                    case 58:
                        // Create bulk insight jobs table for orchestrated analytics
                        _a.sent();
                        // Create indexes for bulk insight jobs
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_user_id \n        ON bulk_insight_jobs(user_id);\n      ")];
                    case 59:
                        // Create indexes for bulk insight jobs
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_status \n        ON bulk_insight_jobs(status);\n      ")];
                    case 60:
                        _a.sent();
                        return [4 /*yield*/, client.query("\n        CREATE INDEX IF NOT EXISTS idx_bulk_insight_jobs_created_at \n        ON bulk_insight_jobs(created_at DESC);\n      ")];
                    case 61:
                        _a.sent();
                        // Setup Baan database tables
                        return [4 /*yield*/, this.setupBaanDatabase()];
                    case 62:
                        // Setup Baan database tables
                        _a.sent();
                        // Setup Coupa database tables
                        return [4 /*yield*/, this.setupCoupaDatabase()];
                    case 63:
                        // Setup Coupa database tables
                        _a.sent();
                        console.log('Database setup completed successfully');
                        return [2 /*return*/, true];
                    case 64:
                        error_4 = _a.sent();
                        console.error('Database setup failed:', error_4);
                        throw error_4;
                    case 65:
                        client.release();
                        return [7 /*endfinally*/];
                    case 66: return [2 /*return*/];
                }
            });
        });
    };
    Database.importCSVData = function (csvData) {
        return __awaiter(this, void 0, void 0, function () {
            var client, insertQuery, importedCount, _i, csvData_1, row, amountStr, amount, fiscalDay, finalizationDate, searchText, rowError_1, error_5;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _b.sent();
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 12, 14, 15]);
                        return [4 /*yield*/, client.query('BEGIN')];
                    case 3:
                        _b.sent();
                        // Clear existing data
                        return [4 /*yield*/, client.query('TRUNCATE TABLE financial_data RESTART IDENTITY')];
                    case 4:
                        // Clear existing data
                        _b.sent();
                        insertQuery = "\n        INSERT INTO financial_data (\n          fiscal_year_number, fiscal_year_month, fiscal_year_week, \n          fiscal_day, finalization_date, hfm_entity, hfm_cost_group,\n          fim_account, account_code, account, cost_center_code, \n          cost_center, amount, search_text\n        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)\n      ";
                        importedCount = 0;
                        _i = 0, csvData_1 = csvData;
                        _b.label = 5;
                    case 5:
                        if (!(_i < csvData_1.length)) return [3 /*break*/, 10];
                        row = csvData_1[_i];
                        _b.label = 6;
                    case 6:
                        _b.trys.push([6, 8, , 9]);
                        amountStr = ((_a = row.Amount) === null || _a === void 0 ? void 0 : _a.toString().replace(/[$,\s]/g, '')) || '0';
                        amount = parseFloat(amountStr) || 0;
                        fiscalDay = row['Fiscal Day'] ? new Date(row['Fiscal Day']) : null;
                        finalizationDate = row['Finalization Date'] ? new Date(row['Finalization Date']) : null;
                        searchText = [
                            row['HFM Entity'],
                            row['HFM Cost Group'],
                            row['Account'],
                            row['Cost Center']
                        ].filter(Boolean).join(' ');
                        return [4 /*yield*/, client.query(insertQuery, [
                                parseInt(row['Fiscal Year Number']) || null,
                                row['Fiscal Year Month'],
                                row['Fiscal Year Week'],
                                fiscalDay,
                                finalizationDate,
                                row['HFM Entity'],
                                row['HFM Cost Group'],
                                row['FIM Account'],
                                row['Account Code'],
                                row['Account'],
                                row['Cost Center Code'],
                                row['Cost Center'],
                                amount,
                                searchText
                            ])];
                    case 7:
                        _b.sent();
                        importedCount++;
                        if (importedCount % 1000 === 0) {
                            console.log("Imported ".concat(importedCount, " records..."));
                        }
                        return [3 /*break*/, 9];
                    case 8:
                        rowError_1 = _b.sent();
                        console.error("Error importing row ".concat(importedCount + 1, ":"), rowError_1);
                        return [3 /*break*/, 9];
                    case 9:
                        _i++;
                        return [3 /*break*/, 5];
                    case 10: return [4 /*yield*/, client.query('COMMIT')];
                    case 11:
                        _b.sent();
                        console.log("Successfully imported ".concat(importedCount, " records"));
                        return [2 /*return*/, importedCount];
                    case 12:
                        error_5 = _b.sent();
                        return [4 /*yield*/, client.query('ROLLBACK')];
                    case 13:
                        _b.sent();
                        console.error('CSV import failed:', error_5);
                        throw error_5;
                    case 14:
                        client.release();
                        return [7 /*endfinally*/];
                    case 15: return [2 /*return*/];
                }
            });
        });
    };
    Database.importBaanCSVData = function (csvData) {
        return __awaiter(this, void 0, void 0, function () {
            var client, insertQuery, importedCount, _i, csvData_2, row, amountStr, amount, invoiceDate, searchText, rowError_2, error_6;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _b.sent();
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 12, 14, 15]);
                        return [4 /*yield*/, client.query('BEGIN')];
                    case 3:
                        _b.sent();
                        // Clear existing data
                        return [4 /*yield*/, client.query('TRUNCATE TABLE baanspending RESTART IDENTITY')];
                    case 4:
                        // Clear existing data
                        _b.sent();
                        insertQuery = "\n        INSERT INTO baanspending (\n          invoice_created_date, year, month, quarter, quarter_year,\n          commodity, description, supplier, reporting_total, po_ship_to_city,\n          chart_of_accounts, accounting_currency, invoice_number, search_text\n        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)\n      ";
                        importedCount = 0;
                        _i = 0, csvData_2 = csvData;
                        _b.label = 5;
                    case 5:
                        if (!(_i < csvData_2.length)) return [3 /*break*/, 10];
                        row = csvData_2[_i];
                        _b.label = 6;
                    case 6:
                        _b.trys.push([6, 8, , 9]);
                        amountStr = ((_a = row['Reporting Total']) === null || _a === void 0 ? void 0 : _a.toString().replace(/[$,\s]/g, '')) || '0';
                        amount = parseFloat(amountStr) || 0;
                        invoiceDate = row['Invoice Created Date'] ? new Date(row['Invoice Created Date']) : null;
                        searchText = [
                            row['Commodity'],
                            row['Description'],
                            row['Supplier'],
                            row['PO Ship-To City']
                        ].filter(Boolean).join(' ');
                        return [4 /*yield*/, client.query(insertQuery, [
                                invoiceDate,
                                parseInt(row['Year']) || null,
                                parseInt(row['Month']) || null,
                                row['Quarter'],
                                row['QY'],
                                row['Commodity'],
                                row['Description'],
                                row['Supplier'],
                                amount,
                                row['PO Ship-To City'],
                                row['Chart Of Accounts'],
                                row['Accounting Total Currency'],
                                row['Invoice #'],
                                searchText
                            ])];
                    case 7:
                        _b.sent();
                        importedCount++;
                        if (importedCount % 1000 === 0) {
                            console.log("Imported ".concat(importedCount, " Baan records..."));
                        }
                        return [3 /*break*/, 9];
                    case 8:
                        rowError_2 = _b.sent();
                        console.error("Error importing Baan row ".concat(importedCount + 1, ":"), rowError_2);
                        return [3 /*break*/, 9];
                    case 9:
                        _i++;
                        return [3 /*break*/, 5];
                    case 10: return [4 /*yield*/, client.query('COMMIT')];
                    case 11:
                        _b.sent();
                        console.log("Successfully imported ".concat(importedCount, " Baan records"));
                        return [2 /*return*/, importedCount];
                    case 12:
                        error_6 = _b.sent();
                        return [4 /*yield*/, client.query('ROLLBACK')];
                    case 13:
                        _b.sent();
                        console.error('Baan CSV import failed:', error_6);
                        throw error_6;
                    case 14:
                        client.release();
                        return [7 /*endfinally*/];
                    case 15: return [2 /*return*/];
                }
            });
        });
    };
    Database.importCoupaData = function (csvData, limit) {
        return __awaiter(this, void 0, void 0, function () {
            var client, insertQuery, importedCount, dataToImport, _i, dataToImport_1, row, amountStr, amount, fiscalDay, finalizationDate, searchText, rowError_3, error_7;
            var _a;
            return __generator(this, function (_b) {
                switch (_b.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _b.sent();
                        _b.label = 2;
                    case 2:
                        _b.trys.push([2, 12, 14, 15]);
                        return [4 /*yield*/, client.query('BEGIN')];
                    case 3:
                        _b.sent();
                        // Clear existing data
                        return [4 /*yield*/, client.query('TRUNCATE TABLE coupaspending RESTART IDENTITY')];
                    case 4:
                        // Clear existing data
                        _b.sent();
                        insertQuery = "\n        INSERT INTO coupaspending (\n          fiscal_year_number, fiscal_year_month, fiscal_year_week, \n          fiscal_day, finalization_date, hfm_entity, hfm_cost_group,\n          fim_account, account_code, account, cost_center_code, \n          cost_center, amount, search_text\n        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)\n      ";
                        importedCount = 0;
                        dataToImport = limit ? csvData.slice(0, limit) : csvData;
                        _i = 0, dataToImport_1 = dataToImport;
                        _b.label = 5;
                    case 5:
                        if (!(_i < dataToImport_1.length)) return [3 /*break*/, 10];
                        row = dataToImport_1[_i];
                        _b.label = 6;
                    case 6:
                        _b.trys.push([6, 8, , 9]);
                        amountStr = ((_a = row.Amount) === null || _a === void 0 ? void 0 : _a.toString().replace(/[$,\s]/g, '')) || '0';
                        amount = parseFloat(amountStr) || 0;
                        fiscalDay = row['Fiscal Day'] ? new Date(row['Fiscal Day']) : null;
                        finalizationDate = row['Finalization Date'] ? new Date(row['Finalization Date']) : null;
                        searchText = [
                            row['HFM Entity'],
                            row['HFM Cost Group'],
                            row['Account'],
                            row['Cost Center']
                        ].filter(Boolean).join(' ');
                        return [4 /*yield*/, client.query(insertQuery, [
                                parseInt(row['Fiscal Year Number']) || null,
                                row['Fiscal Year Month'],
                                row['Fiscal Year Week'],
                                fiscalDay,
                                finalizationDate,
                                row['HFM Entity'],
                                row['HFM Cost Group'],
                                row['FIM Account'],
                                row['Account Code'],
                                row['Account'],
                                row['Cost Center Code'],
                                row['Cost Center'],
                                amount,
                                searchText
                            ])];
                    case 7:
                        _b.sent();
                        importedCount++;
                        if (importedCount % 1000 === 0) {
                            console.log("Imported ".concat(importedCount, " Coupa records..."));
                        }
                        return [3 /*break*/, 9];
                    case 8:
                        rowError_3 = _b.sent();
                        console.error("Error importing Coupa row ".concat(importedCount + 1, ":"), rowError_3);
                        return [3 /*break*/, 9];
                    case 9:
                        _i++;
                        return [3 /*break*/, 5];
                    case 10: return [4 /*yield*/, client.query('COMMIT')];
                    case 11:
                        _b.sent();
                        console.log("Successfully imported ".concat(importedCount, " Coupa records"));
                        return [2 /*return*/, importedCount];
                    case 12:
                        error_7 = _b.sent();
                        return [4 /*yield*/, client.query('ROLLBACK')];
                    case 13:
                        _b.sent();
                        console.error('Coupa CSV import failed:', error_7);
                        throw error_7;
                    case 14:
                        client.release();
                        return [7 /*endfinally*/];
                    case 15: return [2 /*return*/];
                }
            });
        });
    };
    Database.semanticSearch = function (query_1, embedding_1) {
        return __awaiter(this, arguments, void 0, function (query, embedding, limit, tableName) {
            var client, searchQuery, result, error_8;
            if (limit === void 0) { limit = 10; }
            if (tableName === void 0) { tableName = 'financial_data'; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, 5, 6]);
                        searchQuery = "\n        SELECT \n          *,\n          1 - (combined_text_embedding <=> $1::vector) AS similarity_score\n        FROM ".concat(tableName, " \n        WHERE combined_text_embedding IS NOT NULL\n        ORDER BY combined_text_embedding <=> $1::vector\n        LIMIT $2\n      ");
                        return [4 /*yield*/, client.query(searchQuery, [JSON.stringify(embedding), limit])];
                    case 3:
                        result = _a.sent();
                        return [2 /*return*/, result.rows];
                    case 4:
                        error_8 = _a.sent();
                        console.error('Semantic search failed:', error_8);
                        throw error_8;
                    case 5:
                        client.release();
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    Database.textSearch = function (query_1) {
        return __awaiter(this, arguments, void 0, function (query, limit, tableName) {
            var client, searchQuery, result, error_9;
            if (limit === void 0) { limit = 10; }
            if (tableName === void 0) { tableName = 'financial_data'; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, 5, 6]);
                        searchQuery = "\n        SELECT *,\n               ts_rank(to_tsvector('english', search_text), plainto_tsquery('english', $1)) as rank\n        FROM ".concat(tableName, " \n        WHERE to_tsvector('english', search_text) @@ plainto_tsquery('english', $1)\n        ORDER BY rank DESC\n        LIMIT $2\n      ");
                        return [4 /*yield*/, client.query(searchQuery, [query, limit])];
                    case 3:
                        result = _a.sent();
                        return [2 /*return*/, result.rows];
                    case 4:
                        error_9 = _a.sent();
                        console.error('Text search failed:', error_9);
                        throw error_9;
                    case 5:
                        client.release();
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    Database.getFinancialSummary = function () {
        return __awaiter(this, arguments, void 0, function (filters, tableName) {
            var client, whereClause, params, paramCount, summaryQuery, result, error_10;
            if (filters === void 0) { filters = {}; }
            if (tableName === void 0) { tableName = 'financial_data'; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, 5, 6]);
                        whereClause = 'WHERE 1=1';
                        params = [];
                        paramCount = 0;
                        if (filters.entity) {
                            paramCount++;
                            whereClause += " AND hfm_entity ILIKE $".concat(paramCount);
                            params.push("%".concat(filters.entity, "%"));
                        }
                        if (filters.costGroup) {
                            paramCount++;
                            whereClause += " AND hfm_cost_group ILIKE $".concat(paramCount);
                            params.push("%".concat(filters.costGroup, "%"));
                        }
                        if (filters.year) {
                            paramCount++;
                            whereClause += " AND fiscal_year_number = $".concat(paramCount);
                            params.push(filters.year);
                        }
                        summaryQuery = "\n        SELECT \n          hfm_entity,\n          hfm_cost_group,\n          COUNT(*) as transaction_count,\n          SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as total_amount,\n          AVG(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as avg_amount,\n          MIN(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as min_amount,\n          MAX(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2))) as max_amount\n        FROM ".concat(tableName, " \n        ").concat(whereClause, "\n        AND CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL(15,2)) > 0\n        GROUP BY hfm_entity, hfm_cost_group\n        ORDER BY total_amount DESC\n        LIMIT 50\n      ");
                        return [4 /*yield*/, client.query(summaryQuery, params)];
                    case 3:
                        result = _a.sent();
                        return [2 /*return*/, result.rows];
                    case 4:
                        error_10 = _a.sent();
                        console.error('Financial summary failed:', error_10);
                        throw error_10;
                    case 5:
                        client.release();
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    Database.getBaanSummary = function () {
        return __awaiter(this, arguments, void 0, function (filters) {
            var client, whereClause, params, paramCount, summaryQuery, result, error_11;
            if (filters === void 0) { filters = {}; }
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, this.getClient()];
                    case 1:
                        client = _a.sent();
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 4, 5, 6]);
                        whereClause = 'WHERE 1=1';
                        params = [];
                        paramCount = 0;
                        if (filters.entity) {
                            paramCount++;
                            whereClause += " AND supplier ILIKE $".concat(paramCount);
                            params.push("%".concat(filters.entity, "%"));
                        }
                        if (filters.costGroup) {
                            paramCount++;
                            whereClause += " AND commodity ILIKE $".concat(paramCount);
                            params.push("%".concat(filters.costGroup, "%"));
                        }
                        if (filters.year) {
                            paramCount++;
                            whereClause += " AND year = $".concat(paramCount);
                            params.push(filters.year);
                        }
                        if (filters.quarter) {
                            paramCount++;
                            whereClause += " AND quarter = $".concat(paramCount);
                            params.push("Q".concat(filters.quarter));
                        }
                        summaryQuery = "\n        SELECT \n          supplier as hfm_entity,\n          commodity as hfm_cost_group,\n          COUNT(*) as transaction_count,\n          SUM(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as total_amount,\n          AVG(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as avg_amount,\n          MIN(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as min_amount,\n          MAX(CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2))) as max_amount\n        FROM baanspending \n        ".concat(whereClause, "\n        AND CAST(REPLACE(REPLACE(reporting_total, '$', ''), ',', '') AS DECIMAL(15,2)) > 0\n        GROUP BY supplier, commodity\n        ORDER BY total_amount DESC\n        LIMIT 50\n      ");
                        return [4 /*yield*/, client.query(summaryQuery, params)];
                    case 3:
                        result = _a.sent();
                        return [2 /*return*/, result.rows];
                    case 4:
                        error_11 = _a.sent();
                        console.error('Baan summary failed:', error_11);
                        throw error_11;
                    case 5:
                        client.release();
                        return [7 /*endfinally*/];
                    case 6: return [2 /*return*/];
                }
            });
        });
    };
    Database.close = function () {
        return __awaiter(this, void 0, void 0, function () {
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0: return [4 /*yield*/, pool.end()];
                    case 1:
                        _a.sent();
                        return [2 /*return*/];
                }
            });
        });
    };
    return Database;
}());
exports.Database = Database;
exports.default = Database;
