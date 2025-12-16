"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmbeddingService = void 0;
var generative_ai_1 = require("@google/generative-ai");
var openai_1 = __importDefault(require("openai"));
var EmbeddingService = /** @class */ (function () {
    function EmbeddingService(config) {
        this.config = __assign({ maxRetries: 3, batchSize: 100, dimensions: 768, useLatestModel: true, model: config.provider === 'google'
                ? (config.useLatestModel !== false ? 'text-embedding-004' : 'text-embedding-004')
                : 'text-embedding-3-small' }, config);
        // Initialize Google AI
        var googleApiKey = process.env.GOOGLE_API_KEY;
        if (googleApiKey) {
            this.googleAI = new generative_ai_1.GoogleGenerativeAI(googleApiKey);
        }
        // Initialize OpenAI
        var openaiApiKey = process.env.OPENAI_API_KEY;
        if (openaiApiKey) {
            this.openai = new openai_1.default({
                apiKey: openaiApiKey
            });
        }
    }
    EmbeddingService.prototype.generateEmbedding = function (text) {
        return __awaiter(this, void 0, void 0, function () {
            var lastError, attempt, error_1, fallbackError_1;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!text || text.trim().length === 0) {
                            throw new Error('Text cannot be empty');
                        }
                        lastError = null;
                        attempt = 1;
                        _a.label = 1;
                    case 1:
                        if (!(attempt <= this.config.maxRetries)) return [3 /*break*/, 11];
                        _a.label = 2;
                    case 2:
                        _a.trys.push([2, 7, , 10]);
                        if (!(this.config.provider === 'google' && this.googleAI)) return [3 /*break*/, 4];
                        return [4 /*yield*/, this.generateGoogleEmbedding(text)];
                    case 3: return [2 /*return*/, _a.sent()];
                    case 4:
                        if (!(this.config.provider === 'openai' && this.openai)) return [3 /*break*/, 6];
                        return [4 /*yield*/, this.generateOpenAIEmbedding(text)];
                    case 5: return [2 /*return*/, _a.sent()];
                    case 6: return [3 /*break*/, 10];
                    case 7:
                        error_1 = _a.sent();
                        lastError = error_1;
                        console.warn("Attempt ".concat(attempt, " failed with ").concat(this.config.provider, ":"), error_1);
                        if (!(attempt < this.config.maxRetries)) return [3 /*break*/, 9];
                        return [4 /*yield*/, this.delay(Math.pow(2, attempt) * 1000)];
                    case 8:
                        _a.sent(); // Exponential backoff
                        _a.label = 9;
                    case 9: return [3 /*break*/, 10];
                    case 10:
                        attempt++;
                        return [3 /*break*/, 1];
                    case 11:
                        _a.trys.push([11, 16, , 17]);
                        if (!(this.config.provider === 'google' && this.openai)) return [3 /*break*/, 13];
                        console.log('Falling back to OpenAI...');
                        return [4 /*yield*/, this.generateOpenAIEmbedding(text)];
                    case 12: return [2 /*return*/, _a.sent()];
                    case 13:
                        if (!(this.config.provider === 'openai' && this.googleAI)) return [3 /*break*/, 15];
                        console.log('Falling back to Google...');
                        return [4 /*yield*/, this.generateGoogleEmbedding(text)];
                    case 14: return [2 /*return*/, _a.sent()];
                    case 15: return [3 /*break*/, 17];
                    case 16:
                        fallbackError_1 = _a.sent();
                        console.error('Fallback provider also failed:', fallbackError_1);
                        return [3 /*break*/, 17];
                    case 17: throw new Error("Failed to generate embedding after ".concat(this.config.maxRetries, " attempts. Last error: ").concat(lastError === null || lastError === void 0 ? void 0 : lastError.message));
                }
            });
        });
    };
    EmbeddingService.prototype.generateGoogleEmbedding = function (text) {
        return __awaiter(this, void 0, void 0, function () {
            var model, formattedText, result, error_2;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!this.googleAI) {
                            throw new Error('Google AI not initialized. Check GOOGLE_API_KEY environment variable.');
                        }
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, , 4]);
                        model = this.googleAI.getGenerativeModel({
                            model: this.config.model || 'text-embedding-004'
                        });
                        formattedText = this.formatTextForEmbedding(text);
                        return [4 /*yield*/, model.embedContent(formattedText)];
                    case 2:
                        result = _a.sent();
                        if (!result.embedding || !result.embedding.values) {
                            throw new Error('Invalid embedding response from Google AI');
                        }
                        return [2 /*return*/, result.embedding.values];
                    case 3:
                        error_2 = _a.sent();
                        throw new Error("Google embedding failed: ".concat(error_2));
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    // Format text for optimal embedding performance (based on EmbeddingGemma recommendations)
    EmbeddingService.prototype.formatTextForEmbedding = function (text) {
        // For supplier/financial data, we format as document-style embedding
        if (text.includes('|')) {
            // Already formatted, use as-is
            return "text: ".concat(text);
        }
        // Format as document for semantic search
        return "title: Financial Data | text: ".concat(text);
    };
    EmbeddingService.prototype.generateOpenAIEmbedding = function (text) {
        return __awaiter(this, void 0, void 0, function () {
            var response, error_3;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        if (!this.openai) {
                            throw new Error('OpenAI not initialized. Check OPENAI_API_KEY environment variable.');
                        }
                        _a.label = 1;
                    case 1:
                        _a.trys.push([1, 3, , 4]);
                        return [4 /*yield*/, this.openai.embeddings.create({
                                model: this.config.model,
                                input: text,
                                encoding_format: 'float',
                            })];
                    case 2:
                        response = _a.sent();
                        if (!response.data || response.data.length === 0) {
                            throw new Error('Invalid embedding response from OpenAI');
                        }
                        return [2 /*return*/, response.data[0].embedding];
                    case 3:
                        error_3 = _a.sent();
                        throw new Error("OpenAI embedding failed: ".concat(error_3));
                    case 4: return [2 /*return*/];
                }
            });
        });
    };
    EmbeddingService.prototype.generateBatchEmbeddings = function (texts) {
        return __awaiter(this, void 0, void 0, function () {
            var results, batchSize, i, batch, batchPromises, batchResults, _i, batchResults_1, result;
            var _this = this;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        results = [];
                        batchSize = this.config.batchSize;
                        i = 0;
                        _a.label = 1;
                    case 1:
                        if (!(i < texts.length)) return [3 /*break*/, 5];
                        batch = texts.slice(i, i + batchSize);
                        console.log("Processing embedding batch ".concat(Math.floor(i / batchSize) + 1, "/").concat(Math.ceil(texts.length / batchSize), "..."));
                        batchPromises = batch.map(function (text) { return _this.generateEmbedding(text); });
                        return [4 /*yield*/, Promise.allSettled(batchPromises)];
                    case 2:
                        batchResults = _a.sent();
                        for (_i = 0, batchResults_1 = batchResults; _i < batchResults_1.length; _i++) {
                            result = batchResults_1[_i];
                            if (result.status === 'fulfilled') {
                                results.push(result.value);
                            }
                            else {
                                console.error('Batch embedding failed:', result.reason);
                                // Push zeros for failed embeddings to maintain array alignment
                                results.push(new Array(1536).fill(0));
                            }
                        }
                        if (!(i + batchSize < texts.length)) return [3 /*break*/, 4];
                        return [4 /*yield*/, this.delay(1000)];
                    case 3:
                        _a.sent();
                        _a.label = 4;
                    case 4:
                        i += batchSize;
                        return [3 /*break*/, 1];
                    case 5: return [2 /*return*/, results];
                }
            });
        });
    };
    EmbeddingService.prototype.delay = function (ms) {
        return new Promise(function (resolve) { return setTimeout(resolve, ms); });
    };
    // Utility function to combine text fields for embedding
    EmbeddingService.combineTextFields = function (record) {
        var fields = [
            record.hfm_entity,
            record.hfm_cost_group,
            record.account,
            record.cost_center
        ].filter(Boolean);
        return fields.join(' | ');
    };
    // Calculate cosine similarity between two vectors
    EmbeddingService.cosineSimilarity = function (vecA, vecB) {
        if (vecA.length !== vecB.length) {
            throw new Error('Vectors must have the same length');
        }
        var dotProduct = 0;
        var normA = 0;
        var normB = 0;
        for (var i = 0; i < vecA.length; i++) {
            dotProduct += vecA[i] * vecB[i];
            normA += vecA[i] * vecA[i];
            normB += vecB[i] * vecB[i];
        }
        normA = Math.sqrt(normA);
        normB = Math.sqrt(normB);
        if (normA === 0 || normB === 0) {
            return 0;
        }
        return dotProduct / (normA * normB);
    };
    // Test the embedding service
    EmbeddingService.prototype.testEmbedding = function () {
        return __awaiter(this, void 0, void 0, function () {
            var testText, embedding, error_4;
            return __generator(this, function (_a) {
                switch (_a.label) {
                    case 0:
                        _a.trys.push([0, 2, , 3]);
                        testText = "Manufacturing overhead expenses for maintenance";
                        return [4 /*yield*/, this.generateEmbedding(testText)];
                    case 1:
                        embedding = _a.sent();
                        return [2 /*return*/, {
                                success: true,
                                provider: this.config.provider,
                                dimensions: embedding.length
                            }];
                    case 2:
                        error_4 = _a.sent();
                        console.error('Embedding test failed:', error_4);
                        return [2 /*return*/, {
                                success: false,
                                provider: this.config.provider,
                                dimensions: 0
                            }];
                    case 3: return [2 /*return*/];
                }
            });
        });
    };
    return EmbeddingService;
}());
exports.EmbeddingService = EmbeddingService;
exports.default = EmbeddingService;
