# FinSight Insights Page - User Guide

**Last Updated**: December 10, 2025

Complete documentation for the FinSight Insights dashboard, approval workflow, and evidence management.

---

## 🎯 Overview

The **Insights Page** is FinSight's central hub for managing AI-generated financial insights. It provides a comprehensive approval workflow, evidence validation, and CFO-grade quality control for all insights before they're shared with stakeholders.

**URL**: `/insights`

---

## 📊 Page Layout

```
┌──────────────────────────────────────────────────────────┐
│  INSIGHTS DASHBOARD                        [+ New Insight]│
├──────────────────────────────────────────────────────────┤
│                                                           │
│  ┌─ Filters ─────────────────────────────────────────┐  │
│  │  Status: [All ▼] [Approved] [Draft] [Rejected]    │  │
│  │  Cost Group: [All ▼] [Manufacturing] [R&D] [G&A]  │  │
│  │  Search: [________________]                 [🔍]  │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                           │
│  ┌─ Insight #42 ──────────────────────── [⭐ 0.92] ───┐  │
│  │  Manufacturing Overhead - Professional Fees         │  │
│  │  Variance                                           │  │
│  │  ──────────────────────────────────────────────────  │  │
│  │  Baseline: $1.2M → Current: $1.6M (+$400K, +33%)  │  │
│  │  Confidence: High (0.92)                           │  │
│  │  ──────────────────────────────────────────────────  │  │
│  │  [View Details] [Approve] [Reject] [Edit]         │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                           │
│  ┌─ Insight #41 ──────────────────────── [⭐ 0.88] ───┐  │
│  │  R&D Spending Increase in Q4 FY2024                │  │
│  │  ...                                               │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                           │
│  [Load More...]                           Page 1 of 8   │
└──────────────────────────────────────────────────────────┘
```

---

## 🔍 Key Features

### **1. Insight Card**

Each insight displays:
- **Title**: Descriptive name (e.g., "Manufacturing Overhead Variance")
- **Status Badge**: Draft (yellow), Approved (green), Rejected (red)
- **Confidence Score**: 0-1 scale (0.8+ = High confidence)
- **Key Metrics**:
  - Baseline value (2-year average)
  - Current value (FY2024)
  - Variance amount & percentage
- **Actions**: View Details, Approve, Reject, Edit

---

### **2. Filtering & Search**

#### **Filter by Status**:
- **All**: Show all insights
- **Approved**: Production-ready insights
- **Draft**: Pending review
- **Rejected**: Failed validation

#### **Filter by Cost Group**:
- Manufacturing Overhead
- R&D
- G&A (General & Administrative)
- Sales & Marketing
- Service

#### **Full-Text Search**:
Search across:
- Insight title
- Executive summary
- Description
- Methodology

**Example**:
```
Search: "professional fees"
Results: All insights mentioning professional services spending
```

---

### **3. Sorting Options**

- **Confidence Score** (high to low) - Default
- **Variance Amount** (largest first)
- **Date Created** (newest first)
- **Alphabetical** (A-Z)

---

## 📝 Insight Detail Page

**URL**: `/insights/[id]`

### **8-Section Layout**

```
┌──────────────────────────────────────────────────────────┐
│  Insight #42: Manufacturing Overhead - Professional Fees │
│  Variance                                                │
├──────────────────────────────────────────────────────────┤
│  [1] EXECUTIVE SUMMARY                                   │
│  ──────────────────────────────────────────────────────  │
│  Professional fees spending in Manufacturing Overhead    │
│  increased by $400K (+33%) in FY2024 vs. 2-year baseline│
│  of $1.2M. This variance is primarily driven by...      │
│                                                          │
│  [2] VARIANCE ANALYSIS                                   │
│  ──────────────────────────────────────────────────────  │
│  Baseline Period: FY2022-FY2023 (2-year average)        │
│  Baseline Value: $1,200,000                             │
│  Current Period: FY2024                                 │
│  Current Value: $1,600,000                              │
│  Variance: +$400,000 (+33.3%)                           │
│                                                          │
│  [3] ROOT CAUSE                                          │
│  ──────────────────────────────────────────────────────  │
│  Primary drivers of the $400K increase:                 │
│  1. Increased consulting spend (+$250K) [1]             │
│  2. New audit & compliance projects (+$100K) [2]        │
│  3. Legal fees for M&A due diligence (+$50K) [3]        │
│                                                          │
│  [4] EVIDENCE                                            │
│  ──────────────────────────────────────────────────────  │
│  [View Evidence Tables] [Export CSV] [Download PDF]     │
│                                                          │
│  [5] METHODOLOGY                                         │
│  ──────────────────────────────────────────────────────  │
│  Data Sources: coupaspending (FY2022-FY2024)            │
│  Baseline Calculation: 2-year average (FY2022+FY2023)/2│
│  Filters: hfm_cost_group='Manufacturing Overhead',      │
│           account='Professional Fees'                   │
│  Validation: 3-layer number validation passed           │
│                                                          │
│  [6] RECOMMENDATIONS                                     │
│  ──────────────────────────────────────────────────────  │
│  1. Review consulting contracts for cost optimization   │
│  2. Consolidate legal vendors to reduce fees            │
│  3. Budget $1.8M for FY2025 assuming continued growth   │
│                                                          │
│  [7] ASSUMPTIONS & LIMITATIONS                           │
│  ──────────────────────────────────────────────────────  │
│  • Assumes all professional fees properly coded         │
│  • Does not include accrued but not yet invoiced fees   │
│  • Baseline uses 2-year average, not 3-year            │
│                                                          │
│  [8] VALIDATION SUMMARY                                  │
│  ──────────────────────────────────────────────────────  │
│  ✅ Data Completeness: 100% (no missing transactions)   │
│  ✅ Number Validation: Passed (3 layers)                │
│  ✅ Business Rules: Passed (5/5 checks)                 │
│  ✅ GPT-5 Verification: High Confidence (0.92)          │
│  ✅ CFO Approval: Pending                               │
│                                                          │
│  Confidence Score: 0.92 (High)                          │
│                                                          │
│  [Approve Insight] [Reject Insight] [Request Changes]   │
└──────────────────────────────────────────────────────────┘
```

---

## 📊 Evidence Viewer

**URL**: `/insights/[id]/evidence`

### **Interactive Evidence Tables**

```
┌──────────────────────────────────────────────────────────┐
│  Evidence for Insight #42                                │
├──────────────────────────────────────────────────────────┤
│  Filters: [FY2024 ▼] [All Accounts ▼]      [Export CSV] │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Table 1: Baseline Calculation (FY2022-FY2023)          │
│  ┌──────┬────────────────────┬──────────┬───────────┐  │
│  │ Year │ Account            │ Spend    │ Trans     │  │
│  ├──────┼────────────────────┼──────────┼───────────┤  │
│  │ 2022 │ Professional Fees  │ $1.1M    │ 234       │  │
│  │ 2023 │ Professional Fees  │ $1.3M    │ 267       │  │
│  │ AVG  │ Professional Fees  │ $1.2M    │ 250.5     │  │
│  └──────┴────────────────────┴──────────┴───────────┘  │
│                                                          │
│  Table 2: Current Period (FY2024)                       │
│  ┌──────┬────────────────────┬──────────┬───────────┐  │
│  │ Year │ Account            │ Spend    │ Trans     │  │
│  ├──────┼────────────────────┼──────────┼───────────┤  │
│  │ 2024 │ Professional Fees  │ $1.6M    │ 312       │  │
│  │ Var  │ vs. Baseline       │ +$400K   │ +62       │  │
│  │ Var% │ vs. Baseline       │ +33.3%   │ +24.7%    │  │
│  └──────┴────────────────────┴──────────┴───────────┘  │
│                                                          │
│  Table 3: Detailed Breakdown by Quarter                 │
│  ┌──────┬──────────┬──────────┬──────────┬──────────┐  │
│  │ Qtr  │ Q1       │ Q2       │ Q3       │ Q4       │  │
│  ├──────┼──────────┼──────────┼──────────┼──────────┤  │
│  │ 2024 │ $350K    │ $380K    │ $420K    │ $450K    │  │
│  │ Base │ $280K    │ $290K    │ $310K    │ $320K    │  │
│  │ Var  │ +$70K    │ +$90K    │ +$110K   │ +$130K   │  │
│  └──────┴──────────┴──────────┴──────────┴──────────┘  │
│                                                          │
│  [← Back to Insight] [Download Evidence PDF]            │
└──────────────────────────────────────────────────────────┘
```

---

## ✅ Approval Workflow

### **Workflow States**

```
┌─────────┐     ┌────────┐     ┌──────────┐     ┌──────────┐
│  DRAFT  │────▶│ REVIEW │────▶│ APPROVED │     │ REJECTED │
└─────────┘     └────────┘     └──────────┘     └──────────┘
                    │                                 ▲
                    └─────────────────────────────────┘
```

### **1. Draft State**

**Characteristics**:
- Newly generated insight
- Not visible to end users
- Can be edited freely
- No quality gates applied yet

**Actions Available**:
- Edit insight
- Run validation
- Request review
- Delete

---

### **2. Review State**

**Validation Checks**:

#### **a. Data Completeness**
```typescript
✅ Check: All required fields populated
✅ Check: Evidence tables have data
✅ Check: No missing fiscal years
✅ Check: Transaction count > 0
```

#### **b. Number Validation (3 Layers)**

**Layer 1: SQL Aggregation**
```sql
SELECT 
  SUM(amount) as total,
  COUNT(*) as count,
  MIN(amount) as min_amount,
  MAX(amount) as max_amount
FROM coupaspending
WHERE hfm_cost_group = 'Manufacturing Overhead'
  AND account = 'Professional Fees'
  AND fiscal_year_number IN (2022, 2023, 2024);
```

**Layer 2: Application Validation**
```typescript
if (baseline.total < 0) 
  throw new ValidationError('Negative baseline');

if (current.total === 0) 
  throw new ValidationError('Zero current value');

if (variance.percent > 500) 
  throw new ValidationError('Unrealistic variance');
```

**Layer 3: LLM Verification (GPT-5)**
```typescript
const verification = await gpt5Verifier.verify({
  claim: "Professional fees increased by $400K",
  evidence: evidenceTables,
  methodology: calculationMethod
});

if (verification.confidence < 0.8) {
  flagForManualReview();
}
```

#### **c. Business Rules Validation**

```typescript
const rules = [
  {
    name: 'Baseline Period Consistency',
    check: baseline uses same period length as policy (2 years)
  },
  {
    name: 'Current Period Completeness',
    check: current period is complete fiscal year
  },
  {
    name: 'Variance Calculation Accuracy',
    check: variance = current - baseline (verified)
  },
  {
    name: 'Evidence Traceability',
    check: all numbers traceable to source transactions
  },
  {
    name: 'Confidence Score Threshold',
    check: confidence >= 0.75
  }
];
```

#### **d. CFO-Grade Quality Gate**

**Criteria**:
- ✅ Executive summary is actionable (not just descriptive)
- ✅ Root causes are specific (not generic)
- ✅ Recommendations are measurable
- ✅ Assumptions are documented
- ✅ Limitations are acknowledged
- ✅ Evidence supports all claims

---

### **3. Approved State**

**Characteristics**:
- Passed all validation checks
- Visible to all users
- Immutable (cannot edit)
- Searchable in Insight Mode
- Exportable to PDF/CSV

**Actions Available**:
- View only
- Export
- Share
- Archive (if needed)

---

### **4. Rejected State**

**Reasons for Rejection**:
- Failed validation checks
- Duplicate insight
- Low confidence score (<0.75)
- Insufficient evidence
- Data quality issues
- Manual CFO rejection

**Actions Available**:
- View rejection reason
- Regenerate with corrected data
- Delete

---

## 🔧 Insight Actions

### **1. Approve Insight**

```typescript
// Button: "Approve Insight"

POST /api/insights/[id]/approve

Response:
{
  "success": true,
  "insight": {
    "id": 42,
    "status": "approved",
    "approved_by": "user@company.com",
    "approved_at": "2024-12-06T10:30:00Z"
  }
}
```

**Requirements**:
- All validation checks passed
- User has approval permissions
- Insight not already approved

---

### **2. Reject Insight**

```typescript
// Button: "Reject Insight"

POST /api/insights/[id]/reject
Body: {
  "reason": "Insufficient evidence for Q4 spike",
  "details": "Need breakdown of Q4 transactions"
}

Response:
{
  "success": true,
  "insight": {
    "id": 42,
    "status": "rejected",
    "rejection_reason": "...",
    "rejected_by": "cfo@company.com",
    "rejected_at": "2024-12-06T10:35:00Z"
  }
}
```

---

### **3. Edit Insight**

**Available for**: Draft and Review states only

**Editable Fields**:
- Title
- Executive summary
- Description
- Root cause analysis
- Recommendations
- Assumptions

**Read-Only Fields**:
- Baseline value (recalculate instead)
- Current value (recalculate instead)
- Variance (auto-calculated)
- Evidence data (regenerate instead)

---

### **4. Regenerate Insight**

```typescript
// Button: "Regenerate"

POST /api/insights/[id]/regenerate
Body: {
  "updateBaseline": true,
  "includeFY2024Q4": true
}

Response:
{
  "success": true,
  "insight": {
    "id": 42,
    "baseline_value": 1250000,  // Updated
    "current_value": 1650000,   // Updated
    "variance_amount": 400000,
    "regenerated_at": "2024-12-06T10:40:00Z"
  }
}
```

**Use Cases**:
- New data available
- Baseline period changed
- Methodology updated
- Rejected insight needs fixes

---

## 📤 Export Options

### **1. PDF Export**

**One-Page Summary** (B&W):
- Executive summary
- Key metrics
- Variance chart
- Evidence summary

**Full Report**:
- All 8 sections
- All evidence tables
- Charts & visualizations
- CFO signature block

```typescript
// Download one-pager
GET /api/insights/[id]/export/pdf?format=onepage

// Download full report
GET /api/insights/[id]/export/pdf?format=full
```

---

### **2. CSV Export**

**Evidence Data**:
```csv
fiscal_year,account,hfm_cost_group,cost_center,amount,transaction_count
2022,Professional Fees,Manufacturing Overhead,Avl - Mfg Engineering,$550000,117
2023,Professional Fees,Manufacturing Overhead,Avl - Mfg Engineering,$650000,150
2024,Professional Fees,Manufacturing Overhead,Avl - Mfg Engineering,$800000,156
```

```typescript
GET /api/insights/[id]/evidence/export/csv
```

---

### **3. Email Share**

```typescript
POST /api/insights/[id]/share
Body: {
  "recipients": ["cfo@company.com", "controller@company.com"],
  "format": "pdf",
  "includeEvidence": true,
  "message": "Please review Q4 variance"
}
```

**Email Contains**:
- Insight summary
- PDF attachment
- Link to view in FinSight
- Evidence CSV (optional)

---

## 🔔 Notifications

### **Notification Types**:

1. **Insight Ready for Review**
   - Triggers: New insight generated
   - Recipients: Approvers

2. **Insight Approved**
   - Triggers: Approval action
   - Recipients: Insight creator, stakeholders

3. **Insight Rejected**
   - Triggers: Rejection action
   - Recipients: Insight creator

4. **Evidence Updated**
   - Triggers: Regeneration with new data
   - Recipients: Users following insight

5. **Confidence Score Changed**
   - Triggers: Recalculation drops score
   - Recipients: Approvers

---

## 🎨 UI Components

### **Key React Components**:

| Component | File | Purpose |
|-----------|------|---------|
| `InsightsList` | `components/insights-list.tsx` | Main dashboard list |
| `InsightCard` | `components/insight-card.tsx` | Individual insight card |
| `InsightDetail` | `components/insight-detail.tsx` | Full insight view |
| `EvidenceTable` | `components/evidence-table.tsx` | Evidence data display |
| `ApprovalButtons` | `components/approval-buttons.tsx` | Approve/Reject actions |
| `ValidationStatus` | `components/validation-status.tsx` | Validation check display |
| `DeepDiveModal` | `components/deep-dive-modal.tsx` | 8-section comprehensive report |

---

## 🔐 Permissions

### **Role-Based Access**:

| Role | View | Approve | Reject | Edit | Delete |
|------|------|---------|--------|------|--------|
| **Viewer** | ✅ Approved only | ❌ | ❌ | ❌ | ❌ |
| **Analyst** | ✅ All | ❌ | ❌ | ✅ Own | ❌ |
| **Approver** | ✅ All | ✅ | ✅ | ✅ Own | ❌ |
| **Admin** | ✅ All | ✅ | ✅ | ✅ All | ✅ All |

---

## 📊 Metrics Dashboard

**URL**: `/insights/metrics`

**Key Metrics**:
- Total Insights Generated: 142
- Approved: 89 (62.7%)
- Rejected: 23 (16.2%)
- Draft: 30 (21.1%)
- Average Confidence Score: 0.86
- Average Approval Time: 2.3 days

---

## 🔍 Search & Discovery

### **Global Search**:
Search across all insights by:
- Title keywords
- Cost group
- Account name
- Fiscal year
- Variance range

### **Related Insights**:
System automatically suggests related insights based on:
- Similar cost groups
- Related accounts
- Similar variance patterns
- Time period overlap

---

## ✅ Best Practices

1. **Review Draft Insights Daily**: Catch issues early
2. **Validate Evidence Before Approving**: Spot-check transactions
3. **Document Rejection Reasons**: Help improve quality
4. **Use Confidence Scores as Guide**: <0.75 needs extra scrutiny
5. **Export Evidence for Audits**: Maintain traceability
6. **Share Approved Insights Promptly**: Keep stakeholders informed

---

**For technical implementation details, see** `docs/INSIGHTS_SERVICE.md`
