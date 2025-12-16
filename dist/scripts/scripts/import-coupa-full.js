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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
var fs_1 = __importDefault(require("fs"));
var path_1 = __importDefault(require("path"));
var papaparse_1 = __importDefault(require("papaparse"));
var database_1 = require("../lib/database");
var embedding_service_1 = require("../lib/embedding-service");
function importCoupaData() {
    return __awaiter(this, void 0, void 0, function () {
        var csvPath, embeddingService, csvContent, data, client, processedCount, batchSize, i, batch, _i, batch_1, record, cleanAmount, amount, fiscalDay, finalizationDate, accountText, costCenterText, combinedText, accountEmbedding, costCenterEmbedding, combinedEmbedding, error_1, countResult, statsResult, stats, error_2;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    console.log('🚀 Starting Coupa data import...');
                    csvPath = path_1.default.join(process.cwd(), 'attached_assets', 'coupanew_1759577920696.csv');
                    if (!fs_1.default.existsSync(csvPath)) {
                        throw new Error("CSV file not found at ".concat(csvPath));
                    }
                    embeddingService = new embedding_service_1.EmbeddingService({
                        provider: 'google',
                        dimensions: 768,
                        useLatestModel: true
                    });
                    csvContent = fs_1.default.readFileSync(csvPath, 'utf-8');
                    data = papaparse_1.default.parse(csvContent, {
                        header: true,
                        skipEmptyLines: true,
                        transformHeader: function (header) { return header.trim(); }
                    }).data;
                    console.log("\uD83D\uDCCA Parsed ".concat(data.length, " records from CSV"));
                    return [4 /*yield*/, database_1.Database.getClient()];
                case 1:
                    client = _a.sent();
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 25, 27, 28]);
                    return [4 /*yield*/, client.query('BEGIN')];
                case 3:
                    _a.sent();
                    return [4 /*yield*/, client.query('DELETE FROM coupaspending')];
                case 4:
                    _a.sent();
                    console.log('🗑️  Cleared existing Coupa data');
                    processedCount = 0;
                    batchSize = 50;
                    i = 0;
                    _a.label = 5;
                case 5:
                    if (!(i < data.length)) return [3 /*break*/, 21];
                    batch = data.slice(i, i + batchSize);
                    _i = 0, batch_1 = batch;
                    _a.label = 6;
                case 6:
                    if (!(_i < batch_1.length)) return [3 /*break*/, 18];
                    record = batch_1[_i];
                    cleanAmount = record.Amount
                        .replace(/\$/g, '')
                        .replace(/,/g, '')
                        .trim();
                    amount = parseFloat(cleanAmount);
                    if (isNaN(amount)) {
                        console.warn("\u26A0\uFE0F  Skipping record with invalid amount: ".concat(record.Amount));
                        return [3 /*break*/, 17];
                    }
                    fiscalDay = new Date(record['Fiscal Day']);
                    finalizationDate = new Date(record['Finalization Date']);
                    accountText = record.Account || '';
                    costCenterText = record['Cost Center'] || '';
                    combinedText = "".concat(record['HFM Entity'], " ").concat(record['HFM Cost Group'], " ").concat(accountText, " ").concat(costCenterText);
                    accountEmbedding = null;
                    costCenterEmbedding = null;
                    combinedEmbedding = null;
                    _a.label = 7;
                case 7:
                    _a.trys.push([7, 14, , 15]);
                    if (!accountText) return [3 /*break*/, 9];
                    return [4 /*yield*/, embeddingService.generateEmbedding(accountText)];
                case 8:
                    accountEmbedding = _a.sent();
                    _a.label = 9;
                case 9:
                    if (!costCenterText) return [3 /*break*/, 11];
                    return [4 /*yield*/, embeddingService.generateEmbedding(costCenterText)];
                case 10:
                    costCenterEmbedding = _a.sent();
                    _a.label = 11;
                case 11:
                    if (!combinedText) return [3 /*break*/, 13];
                    return [4 /*yield*/, embeddingService.generateEmbedding(combinedText)];
                case 12:
                    combinedEmbedding = _a.sent();
                    _a.label = 13;
                case 13: return [3 /*break*/, 15];
                case 14:
                    error_1 = _a.sent();
                    console.warn("\u26A0\uFE0F  Failed to generate embeddings for record ".concat(i, ":"), error_1);
                    return [3 /*break*/, 15];
                case 15: return [4 /*yield*/, client.query("\n          INSERT INTO coupaspending (\n            fiscal_year_number,\n            fiscal_year_month,\n            fiscal_year_week,\n            fiscal_day,\n            finalization_date,\n            hfm_entity,\n            hfm_cost_group,\n            fim_account,\n            account_code,\n            account,\n            cost_center_code,\n            cost_center,\n            amount,\n            account_embedding_768,\n            cost_center_embedding_768,\n            combined_text_embedding_768,\n            search_text\n          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)\n        ", [
                        parseInt(record['Fiscal Year Number']),
                        record['Fiscal Year Month'],
                        record['Fiscal Year Week'],
                        fiscalDay,
                        finalizationDate,
                        record['HFM Entity'],
                        record['HFM Cost Group'],
                        record['FIM Account'],
                        record['Account Code'],
                        record.Account,
                        record['Cost Center Code'],
                        record['Cost Center'],
                        amount,
                        accountEmbedding ? "[".concat(accountEmbedding.join(','), "]") : null,
                        costCenterEmbedding ? "[".concat(costCenterEmbedding.join(','), "]") : null,
                        combinedEmbedding ? "[".concat(combinedEmbedding.join(','), "]") : null,
                        combinedText
                    ])];
                case 16:
                    _a.sent();
                    processedCount++;
                    _a.label = 17;
                case 17:
                    _i++;
                    return [3 /*break*/, 6];
                case 18:
                    console.log("\u2705 Progress: ".concat(Math.min(i + batchSize, data.length), "/").concat(data.length, " records"));
                    return [4 /*yield*/, new Promise(function (resolve) { return setTimeout(resolve, 100); })];
                case 19:
                    _a.sent();
                    _a.label = 20;
                case 20:
                    i += batchSize;
                    return [3 /*break*/, 5];
                case 21: return [4 /*yield*/, client.query('COMMIT')];
                case 22:
                    _a.sent();
                    return [4 /*yield*/, client.query('SELECT COUNT(*) as count FROM coupaspending')];
                case 23:
                    countResult = _a.sent();
                    console.log("\n\u2728 Import complete! Total records: ".concat(countResult.rows[0].count));
                    return [4 /*yield*/, client.query("\n      SELECT \n        COUNT(DISTINCT account) as unique_accounts,\n        COUNT(DISTINCT cost_center) as unique_cost_centers,\n        COUNT(DISTINCT hfm_entity) as unique_entities,\n        SUM(amount) as total_amount\n      FROM coupaspending\n    ")];
                case 24:
                    statsResult = _a.sent();
                    stats = statsResult.rows[0];
                    console.log("\n\uD83D\uDCC8 Dataset Statistics:");
                    console.log("  - Unique Accounts: ".concat(stats.unique_accounts));
                    console.log("  - Unique Cost Centers: ".concat(stats.unique_cost_centers));
                    console.log("  - Unique HFM Entities: ".concat(stats.unique_entities));
                    console.log("  - Total Amount: $".concat(parseFloat(stats.total_amount).toLocaleString()));
                    return [3 /*break*/, 28];
                case 25:
                    error_2 = _a.sent();
                    return [4 /*yield*/, client.query('ROLLBACK')];
                case 26:
                    _a.sent();
                    console.error('❌ Import failed:', error_2);
                    throw error_2;
                case 27:
                    client.release();
                    return [7 /*endfinally*/];
                case 28: return [2 /*return*/];
            }
        });
    });
}
importCoupaData()
    .then(function () {
    console.log('✅ Import script completed successfully');
    process.exit(0);
})
    .catch(function (error) {
    console.error('❌ Import script failed:', error);
    process.exit(1);
});
