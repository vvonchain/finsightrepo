/**
 * Test Queries Configuration
 * 50 diverse queries across all system dimensions
 */

export interface TestQuery {
  id: number
  category: string
  query: string
  persona: 'quick' | 'pro'
  expectedContext: string[]
  criticalElements: string[]
}

export const TEST_QUERIES: TestQuery[] = [
  // === HFM Entity Queries (10) ===
  {
    id: 1,
    category: 'HFM Entity',
    query: 'What is our total spend for LEAsheville?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'total spend', 'amount'],
    criticalElements: ['entity name', 'spend figure', 'time period']
  },
  {
    id: 2,
    category: 'HFM Entity',
    query: 'Show me spending trends for LEAsheville over the past 2 years',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2023', '2024', 'trends', 'year-over-year'],
    criticalElements: ['time series', 'growth rate', 'monthly/quarterly breakdown']
  },
  {
    id: 3,
    category: 'HFM Entity',
    query: 'Compare spending between LEAsheville and other entities',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'comparison', 'entities'],
    criticalElements: ['multiple entities', 'comparison metrics', 'rankings']
  },
  {
    id: 4,
    category: 'HFM Entity',
    query: 'What are the top cost centers in LEAsheville?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'cost center', 'ranking'],
    criticalElements: ['cost center names', 'spend amounts', 'top N']
  },
  {
    id: 5,
    category: 'HFM Entity',
    query: 'Break down LEAsheville spending by HFM cost group',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'cost group', 'breakdown', 'G&A', 'COGS'],
    criticalElements: ['cost group hierarchy', 'percentages', 'amounts']
  },
  {
    id: 6,
    category: 'HFM Entity',
    query: 'Show LEAsheville spending by commodity category',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'commodity', 'category'],
    criticalElements: ['commodity names', 'spend by category', 'top commodities']
  },
  {
    id: 7,
    category: 'HFM Entity',
    query: 'Which suppliers does LEAsheville use most?',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'supplier', 'top suppliers'],
    criticalElements: ['supplier names', 'spend amounts', 'transaction counts']
  },
  {
    id: 8,
    category: 'HFM Entity',
    query: 'What is the monthly spending pattern for LEAsheville in 2024?',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2024', 'monthly', 'pattern'],
    criticalElements: ['12 months data', 'trends', 'seasonality']
  },
  {
    id: 9,
    category: 'HFM Entity',
    query: 'Show me Direct vs Indirect spend for LEAsheville',
    persona: 'quick',
    expectedContext: ['LEAsheville', 'Direct', 'Indirect', 'split'],
    criticalElements: ['Direct amount', 'Indirect amount', 'percentages']
  },
  {
    id: 10,
    category: 'HFM Entity',
    query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'Q1 2024', 'Q1 2023', 'comparison'],
    criticalElements: ['quarterly totals', 'YoY change', 'variance analysis']
  },

  // === HFM Cost Group Queries (8) ===
  {
    id: 11,
    category: 'HFM Cost Group',
    query: 'What is our total G&A spending?',
    persona: 'quick',
    expectedContext: ['G&A', 'total spend'],
    criticalElements: ['G&A total', 'time period', 'amount']
  },
  {
    id: 12,
    category: 'HFM Cost Group',
    query: 'Compare G&A spending between 2023 and 2024',
    persona: 'pro',
    expectedContext: ['G&A', '2023', '2024', 'comparison'],
    criticalElements: ['YoY growth', 'absolute change', 'percentage change']
  },
  {
    id: 13,
    category: 'HFM Cost Group',
    query: 'Show COGS spending by entity',
    persona: 'quick',
    expectedContext: ['COGS', 'entity', 'breakdown'],
    criticalElements: ['entity list', 'COGS per entity', 'rankings']
  },
  {
    id: 14,
    category: 'HFM Cost Group',
    query: 'What percentage of our total spend is G&A vs COGS?',
    persona: 'quick',
    expectedContext: ['G&A', 'COGS', 'percentage', 'split'],
    criticalElements: ['G&A %', 'COGS %', 'total spend']
  },
  {
    id: 15,
    category: 'HFM Cost Group',
    query: 'Show monthly G&A trends for 2024',
    persona: 'pro',
    expectedContext: ['G&A', '2024', 'monthly', 'trends'],
    criticalElements: ['12 months', 'trend line', 'growth rate']
  },
  {
    id: 16,
    category: 'HFM Cost Group',
    query: 'Which accounts contribute most to G&A spending?',
    persona: 'quick',
    expectedContext: ['G&A', 'accounts', 'top contributors'],
    criticalElements: ['account names', 'spend amounts', 'percentages']
  },
  {
    id: 17,
    category: 'HFM Cost Group',
    query: 'Analyze COGS spending by supplier',
    persona: 'pro',
    expectedContext: ['COGS', 'supplier', 'analysis'],
    criticalElements: ['supplier names', 'COGS amounts', 'supplier concentration']
  },
  {
    id: 18,
    category: 'HFM Cost Group',
    query: 'What is the quarterly breakdown of G&A for 2024?',
    persona: 'quick',
    expectedContext: ['G&A', '2024', 'quarterly'],
    criticalElements: ['Q1-Q4 amounts', 'quarterly trends', 'total']
  },

  // === HFM Account Queries (6) ===
  {
    id: 19,
    category: 'HFM Account',
    query: 'Show spending for Professional Services account',
    persona: 'quick',
    expectedContext: ['Professional Services', 'account', 'spending'],
    criticalElements: ['account total', 'time period', 'suppliers']
  },
  {
    id: 20,
    category: 'HFM Account',
    query: 'What are our top 5 accounts by spend?',
    persona: 'quick',
    expectedContext: ['top 5', 'accounts', 'ranking'],
    criticalElements: ['5 account names', 'spend amounts', 'rankings']
  },
  {
    id: 21,
    category: 'HFM Account',
    query: 'Compare Professional Services spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['Professional Services', '2023', '2024', 'comparison'],
    criticalElements: ['2023 total', '2024 total', 'YoY change']
  },
  {
    id: 22,
    category: 'HFM Account',
    query: 'Show me all accounts under G&A cost group',
    persona: 'quick',
    expectedContext: ['accounts', 'G&A', 'list'],
    criticalElements: ['account list', 'spend by account', 'hierarchy']
  },
  {
    id: 23,
    category: 'HFM Account',
    query: 'Which account has the highest growth rate in 2024?',
    persona: 'pro',
    expectedContext: ['account', 'growth rate', '2024'],
    criticalElements: ['account name', 'growth percentage', 'absolute growth']
  },
  {
    id: 24,
    category: 'HFM Account',
    query: 'Break down Professional Services by supplier',
    persona: 'quick',
    expectedContext: ['Professional Services', 'supplier', 'breakdown'],
    criticalElements: ['supplier names', 'amounts', 'percentages']
  },

  // === Cost Center Queries (4) ===
  {
    id: 25,
    category: 'Cost Center',
    query: 'What are our top cost centers by spend?',
    persona: 'quick',
    expectedContext: ['cost center', 'top', 'ranking'],
    criticalElements: ['cost center codes', 'spend amounts', 'rankings']
  },
  {
    id: 26,
    category: 'Cost Center',
    query: 'Show spending for cost center 1000',
    persona: 'quick',
    expectedContext: ['cost center', '1000', 'spending'],
    criticalElements: ['cost center total', 'breakdown', 'time period']
  },
  {
    id: 27,
    category: 'Cost Center',
    query: 'Compare cost center spending across entities',
    persona: 'pro',
    expectedContext: ['cost center', 'entities', 'comparison'],
    criticalElements: ['multiple entities', 'cost center breakdown', 'comparison']
  },
  {
    id: 28,
    category: 'Cost Center',
    query: 'Which cost centers have the most suppliers?',
    persona: 'quick',
    expectedContext: ['cost center', 'supplier count', 'diversity'],
    criticalElements: ['cost center names', 'supplier counts', 'rankings']
  },

  // === GL Code Queries (3) ===
  {
    id: 29,
    category: 'GL Code',
    query: 'Show spending by GL account code',
    persona: 'quick',
    expectedContext: ['GL code', 'spending', 'breakdown'],
    criticalElements: ['GL codes', 'amounts', 'descriptions']
  },
  {
    id: 30,
    category: 'GL Code',
    query: 'What is the top GL code by spend in 2024?',
    persona: 'quick',
    expectedContext: ['GL code', 'top', '2024'],
    criticalElements: ['GL code', 'amount', 'ranking']
  },
  {
    id: 31,
    category: 'GL Code',
    query: 'Analyze GL code 61200 spending over time',
    persona: 'pro',
    expectedContext: ['GL code', '61200', 'trends', 'time series'],
    criticalElements: ['GL code name', 'monthly data', 'trends']
  },

  // === Commodity Queries (5) ===
  {
    id: 32,
    category: 'Commodity',
    query: 'What are our top commodities by spend?',
    persona: 'quick',
    expectedContext: ['commodity', 'top', 'ranking'],
    criticalElements: ['commodity names', 'spend amounts', 'top N']
  },
  {
    id: 33,
    category: 'Commodity',
    query: 'Show Professional Services commodity spending',
    persona: 'quick',
    expectedContext: ['Professional Services', 'commodity', 'spending'],
    criticalElements: ['commodity total', 'suppliers', 'breakdown']
  },
  {
    id: 34,
    category: 'Commodity',
    query: 'Compare commodity spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['commodity', '2023', '2024', 'comparison'],
    criticalElements: ['commodity list', 'YoY changes', 'growth rates']
  },
  {
    id: 35,
    category: 'Commodity',
    query: 'Which commodities have the most suppliers?',
    persona: 'quick',
    expectedContext: ['commodity', 'supplier diversity', 'count'],
    criticalElements: ['commodity names', 'supplier counts', 'fragmentation']
  },
  {
    id: 36,
    category: 'Commodity',
    query: 'Show monthly trends for IT Services commodity',
    persona: 'pro',
    expectedContext: ['IT Services', 'commodity', 'monthly', 'trends'],
    criticalElements: ['12 months', 'IT Services total', 'trend analysis']
  },

  // === Supplier Queries (6) ===
  {
    id: 37,
    category: 'Supplier',
    query: 'Who are our top 10 suppliers?',
    persona: 'quick',
    expectedContext: ['top 10', 'supplier', 'ranking'],
    criticalElements: ['10 supplier names', 'spend amounts', 'rankings']
  },
  {
    id: 38,
    category: 'Supplier',
    query: 'Show spending with Accenture',
    persona: 'quick',
    expectedContext: ['Accenture', 'supplier', 'spending'],
    criticalElements: ['Accenture total', 'time period', 'commodities']
  },
  {
    id: 39,
    category: 'Supplier',
    query: 'Analyze supplier diversity by commodity',
    persona: 'pro',
    expectedContext: ['supplier diversity', 'commodity', 'fragmentation'],
    criticalElements: ['commodity list', 'supplier counts', 'concentration metrics']
  },
  {
    id: 40,
    category: 'Supplier',
    query: 'Which suppliers serve multiple entities?',
    persona: 'quick',
    expectedContext: ['supplier', 'multiple entities', 'cross-entity'],
    criticalElements: ['supplier names', 'entity count', 'consolidation opportunity']
  },
  {
    id: 41,
    category: 'Supplier',
    query: 'Show supplier consolidation opportunities',
    persona: 'pro',
    expectedContext: ['consolidation', 'supplier', 'opportunity', 'savings'],
    criticalElements: ['fragmented commodities', 'supplier counts', 'savings potential']
  },
  {
    id: 42,
    category: 'Supplier',
    query: 'Compare top suppliers 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['supplier', '2023', '2024', 'comparison', 'top suppliers'],
    criticalElements: ['supplier rankings', 'YoY changes', 'market share shifts']
  },

  // === Temporal/Trend Queries (4) ===
  {
    id: 43,
    category: 'Temporal Trends',
    query: 'Show year-over-year spending comparison',
    persona: 'quick',
    expectedContext: ['YoY', 'comparison', '2023', '2024'],
    criticalElements: ['2023 total', '2024 total', 'growth rate']
  },
  {
    id: 44,
    category: 'Temporal Trends',
    query: 'Analyze quarterly spending trends for 2024',
    persona: 'pro',
    expectedContext: ['quarterly', '2024', 'trends', 'Q1-Q4'],
    criticalElements: ['Q1-Q4 totals', 'QoQ growth', 'seasonality']
  },
  {
    id: 45,
    category: 'Temporal Trends',
    query: 'What was our spending growth rate in Q2 2024?',
    persona: 'quick',
    expectedContext: ['Q2 2024', 'growth rate', 'comparison'],
    criticalElements: ['Q2 2024 total', 'Q2 2023 comparison', 'growth %']
  },
  {
    id: 46,
    category: 'Temporal Trends',
    query: 'Show monthly spending trends for the past year',
    persona: 'pro',
    expectedContext: ['monthly', 'trends', '12 months', 'time series'],
    criticalElements: ['12 months data', 'trend line', 'MoM changes']
  },

  // === Insight-Related Queries (4) ===
  {
    id: 47,
    category: 'Insights',
    query: 'Tell me about Insight #1',
    persona: 'quick',
    expectedContext: ['Insight #1', 'Professional Services', 'savings'],
    criticalElements: ['insight title', 'savings amount', 'summary']
  },
  {
    id: 48,
    category: 'Insights',
    query: 'Show me the evidence for Professional Services Rationalization',
    persona: 'pro',
    expectedContext: ['Professional Services', 'evidence', 'transactions'],
    criticalElements: ['transaction count', 'baseline', 'savings calculation']
  },
  {
    id: 49,
    category: 'Insights',
    query: 'What savings opportunities do we have?',
    persona: 'quick',
    expectedContext: ['savings', 'opportunities', 'insights'],
    criticalElements: ['insight list', 'total savings', 'categories']
  },
  {
    id: 50,
    category: 'Insights',
    query: 'Analyze the validation for Insight #1',
    persona: 'pro',
    expectedContext: ['Insight #1', 'validation', 'evidence', 'business rules'],
    criticalElements: ['validation framework', 'confidence score', 'evidence quality']
  }
]
