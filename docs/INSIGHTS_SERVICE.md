# FinSight Insights Service - Technical Documentation

**Last Updated**: December 10, 2025

Complete technical documentation for the FinSight Insights generation and management service.

---

## 🎯 Overview

The **Insights Service** is FinSight's AI-powered engine for automatically generating, validating, and managing financial insights. It employs a multi-stage pipeline with GPT-5 verification, CFO-grade quality gates, and comprehensive evidence generation.

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    INSIGHT REQUEST                          │
│         (User trigger, scheduled job, or API call)          │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              STAGE 1: DATA RETRIEVAL                         │
│  • Query spending tables (baanspending, coupaspending)      │
│  • Calculate 2-year baseline (FY2022+FY2023)/2             │
│  • Get current period data (FY2024)                         │
│  • Fetch dimensional context (entity, cost group, account)  │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              STAGE 2: INSIGHT GENERATION (AI)                │
│  • LLM analyzes data patterns                               │
│  • Generates executive summary                              │
│  • Identifies root causes                                   │
│  • Calculates confidence score                              │
│  • Creates recommendations                                   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              STAGE 3: EVIDENCE GENERATION                    │
│  • Build baseline calculation tables                        │
│  • Build current period tables                              │
│  • Build variance tables                                    │
│  • Build quarterly breakdowns                               │
│  • Generate pivot tables for validation                     │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              STAGE 4: QUALITY VALIDATION                     │
│  • 7-Layer GPT-5 Verification                               │
│  • 5-Stage CFO Quality Gate                                 │
│  • Triple-Layer Number Validation                           │
│  • Business Rules Compliance Check                          │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              STAGE 5: STORAGE & INDEXING                     │
│  • Save to ai_insights table                                │
│  • Store evidence in evidence_references                    │
│  • Index for full-text search                               │
│  • Create audit trail                                       │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│                  INSIGHT READY FOR REVIEW                    │
│            (Sent to Insights Dashboard for approval)        │
└─────────────────────────────────────────────────────────────┘
```

---

## 📦 Core Services

### **1. Insight Generator**
**File**: `lib/services/insight-generator.ts`

**Purpose**: Main orchestrator for insight generation

**Key Methods**:

```typescript
async generateInsight(params: InsightGenerationParams): Promise<Insight> {
  // 1. Retrieve data
  const data = await this.retrieveData(params);
  
  // 2. Calculate baseline
  const baseline = await this.calculateBaseline(data);
  
  // 3. Calculate variance
  const variance = this.calculateVariance(baseline, data.current);
  
  // 4. Generate AI narrative
  const narrative = await this.generateNarrative(data, variance);
  
  // 5. Create evidence
  const evidence = await this.generateEvidence(data);
  
  // 6. Validate quality
  const validation = await this.validateInsight(narrative, evidence);
  
  // 7. Save to database
  return await this.saveInsight({
    ...narrative,
    baseline,
    variance,
    evidence,
    validation
  });
}
```

---

### **2. Baseline Calculator**
**File**: `lib/services/baseline-calculator.ts`

**Purpose**: Calculate consistent 2-year average baselines

**Baseline Rules**:

| Insight Type | Baseline Period | Formula |
|--------------|----------------|---------|
| Multi-year variance | 2-year average | (FY2022 + FY2023) / 2 |
| Single-year variance | Current FY only | FY2024 |
| Quarter comparison | Same quarter prior year | Q1 FY2024 vs Q1 FY2023 |
| Month-over-month | Previous month | Oct 2024 vs Sep 2024 |

**Example**:
```typescript
// Multi-year variance baseline
const baseline = await calculateBaseline({
  costGroup: 'Manufacturing Overhead',
  account: 'Professional Fees',
  fiscalYears: [2022, 2023]
});

// Result:
{
  baselineValue: 1200000,      // (1.1M + 1.3M) / 2
  baselinePeriod: 'FY2022-FY2023',
  transactionCount: 501,       // 234 + 267
  dataQuality: 'high',
  completeness: 1.0            // 100% complete data
}
```

---

### **3. Evidence Generator**
**File**: `lib/services/evidence-generator.ts`

**Purpose**: Generate comprehensive evidence tables for insights

**Evidence Types**:

#### **a. Baseline Calculation Table**
```sql
SELECT 
  fiscal_year_number as fiscal_year,
  hfm_cost_group,
  account,
  SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS NUMERIC)) as total_spend,
  COUNT(*) as transaction_count,
  COUNT(DISTINCT cost_center) as cost_center_count
FROM coupaspending
WHERE fiscal_year_number IN (2022, 2023)
  AND hfm_cost_group = 'Manufacturing Overhead'
  AND account = 'Professional Fees'
GROUP BY fiscal_year_number, hfm_cost_group, account
ORDER BY fiscal_year_number;
```

**Output**:
| Fiscal Year | Cost Group | Account | Total Spend | Transactions | Cost Centers |
|------------|------------|---------|-------------|--------------|--------------|
| 2022 | Manufacturing Overhead | Professional Fees | $1,100,000 | 234 | 8 |
| 2023 | Manufacturing Overhead | Professional Fees | $1,300,000 | 267 | 9 |
| **Average** | Manufacturing Overhead | Professional Fees | **$1,200,000** | **250.5** | **8.5** |

---

#### **b. Current Period Table**
```sql
SELECT 
  fiscal_year_number as fiscal_year,
  fiscal_quarter_number as quarter,
  SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS NUMERIC)) as total_spend,
  COUNT(*) as transaction_count
FROM coupaspending
WHERE fiscal_year_number = 2024
  AND hfm_cost_group = 'Manufacturing Overhead'
  AND account = 'Professional Fees'
GROUP BY fiscal_year_number, fiscal_quarter_number
ORDER BY fiscal_quarter_number;
```

**Output**:
| Fiscal Year | Quarter | Total Spend | Transactions |
|------------|---------|-------------|--------------|
| 2024 | Q1 | $350,000 | 78 |
| 2024 | Q2 | $380,000 | 82 |
| 2024 | Q3 | $420,000 | 85 |
| 2024 | Q4 | $450,000 | 87 |
| **2024 Total** | - | **$1,600,000** | **332** |

---

#### **c. Variance Table**
```typescript
{
  baseline: {
    value: 1200000,
    period: 'FY2022-FY2023',
    transactionCount: 501
  },
  current: {
    value: 1600000,
    period: 'FY2024',
    transactionCount: 332
  },
  variance: {
    amount: 400000,
    percent: 33.3,
    direction: 'increase',
    significance: 'high'  // >20% variance
  }
}
```

---

#### **d. Top Contributors Table**
```sql
SELECT 
  cost_center,
  SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS NUMERIC)) as total_spend,
  COUNT(*) as transaction_count
FROM coupaspending
WHERE fiscal_year_number = 2024
  AND hfm_cost_group = 'Manufacturing Overhead'
  AND account = 'Professional Fees'
GROUP BY cost_center
ORDER BY total_spend DESC
LIMIT 10;
```

**Output**:
| Cost Center | Total Spend | Transactions | % of Total |
|-------------|-------------|--------------|------------|
| Avl - Mfg Engineering | $450,000 | 95 | 28.1% |
| Avl - Quality | $320,000 | 68 | 20.0% |
| Avl - Maintenance | $280,000 | 61 | 17.5% |

---

### **4. AI Narrative Generation**

**File**: `lib/services/insight-generator.ts` (method: `generateNarrative`)

**LLM Prompt Template**:
```typescript
const prompt = `
You are a CFO analyzing financial data. Generate an insight narrative.

DATA:
Baseline (FY2022-FY2023): $${baseline.toLocaleString()}
Current (FY2024): $${current.toLocaleString()}
Variance: $${variance.toLocaleString()} (${variancePercent}%)

EVIDENCE:
${JSON.stringify(evidenceTables, null, 2)}

Generate a CFO-grade insight with:
1. EXECUTIVE SUMMARY (3-4 sentences)
   - Start with key finding
   - Include specific numbers and fiscal years
   - Cite evidence using [1], [2] notation
   
2. ROOT CAUSE ANALYSIS (3-5 bullet points)
   - Specific drivers of variance
   - Quantify each driver's contribution
   - Link to evidence
   
3. RECOMMENDATIONS (3 actionable items)
   - Specific, measurable actions
   - Timeline and ownership
   - Expected impact
   
4. ASSUMPTIONS & LIMITATIONS (2-3 items)
   - Data completeness
   - Methodology choices
   - Known gaps

TONE: Professional, concise, actionable
LANGUAGE: Business executive (not technical)
`;

const response = await generateText({
  model: gemini('gemini-2.0-flash-lite'),
  prompt,
  temperature: 0.3,  // Low temperature for consistency
  maxTokens: 2000
});
```

**Example Output**:
```markdown
## EXECUTIVE SUMMARY
Professional fees spending in Manufacturing Overhead increased by $400K 
(+33%) in FY2024 vs. the 2-year baseline of $1.2M [1]. This variance is 
primarily driven by increased consulting engagements ($250K) [2], new audit 
and compliance projects ($100K) [3], and M&A due diligence legal fees ($50K) [4].

## ROOT CAUSE
• **Consulting Spend +$250K**: Three new process improvement engagements 
  in Q3-Q4 with external firms (Avl - Mfg Engineering cost center) [2]
  
• **Audit & Compliance +$100K**: New SOX compliance requirements and 
  environmental audit projects (Avl - Quality cost center) [3]
  
• **Legal Fees +$50K**: M&A due diligence for potential acquisition 
  announced in Q4 (Corporate cost center) [4]

## RECOMMENDATIONS
1. **Consolidate consulting vendors** to negotiate volume discounts - 
   potential savings: $50K annually (CFO to lead by Q1 FY2025)
   
2. **In-source compliance activities** where feasible - hire 1 FTE 
   compliance analyst to reduce external spend (HR to recruit by Q2 FY2025)
   
3. **Budget $1.8M for FY2025** assuming continued growth trajectory and 
   one-time M&A costs (Finance to update forecast by Jan 2025)

## ASSUMPTIONS & LIMITATIONS
• Assumes all professional fees are properly coded to correct accounts
• Does not include accrued but not yet invoiced fees as of FY2024 end
• Baseline uses 2-year average (FY2022-FY2023) per company policy
```

---

### **5. GPT-5 Claim Verifier**
**File**: `lib/services/gpt5-claim-verifier.ts`

**Purpose**: 7-layer validation of AI-generated claims against evidence

**7 Validation Layers**:

```typescript
interface VerificationResult {
  layer1_numerical_accuracy: {
    passed: boolean;
    confidence: number;
    findings: string[];
  };
  layer2_evidence_support: {
    passed: boolean;
    coverage: number;  // 0-1 scale
    unsupported_claims: string[];
  };
  layer3_causation_logic: {
    passed: boolean;
    logical_gaps: string[];
  };
  layer4_completeness: {
    passed: boolean;
    missing_elements: string[];
  };
  layer5_consistency: {
    passed: boolean;
    contradictions: string[];
  };
  layer6_actionability: {
    passed: boolean;
    vague_recommendations: string[];
  };
  layer7_assumptions: {
    documented: boolean;
    undocumented_assumptions: string[];
  };
  overall_confidence: number;  // 0-1 scale
  overall_verdict: 'pass' | 'fail' | 'needs_review';
}
```

**Example Verification**:
```typescript
const verification = await gpt5Verifier.verify({
  insight: {
    claim: "Professional fees increased by $400K (+33%)",
    evidence: evidenceTables,
    methodology: "2-year baseline calculation"
  }
});

// Result:
{
  layer1_numerical_accuracy: {
    passed: true,
    confidence: 0.98,
    findings: [
      "Baseline: $1.2M calculated correctly as (1.1M + 1.3M)/2",
      "Current: $1.6M matches evidence table sum",
      "Variance: $400K = 1.6M - 1.2M ✓",
      "Percent: 33.3% = 400K / 1.2M ✓"
    ]
  },
  layer2_evidence_support: {
    passed: true,
    coverage: 1.0,
    unsupported_claims: []
  },
  layer3_causation_logic: {
    passed: true,
    logical_gaps: []
  },
  // ... (other layers)
  overall_confidence: 0.92,
  overall_verdict: 'pass'
}
```

---

### **6. Insight Quality Service**
**File**: `lib/services/insight-quality-service.ts`

**Purpose**: 5-stage CFO-grade quality gate

**5 Quality Stages**:

#### **Stage 1: Data Completeness**
```typescript
checks = {
  baseline_period_complete: true,  // No missing months
  current_period_complete: true,   // Full fiscal year
  transaction_count_sufficient: true,  // >= 10 transactions
  dimension_values_valid: true     // All dimensions exist in DB
}
```

#### **Stage 2: Calculation Accuracy**
```typescript
checks = {
  baseline_calculation_correct: true,  // Matches formula
  variance_calculation_correct: true,  // current - baseline
  percentage_calculation_correct: true, // (variance / baseline) * 100
  rounding_appropriate: true           // 2 decimal places
}
```

#### **Stage 3: Narrative Quality**
```typescript
checks = {
  executive_summary_present: true,
  executive_summary_actionable: true,  // Not just descriptive
  root_causes_specific: true,          // Not generic
  recommendations_measurable: true,    // Has timeline/metrics
  evidence_citations_present: true     // [1], [2] notation
}
```

#### **Stage 4: Evidence Traceability**
```typescript
checks = {
  all_claims_have_evidence: true,
  evidence_tables_complete: true,
  evidence_traceable_to_source: true,  // Can verify in DB
  no_orphan_evidence: true             // No unused evidence
}
```

#### **Stage 5: Business Context**
```typescript
checks = {
  assumptions_documented: true,
  limitations_acknowledged: true,
  confidence_score_appropriate: true,  // >= 0.75
  recommendations_realistic: true
}
```

**Quality Score Calculation**:
```typescript
const qualityScore = (
  dataCompletenessScore * 0.25 +
  calculationAccuracyScore * 0.25 +
  narrativeQualityScore * 0.20 +
  evidenceTraceabilityScore * 0.20 +
  businessContextScore * 0.10
);

// Pass threshold: >= 0.80
```

---

## 🔄 Insight Lifecycle

### **1. Creation**

```typescript
POST /api/insights/generate
Body: {
  "costGroup": "Manufacturing Overhead",
  "account": "Professional Fees",
  "baselinePeriod": "FY2022-FY2023",
  "currentPeriod": "FY2024"
}

Response: {
  "insightId": 42,
  "status": "draft",
  "confidenceScore": 0.92,
  "generatedAt": "2024-12-06T10:00:00Z"
}
```

---

### **2. Review & Approval**

```typescript
GET /api/insights/42

Response: {
  "id": 42,
  "title": "Manufacturing Overhead - Professional Fees Variance",
  "status": "draft",
  "baseline": {
    "value": 1200000,
    "period": "FY2022-FY2023"
  },
  "current": {
    "value": 1600000,
    "period": "FY2024"
  },
  "variance": {
    "amount": 400000,
    "percent": 33.3
  },
  "confidenceScore": 0.92,
  "validation": {
    "dataCompleteness": "pass",
    "calculationAccuracy": "pass",
    "narrativeQuality": "pass",
    "evidenceTraceability": "pass",
    "businessContext": "pass"
  }
}
```

---

### **3. Regeneration**

**Use Cases**:
- New data available
- Baseline period changed
- Methodology updated
- Quality issues found

```typescript
POST /api/insights/42/regenerate
Body: {
  "updateBaseline": true,
  "includeFY2024Q4": true,
  "regenerateEvidence": true
}

Response: {
  "insightId": 42,
  "regenerated": true,
  "changes": {
    "baselineValue": { old: 1200000, new: 1250000 },
    "currentValue": { old: 1600000, new: 1650000 },
    "varianceAmount": { old: 400000, new: 400000 }
  }
}
```

---

### **4. Archiving**

```typescript
POST /api/insights/42/archive
Body: {
  "reason": "Superseded by Insight #67",
  "archiveDate": "2024-12-31"
}
```

---

## 📊 Database Schema

### **ai_insights Table**

```sql
CREATE TABLE ai_insights (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  executive_summary TEXT NOT NULL,
  description TEXT,
  
  -- Metrics
  baseline_value NUMERIC(15,2),
  current_value NUMERIC(15,2),
  variance_amount NUMERIC(15,2),
  variance_percent NUMERIC(5,2),
  
  -- Classification
  hfm_cost_group VARCHAR(100),
  account VARCHAR(100),
  cost_center VARCHAR(100),
  fiscal_year INTEGER,
  
  -- Content
  root_cause TEXT,
  recommendations TEXT,
  assumptions TEXT,
  methodology TEXT,
  
  -- Evidence
  evidence_data JSONB,
  evidence_sql TEXT,
  
  -- Quality
  confidence_score NUMERIC(3,2),
  validation_results JSONB,
  
  -- Status
  status VARCHAR(20) DEFAULT 'draft',  -- draft, approved, rejected
  
  -- Audit
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by VARCHAR(100),
  approved_at TIMESTAMPTZ,
  approved_by VARCHAR(100),
  rejected_at TIMESTAMPTZ,
  rejected_by VARCHAR(100),
  rejection_reason TEXT,
  
  -- Indexes
  INDEX idx_status (status),
  INDEX idx_cost_group (hfm_cost_group),
  INDEX idx_confidence (confidence_score),
  INDEX idx_fiscal_year (fiscal_year)
);
```

---

### **evidence_references Table**

```sql
CREATE TABLE evidence_references (
  id SERIAL PRIMARY KEY,
  insight_id INTEGER REFERENCES ai_insights(id),
  table_name VARCHAR(100),
  evidence_type VARCHAR(50),  -- baseline, current, variance, breakdown
  evidence_data JSONB,
  sql_query TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 🔧 Configuration

### **Environment Variables**

```env
# Insight Generation
INSIGHT_BASELINE_YEARS=2              # Default: 2-year baseline
INSIGHT_CONFIDENCE_THRESHOLD=0.75     # Minimum confidence to approve
INSIGHT_MAX_VARIANCE_PERCENT=500      # Flag variances > 500% for review

# LLM Settings
INSIGHT_LLM_MODEL=gemini-2.0-flash-lite
INSIGHT_LLM_TEMPERATURE=0.3           # Low temp for consistency
INSIGHT_LLM_MAX_TOKENS=2000

# Validation
INSIGHT_GPT5_VERIFICATION=true        # Enable GPT-5 verification
INSIGHT_QUALITY_GATE_ENABLED=true     # Enable 5-stage quality gate

# Evidence
INSIGHT_MAX_EVIDENCE_TABLES=10
INSIGHT_EVIDENCE_MAX_ROWS=1000
```

---

## 🔍 API Endpoints

### **Generate Insight**
```typescript
POST /api/insights/generate
Body: InsightGenerationParams
Returns: Insight
```

### **Get Insight**
```typescript
GET /api/insights/:id
Returns: Insight
```

### **List Insights**
```typescript
GET /api/insights?status=approved&costGroup=Manufacturing
Returns: Insight[]
```

### **Approve Insight**
```typescript
POST /api/insights/:id/approve
Returns: { success: boolean, insight: Insight }
```

### **Reject Insight**
```typescript
POST /api/insights/:id/reject
Body: { reason: string }
Returns: { success: boolean }
```

### **Regenerate Insight**
```typescript
POST /api/insights/:id/regenerate
Body: RegenerationOptions
Returns: Insight
```

### **Get Evidence**
```typescript
GET /api/insights/:id/evidence
Returns: EvidenceTable[]
```

### **Export Evidence CSV**
```typescript
GET /api/insights/:id/evidence/export
Returns: CSV file
```

---

## 📈 Performance

### **Generation Time**:
- Simple insight (1 cost group, 1 account): 2-3 seconds
- Complex insight (multiple dimensions): 5-8 seconds
- Bulk generation (10 insights): 30-60 seconds

### **Optimization Strategies**:
1. **Parallel evidence generation** - Generate tables concurrently
2. **Pre-aggregated tables** - Use summary tables when possible
3. **Caching** - Cache baseline calculations
4. **Batch processing** - Generate multiple insights in one job

---

## 🚨 Error Handling

### **Common Errors**:

```typescript
class InsightGenerationError extends Error {
  constructor(
    public code: string,
    public message: string,
    public details?: any
  ) {
    super(message);
  }
}

// Error codes:
'INSUFFICIENT_DATA'       // Not enough transactions
'INVALID_BASELINE'        // Baseline period missing data
'VALIDATION_FAILED'       // Quality gate failed
'LLM_ERROR'              // AI service error
'DATABASE_ERROR'         // Query failed
```

### **Retry Logic**:

```typescript
const maxRetries = 3;
let attempt = 0;

while (attempt < maxRetries) {
  try {
    return await generateInsight(params);
  } catch (error) {
    if (error.code === 'LLM_ERROR' && attempt < maxRetries - 1) {
      attempt++;
      await sleep(1000 * attempt);  // Exponential backoff
      continue;
    }
    throw error;
  }
}
```

---

## 🔐 Security

### **Access Control**:
- Only authenticated users can generate insights
- Only approvers can approve/reject
- Only admins can delete
- All actions logged in audit trail

### **Data Privacy**:
- No PII in insights
- Aggregated data only
- Evidence tables sanitized
- Sensitive accounts flagged

---

## 📚 Key Files

| Service | File |
|---------|------|
| Main Generator | `lib/services/insight-generator.ts` |
| Baseline Calculator | `lib/services/baseline-calculator.ts` |
| Evidence Generator | `lib/services/evidence-generator.ts` |
| GPT-5 Verifier | `lib/services/gpt5-claim-verifier.ts` |
| Quality Service | `lib/services/insight-quality-service.ts` |
| Deep Dive Generator | `lib/services/deep-dive-comprehensive-generator.ts` |
| PDF Generator | `lib/services/insight-pdf-generator-v2.ts` |

---

**For user-facing documentation, see** `docs/INSIGHTS_PAGE.md`
