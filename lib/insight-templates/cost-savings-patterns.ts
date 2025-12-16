/**
 * Cost Savings Pattern Library
 * Templates for identifying and quantifying obvious cost savings opportunities
 * 
 * Each template includes:
 * - Pattern detection logic (SQL query to identify opportunities)
 * - Savings calculation formula
 * - Evidence requirements
 * - Risk factors and assumptions
 * - Recommendation template
 */

import { Database } from '../database';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface SavingsPattern {
  id: string;
  name: string;
  description: string;
  tier: 'immediate' | 'strategic' | 'transformational'; // Tier 1, 2, 3
  expectedSavingsRange: { min: number; max: number }; // % range
  timeToImplement: string; // e.g., "0-3 months"
  detectPattern: (filters?: any) => Promise<SavingsOpportunity[]>;
  calculateSavings: (opportunity: SavingsOpportunity) => SavingsCalculation;
  generateRecommendation: (opportunity: SavingsOpportunity, savings: SavingsCalculation) => string;
}

export interface SavingsOpportunity {
  patternId: string;
  title: string;
  baseline: number;
  currentSpend: number;
  entities: {
    suppliers?: string[];
    commodities?: string[];
    glAccounts?: string[];
    costCenters?: string[];
    hfmEntities?: string[];
  };
  timeframe: string;
  evidence: any[];
  sqlQuery: string;
}

export interface SavingsCalculation {
  baselineAmount: number;
  savingsAmount: number;
  savingsPercentage: number;
  formula: string;
  assumptions: string[];
  riskFactors: string[];
  timeframe: 'annual' | 'quarterly' | 'one-time';
  confidence: number; // 0-1
}

// ============================================================================
// TIER 1: IMMEDIATE WINS (0-3 months, >$50K each)
// ============================================================================

/**
 * Pattern 1: Duplicate Payments / Invoice Errors
 * Typical recovery: 0.5-2% of total spend
 */
export const duplicatePaymentPattern: SavingsPattern = {
  id: 'duplicate_payments',
  name: 'Duplicate Payments & Invoice Errors',
  description: 'Identify duplicate or erroneous payments for recovery',
  tier: 'immediate',
  expectedSavingsRange: { min: 0.5, max: 2.0 },
  timeToImplement: '0-3 months',
  
  detectPattern: async (filters = {}) => {
    const sqlQuery = `
      WITH duplicates AS (
        SELECT 
          reference,
          account as supplier,
          amount,
          fiscal_day,
          COUNT(*) as duplicate_count,
          SUM(amount) as total_duplicate_amount,
          ARRAY_AGG(id) as transaction_ids
        FROM coupaspending
        WHERE fiscal_year_number >= 2024
          AND reference IS NOT NULL
          AND amount > 0
        GROUP BY reference, account, amount, fiscal_day
        HAVING COUNT(*) > 1
      )
      SELECT 
        d.*,
        (d.duplicate_count - 1) * d.amount as recoverable_amount
      FROM duplicates d
      WHERE (d.duplicate_count - 1) * d.amount > 1000
      ORDER BY recoverable_amount DESC
      LIMIT 50
    `;
    
    const result = await Database.query(sqlQuery);

    return result.rows.map(row => ({
      patternId: 'duplicate_payments',
      title: `Duplicate Payment Recovery: ${row.supplier}`,
      baseline: parseFloat(row.recoverable_amount), // FIXED: Use recoverable_amount, not total_duplicate_amount
      currentSpend: parseFloat(row.total_duplicate_amount),
      entities: {
        suppliers: [row.supplier]
      },
      timeframe: 'One-time recovery',
      evidence: [row],
      sqlQuery // FIXED: Store actual SQL query text, not result.command
    }));
  },
  
  calculateSavings: (opportunity) => {
    const recoveryRate = 0.75; // Conservative 75% recovery rate
    const savingsAmount = opportunity.baseline * recoveryRate; // Now correctly calculates on recoverable amount only
    
    return {
      baselineAmount: opportunity.baseline, // This is now the recoverable_amount
      savingsAmount,
      savingsPercentage: recoveryRate * 100,
      formula: `Recoverable Amount ($${opportunity.baseline.toLocaleString()}) × Recovery Rate (75%) = $${savingsAmount.toLocaleString()}`,
      assumptions: [
        '75% recovery rate based on historical AP audit results',
        'Recoverable amount = (duplicate_count - 1) × transaction_amount',
        'Excludes first occurrence (keeps one legitimate payment)'
      ],
      riskFactors: [
        'Some duplicates may be legitimate business transactions',
        'Vendor relationship management required for recovery',
        'Legal review may be needed for aged duplicates'
      ],
      timeframe: 'one-time',
      confidence: 0.80
    };
  },
  
  generateRecommendation: (opportunity, savings) => {
    return `
**Strategic Recommendations:**

1. Conduct comprehensive AP audit to validate ${opportunity.evidence.length} flagged duplicate payments and exclude legitimate installment transactions
2. Engage vendor management team to issue credit memos for confirmed duplicates totaling $${savings.savingsAmount.toLocaleString()}
3. Implement automated duplicate detection rules in the AP system to prevent future occurrences
4. Establish monthly reconciliation process between invoice registry and payment ledger
5. Track recovery progress through cash reconciliation with target of $${savings.savingsAmount.toLocaleString()} confirmed recovery
    `.trim();
  }
};

/**
 * Pattern 2: Supplier Consolidation (Same Commodity)
 * Savings: 5-15% volume discount (Research-backed 2024)
 */
export const supplierConsolidationPattern: SavingsPattern = {
  id: 'supplier_consolidation',
  name: 'Supplier Consolidation Opportunity',
  description: 'Consolidate fragmented spend across multiple suppliers',
  tier: 'immediate',
  expectedSavingsRange: { min: 5.0, max: 15.0 },
  timeToImplement: '0-3 months',
  
  detectPattern: async (filters = {}) => {
    const sqlQuery = `
      WITH commodity_suppliers AS (
        SELECT 
          baan_commodity,
          COUNT(DISTINCT baan_supplier) as supplier_count,
          SUM(baan_reporting_total) as total_spend,
          ARRAY_AGG(DISTINCT baan_supplier ORDER BY baan_supplier) as suppliers
        FROM procurement_to_pay
        WHERE baan_year = 2024
          AND baan_commodity IS NOT NULL
        GROUP BY baan_commodity
        HAVING COUNT(DISTINCT baan_supplier) >= 3
          AND SUM(baan_reporting_total) > 500000
      )
      SELECT 
        cs.*,
        cs.total_spend * 0.06 as estimated_savings
      FROM commodity_suppliers cs
      ORDER BY estimated_savings DESC
      LIMIT 20
    `;
    
    const result = await Database.query(sqlQuery);

    return result.rows.map(row => ({
      patternId: 'supplier_consolidation',
      title: `Consolidate ${row.baan_commodity} Suppliers (${row.supplier_count} → 2)`,
      baseline: parseFloat(row.total_spend),
      currentSpend: parseFloat(row.total_spend),
      entities: {
        commodities: [row.baan_commodity],
        suppliers: row.suppliers
      },
      timeframe: 'Annual',
      evidence: [row],
      sqlQuery
    }));
  },
  
  calculateSavings: (opportunity) => {
    // Research-backed range: 5-15% for supplier consolidation
    const minRate = 0.05;
    const maxRate = 0.15;
    const savingsMin = opportunity.baseline * minRate;
    const savingsMax = opportunity.baseline * maxRate;
    
    return {
      baselineAmount: opportunity.baseline,
      savingsAmount: savingsMax, // Use max for priority ranking
      savingsPercentage: maxRate * 100,
      formula: `Current Spend ($${opportunity.baseline.toLocaleString()}) × Consolidation Rate (5-15%) = $${savingsMin.toLocaleString()}-$${savingsMax.toLocaleString()}`,
      assumptions: [
        '5-15% volume discount range (Industry Research 2024 for consolidated $500K+ contracts)',
        'Assumes 2 strategic suppliers vs current fragmentation',
        'Higher savings (10-15%) achievable with multi-year contracts and volume commitments',
        'Lower range (5-8%) for shorter-term agreements'
      ],
      riskFactors: [
        'Supplier diversity reduction may increase supply chain risk',
        'Service quality must be maintained during transition',
        'Existing contract termination costs not included'
      ],
      timeframe: 'annual',
      confidence: 0.75
    };
  },
  
  generateRecommendation: (opportunity, savings) => {
    const suppliers = opportunity.entities.suppliers || [];
    const commodity = opportunity.entities.commodities?.[0] || 'commodity';
    
    return `
**Strategic Recommendations:**

1. Issue competitive RFP for ${commodity} category with $${opportunity.baseline.toLocaleString()} annual volume commitment to attract aggressive pricing
2. Consolidate from ${suppliers.length} current suppliers (${suppliers.slice(0, 3).join(', ')}${suppliers.length > 3 ? ` + ${suppliers.length - 3} more` : ''}) to 2 strategic partners with 70/30 volume split
3. Negotiate minimum 6% discount versus current weighted average rate with performance-based SLAs
4. Establish transition support requirements and supplier performance monitoring framework
5. Target $${savings.savingsAmount.toLocaleString()} annual savings validated through spend variance reporting
    `.trim();
  }
};

/**
 * Pattern 3: Payment Terms Optimization
 * Savings: 1-2% early payment discount (Research-backed 2024)
 */
export const paymentTermsPattern: SavingsPattern = {
  id: 'payment_terms',
  name: 'Payment Terms Optimization',
  description: 'Negotiate better payment terms for high-volume suppliers',
  tier: 'immediate',
  expectedSavingsRange: { min: 1.0, max: 2.0 },
  timeToImplement: '0-3 months',
  
  detectPattern: async (filters = {}) => {
    const sqlQuery = `
      SELECT 
        baan_supplier,
        SUM(baan_reporting_total) as annual_spend,
        COUNT(*) as transaction_count,
        AVG(CURRENT_DATE - invoice_created_date) as avg_payment_days
      FROM procurement_to_pay
      WHERE baan_year = 2024
        AND baan_supplier IS NOT NULL
      GROUP BY baan_supplier
      HAVING SUM(baan_reporting_total) > 500000
      ORDER BY annual_spend DESC
      LIMIT 30
    `;
    
    const result = await Database.query(sqlQuery);

    return result.rows.map(row => ({
      patternId: 'payment_terms',
      title: `Payment Terms Optimization: ${row.baan_supplier}`,
      baseline: parseFloat(row.annual_spend),
      currentSpend: parseFloat(row.annual_spend),
      entities: {
        suppliers: [row.baan_supplier]
      },
      timeframe: 'Annual',
      evidence: [row],
      sqlQuery
    }));
  },
  
  calculateSavings: (opportunity) => {
    // Research-backed range: 1-2% for early payment discounts
    const minRate = 0.01;
    const maxRate = 0.02;
    const savingsMin = opportunity.baseline * minRate;
    const savingsMax = opportunity.baseline * maxRate;
    
    return {
      baselineAmount: opportunity.baseline,
      savingsAmount: savingsMax, // Use max for priority ranking
      savingsPercentage: maxRate * 100,
      formula: `Annual Spend ($${opportunity.baseline.toLocaleString()}) × Early Payment Discount (1-2%) = $${savingsMin.toLocaleString()}-$${savingsMax.toLocaleString()}`,
      assumptions: [
        '1-2% discount range for early payment (Industry Research 2024)',
        'Typical: 2% for Net 10, 1.5% for Net 15, vs Net 30 baseline',
        'Assumes sufficient cash position to support accelerated payments',
        'Based on supplier willingness to offer early payment incentives'
      ],
      riskFactors: [
        'Cash flow impact: Earlier outflows may affect working capital',
        'Discount must exceed company\'s cost of capital (WACC)',
        'Supplier may not accept new terms without negotiation'
      ],
      timeframe: 'annual',
      confidence: 0.70
    };
  },
  
  generateRecommendation: (opportunity, savings) => {
    const supplier = opportunity.entities.suppliers?.[0] || 'Supplier';
    
    return `
**Strategic Recommendations:**

1. Analyze current payment terms with ${supplier} and model cash flow impact of accelerated payment against $${opportunity.baseline.toLocaleString()} annual spend
2. Propose Net 15 terms with 2% early payment discount, ensuring discount rate exceeds company WACC
3. Pilot accelerated payment program with highest-value invoices before full implementation
4. Implement AP discount tracking system to capture and report realized savings
5. Target $${savings.savingsAmount.toLocaleString()} annual benefit through structured early payment optimization
    `.trim();
  }
};

/**
 * Pattern 4: Contract Renewals Without Negotiation
 * Savings: 10-15% through competitive bidding
 */
export const contractRenewalPattern: SavingsPattern = {
  id: 'contract_renewal',
  name: 'Stale Contract Re-Negotiation',
  description: 'Re-compete contracts auto-renewed without RFP',
  tier: 'immediate',
  expectedSavingsRange: { min: 10.0, max: 15.0 },
  timeToImplement: '0-3 months',
  
  detectPattern: async (filters = {}) => {
    // Note: This requires contract metadata not currently in database
    // Placeholder logic - in practice, would query contract management system
    const sqlQuery = `
      SELECT 
        baan_supplier,
        SUM(baan_reporting_total) as annual_spend,
        COUNT(DISTINCT baan_year) as years_active
      FROM procurement_to_pay
      WHERE baan_year >= 2022
        AND baan_supplier IS NOT NULL
      GROUP BY baan_supplier
      HAVING SUM(baan_reporting_total) > 250000
        AND COUNT(DISTINCT baan_year) >= 3
      ORDER BY annual_spend DESC
      LIMIT 20
    `;
    
    const result = await Database.query(sqlQuery);

    return result.rows.map(row => ({
      patternId: 'contract_renewal',
      title: `Re-compete ${row.baan_supplier} Contract (${row.years_active}+ years)`,
      baseline: parseFloat(row.annual_spend),
      currentSpend: parseFloat(row.annual_spend),
      entities: {
        suppliers: [row.baan_supplier]
      },
      timeframe: 'Annual',
      evidence: [row],
      sqlQuery
    }));
  },
  
  calculateSavings: (opportunity) => {
    const competitiveSavings = 0.12; // Conservative 12% (mid-range of 10-15%)
    const savingsAmount = opportunity.baseline * competitiveSavings;
    
    return {
      baselineAmount: opportunity.baseline,
      savingsAmount,
      savingsPercentage: competitiveSavings * 100,
      formula: `Current Contract Value ($${opportunity.baseline.toLocaleString()}) × Competitive Savings (12%) = $${savingsAmount.toLocaleString()}`,
      assumptions: [
        '12% savings via competitive RFP (McKinsey procurement benchmark)',
        'Assumes 3+ qualified bidders available',
        'Market pricing improved since original contract (2+ years ago)'
      ],
      riskFactors: [
        'Transition costs and service disruption during vendor change',
        'Incumbent may match competitive pricing (reducing actual savings)',
        'Internal stakeholder resistance to supplier change'
      ],
      timeframe: 'annual',
      confidence: 0.65
    };
  },
  
  generateRecommendation: (opportunity, savings) => {
    const supplier = opportunity.entities.suppliers?.[0] || 'Supplier';
    
    return `
**Strategic Recommendations:**

1. Review current ${supplier} contract terms and benchmark against market rates to establish negotiation baseline
2. Identify 3-5 qualified alternative suppliers and issue comprehensive RFP with detailed scope and evaluation criteria
3. Include incumbent supplier in competitive process while negotiating target of 12% reduction versus current pricing
4. Develop transition plan with defined milestones and service continuity requirements if changing suppliers
5. Target $${savings.savingsAmount.toLocaleString()} annual savings validated through new contract versus baseline comparison
    `.trim();
  }
};

// ============================================================================
// TIER 2: STRATEGIC WINS (3-6 months, >$100K each)
// ============================================================================

/**
 * Pattern 5: GL Account Variance Anomalies
 * Savings: 10-30% of variance recoverable
 */
export const glVariancePattern: SavingsPattern = {
  id: 'gl_variance',
  name: 'GL Account Variance Analysis',
  description: 'Investigate unusual YoY variance for recoverable errors',
  tier: 'strategic',
  expectedSavingsRange: { min: 10.0, max: 30.0 },
  timeToImplement: '3-6 months',
  
  detectPattern: async (filters = {}) => {
    const sqlQuery = `
      WITH current_year AS (
        SELECT 
          account_code,
          SUM(amount) as cy_spend
        FROM coupaspending
        WHERE fiscal_year_number = 2024
        GROUP BY account_code
      ),
      prior_year AS (
        SELECT 
          account_code,
          SUM(amount) as py_spend
        FROM coupaspending
        WHERE fiscal_year_number = 2023
        GROUP BY account_code
      )
      SELECT 
        cy.account_code,
        cy.cy_spend,
        py.py_spend,
        cy.cy_spend - py.py_spend as variance_amount,
        ((cy.cy_spend - py.py_spend) / NULLIF(py.py_spend, 0) * 100) as variance_pct
      FROM current_year cy
      LEFT JOIN prior_year py ON cy.account_code = py.account_code
      WHERE cy.cy_spend > 100000
        AND ABS((cy.cy_spend - py.py_spend) / NULLIF(py.py_spend, 0)) > 0.20
      ORDER BY ABS(cy.cy_spend - py.py_spend) DESC
      LIMIT 20
    `;
    
    const result = await Database.query(sqlQuery);

    return result.rows.map(row => ({
      patternId: 'gl_variance',
      title: `GL Account ${row.account_code} Variance Investigation`,
      baseline: parseFloat(row.variance_amount),
      currentSpend: parseFloat(row.cy_spend),
      entities: {
        glAccounts: [row.account_code]
      },
      timeframe: 'One-time recovery',
      evidence: [row],
      sqlQuery
    }));
  },
  
  calculateSavings: (opportunity) => {
    const recoverableRate = 0.20; // Conservative 20% of variance recoverable
    const savingsAmount = Math.abs(opportunity.baseline) * recoverableRate;
    
    return {
      baselineAmount: Math.abs(opportunity.baseline),
      savingsAmount,
      savingsPercentage: recoverableRate * 100,
      formula: `Variance Amount ($${Math.abs(opportunity.baseline).toLocaleString()}) × Recoverable Rate (20%) = $${savingsAmount.toLocaleString()}`,
      assumptions: [
        '20% of variance due to errors or one-time charges (historical audit rate)',
        'Based on invoice audit, duplicate detection, and GL reclass analysis',
        'Excludes legitimate business growth or decline'
      ],
      riskFactors: [
        'Variance may be legitimate business change (new equipment, staffing)',
        'Audit effort required: 40-60 hours finance team time',
        'Recovery timeline: 3-6 months for vendor credits'
      ],
      timeframe: 'one-time',
      confidence: 0.60
    };
  },
  
  generateRecommendation: (opportunity, savings) => {
    const glAccount = opportunity.entities.glAccounts?.[0] || 'GL Account';
    
    return `
**Strategic Recommendations:**

1. Extract and analyze top 50 transactions driving the $${Math.abs(opportunity.baseline).toLocaleString()} variance in ${glAccount}
2. Categorize variance root causes into pricing changes, volume shifts, billing errors, and new vendor activity
3. Quantify recoverable amounts from duplicates, billing errors, and incorrect GL coding
4. Process vendor credits and GL reclassifications for confirmed errors and mispostings
5. Target $${savings.savingsAmount.toLocaleString()} recovery confirmed through GL reconciliation process
    `.trim();
  }
};

// ============================================================================
// PATTERN REGISTRY
// ============================================================================

export const savingsPatterns: Record<string, SavingsPattern> = {
  duplicate_payments: duplicatePaymentPattern,
  supplier_consolidation: supplierConsolidationPattern,
  payment_terms: paymentTermsPattern,
  contract_renewal: contractRenewalPattern,
  gl_variance: glVariancePattern
};

/**
 * Detect all savings opportunities across all patterns
 */
export async function detectAllSavingsOpportunities(
  filters?: any
): Promise<SavingsOpportunity[]> {
  const allOpportunities: SavingsOpportunity[] = [];
  
  for (const pattern of Object.values(savingsPatterns)) {
    try {
      const opportunities = await pattern.detectPattern(filters);
      allOpportunities.push(...opportunities);
    } catch (error) {
      console.error(`Error detecting ${pattern.id}:`, error);
    }
  }
  
  return allOpportunities;
}

/**
 * Generate insight from savings opportunity
 */
export function generateInsightFromOpportunity(
  opportunity: SavingsOpportunity
): any {
  const pattern = savingsPatterns[opportunity.patternId];
  if (!pattern) {
    throw new Error(`Unknown pattern: ${opportunity.patternId}`);
  }
  
  const savings = pattern.calculateSavings(opportunity);
  const recommendation = pattern.generateRecommendation(opportunity, savings);
  
  return {
    title: opportunity.title,
    category: 'Spending',
    impact: `Potential savings: $${savings.savingsAmount.toLocaleString()} (${savings.savingsPercentage.toFixed(1)}%)`,
    savings_amount: savings.savingsAmount,
    savings_percentage: savings.savingsPercentage,
    confidence: savings.confidence,
    evidence_sql: opportunity.sqlQuery,
    source_data: opportunity.evidence,
    description: `
**Opportunity:** ${opportunity.title}

**Baseline:** $${savings.baselineAmount.toLocaleString()} ${opportunity.timeframe}

**Savings Calculation:**
${savings.formula}

**Assumptions:**
${savings.assumptions.map(a => `- ${a}`).join('\n')}

**Risk Factors:**
${savings.riskFactors.map(r => `- ${r}`).join('\n')}

**Recommendation:**
${recommendation}
    `.trim(),
    recommendations: [recommendation]
  };
}
