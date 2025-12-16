/**
 * Schema Registry - Semantic index of database schema for text-to-SQL conversion
 * Maps natural language descriptions to tables, columns, and query patterns
 */

export interface SchemaTable {
  tableName: string
  description: string
  naturalLanguageTerms: string[]
  columns: SchemaColumn[]
  commonQueries: string[]
  primaryKey: string
  relationships?: SchemaRelationship[]
  tableType?: 'transaction' | 'aggregated' | 'semantic' | 'metadata' | 'chat' | 'system'
  preferOver?: string[]
  evidenceRelevance?: 'high' | 'medium' | 'low' | 'none'
  aggregationStrategy?: 'precomputed' | 'dynamic' | 'hybrid'
  searchCapabilities?: {
    fullText: boolean
    fuzzyMatch: boolean
    semanticSearch: boolean
    exactMatch: boolean
  }
  queryComplexity?: 'simple' | 'moderate' | 'complex'
}

export interface SchemaColumn {
  columnName: string
  dataType: string
  description: string
  naturalLanguageTerms: string[]
  examples?: string[]
  aggregatable: boolean
  filterable: boolean
}

export interface SchemaRelationship {
  targetTable: string
  joinColumn: string
  relationshipType: 'one-to-many' | 'many-to-one' | 'many-to-many'
  description: string
}

export interface QueryPattern {
  patternId: string
  naturalLanguagePatterns: string[]
  description: string
  sqlTemplate: string
  requiredTables: string[]
  requiredParameters: string[]
  examples: string[]
}

/**
 * Complete schema registry for FinSight manufacturing analytics
 */
export const SCHEMA_REGISTRY: SchemaTable[] = [
  {
    tableName: 'baanspending',
    description: 'Procurement transaction data from Baan ERP system - supplier invoices, purchase orders, and commodity spend',
    naturalLanguageTerms: [
      'supplier spending', 'procurement data', 'purchase orders', 'vendor spend',
      'baan data', 'supplier invoices', 'commodity purchases', 'procurement transactions',
      'raw procurement data', 'baan transactions', 'category spending', 'spending by category',
      'commodity spending', 'category breakdown', 'commodity breakdown'
    ],
    primaryKey: 'id',
    tableType: 'transaction',
    evidenceRelevance: 'high',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier/vendor name who provided goods or services',
        naturalLanguageTerms: ['vendor', 'supplier name', 'provider', 'seller', 'supplier'],
        examples: ['ILENSYS', 'TIGER DIRECT', 'GRAINGER'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'reporting_total',
        dataType: 'decimal',
        description: 'Total invoice amount in USD (numeric decimal, no currency symbols or formatting)',
        naturalLanguageTerms: ['spend', 'amount', 'total', 'cost', 'invoice amount', 'spending'],
        examples: ['125430.00', '2345.67', '50000.00'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Product or service category being purchased',
        naturalLanguageTerms: ['category', 'commodity', 'product type', 'service category', 'item type'],
        examples: ['IT Equipment', 'Professional Fees', 'MRO Supplies', 'Software Licenses'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'invoice_created_date',
        dataType: 'varchar',
        description: 'Date when the invoice was created',
        naturalLanguageTerms: ['date', 'invoice date', 'transaction date', 'purchase date'],
        examples: ['2024-03-15', '2023-12-01'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'year',
        dataType: 'integer',
        description: 'Fiscal year of the transaction',
        naturalLanguageTerms: ['year', 'fiscal year'],
        examples: ['2024', '2023'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'quarter',
        dataType: 'varchar',
        description: 'Fiscal quarter of the transaction',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        examples: ['Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'top suppliers by spend',
      'supplier spending by commodity',
      'total spend by quarter',
      'supplier transactions in 2024'
    ],
    relationships: [
      {
        targetTable: 'procurement_to_pay',
        joinColumn: 'supplier',
        relationshipType: 'one-to-many',
        description: 'Suppliers from Baan link to P2P reconciliation data'
      }
    ]
  },
  {
    tableName: 'coupaspending',
    description: 'Financial accounting data from Coupa system - cost centers, HFM entities, and general ledger accounts',
    naturalLanguageTerms: [
      'financial data', 'cost center spending', 'HFM entities', 'accounting data',
      'coupa data', 'GL accounts', 'departmental spend', 'entity spend',
      'raw financial data', 'coupa transactions'
    ],
    primaryKey: 'id',
    tableType: 'transaction',
    evidenceRelevance: 'high',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'Hyperion Financial Management entity - legal business entity code',
        naturalLanguageTerms: ['entity', 'business unit', 'HFM entity', 'legal entity', 'organization'],
        examples: ['LEAshevilleOther', 'LEAsheville', 'LETiger'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_cost_group',
        dataType: 'varchar',
        description: 'High-level expense category in HFM hierarchy',
        naturalLanguageTerms: ['cost group', 'expense category', 'HFM cost group', 'cost category'],
        examples: ['Manufacturing Overhead', 'R&D', 'G&A', 'Sales & Marketing'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'account',
        dataType: 'varchar',
        description: 'General ledger account name - detailed expense type',
        naturalLanguageTerms: ['account', 'GL account', 'expense account', 'account name'],
        examples: ['Professional Fees', 'IT - Software Expense', 'Consultants', 'Travel'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost center code identifying department or division',
        naturalLanguageTerms: ['cost center', 'department', 'division', 'CC', 'org unit'],
        examples: ['Avl - Mfg Engineering', 'R&D - CE', 'Finance Ops'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount',
        dataType: 'varchar',
        description: 'Transaction amount in USD (stored as formatted string)',
        naturalLanguageTerms: ['spend', 'amount', 'cost', 'expense', 'spending'],
        examples: ['$45,230.00', '$1,234.56'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'fiscal_year_number',
        dataType: 'integer',
        description: 'Fiscal year of the transaction',
        naturalLanguageTerms: ['year', 'fiscal year'],
        examples: ['2024', '2023'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter_number',
        dataType: 'integer',
        description: 'Fiscal quarter number (1-4)',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        examples: ['1', '2', '3', '4'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'spending by cost center',
      'HFM entity spend breakdown',
      'cost group analysis',
      'account spending trends'
    ],
    relationships: [
      {
        targetTable: 'procurement_to_pay',
        joinColumn: 'cost_center',
        relationshipType: 'one-to-many',
        description: 'Cost centers link to P2P for reconciliation'
      }
    ]
  },
  {
    tableName: 'procurement_to_pay',
    description: 'Procure-to-pay reconciliation data joining Baan procurement with Coupa financial records - includes monthly spend data',
    naturalLanguageTerms: [
      'P2P data', 'reconciliation', 'matched transactions', 'procurement to pay',
      'Baan-Coupa join', 'unmatched invoices', 'matching analysis',
      'P2P reconciliation', 'procurement reconciliation',
      'monthly spend', 'spend by month', 'monthly total'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'baan_year',
        dataType: 'integer',
        description: 'Fiscal year from Baan system',
        naturalLanguageTerms: ['year', 'fiscal year', 'baan year'],
        examples: ['2024', '2023'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'baan_month',
        dataType: 'integer',
        description: 'Month number from Baan system (1-12)',
        naturalLanguageTerms: ['month', 'month number', 'baan month'],
        examples: ['1', '3', '12'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'baan_quarter',
        dataType: 'varchar',
        description: 'Fiscal quarter from Baan system',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        examples: ['Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'baan_reporting_total',
        dataType: 'numeric',
        description: 'Total transaction amount from Baan in USD',
        naturalLanguageTerms: ['spend', 'total spend', 'amount', 'total', 'baan amount', 'spending'],
        examples: ['125430.00', '2345.67'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'baan_supplier',
        dataType: 'varchar',
        description: 'Supplier name from Baan system',
        naturalLanguageTerms: ['supplier', 'vendor', 'baan supplier'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'baan_commodity',
        dataType: 'varchar',
        description: 'Commodity category from Baan system',
        naturalLanguageTerms: ['commodity', 'category', 'baan commodity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'coupa_cost_center',
        dataType: 'varchar',
        description: 'Cost center from Coupa system',
        naturalLanguageTerms: ['cost center', 'department', 'coupa cost center'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'coupa_hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity from Coupa system',
        naturalLanguageTerms: ['entity', 'HFM entity', 'business unit', 'coupa entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'coupa_hfm_cost_group',
        dataType: 'varchar',
        description: 'HFM cost group from Coupa system',
        naturalLanguageTerms: ['cost group', 'expense category', 'coupa cost group'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'coupa_amount',
        dataType: 'numeric',
        description: 'Transaction amount from Coupa financial system',
        naturalLanguageTerms: ['Coupa spend', 'financial amount', 'coupa amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'is_matched',
        dataType: 'boolean',
        description: 'Whether Baan and Coupa records matched',
        naturalLanguageTerms: ['matched', 'is matched', 'reconciled'],
        examples: ['true', 'false'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'match_type',
        dataType: 'varchar',
        description: 'Type of matching performed',
        naturalLanguageTerms: ['match type', 'matching method'],
        examples: ['exact', 'fuzzy', 'manual'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'match_confidence',
        dataType: 'numeric',
        description: 'Confidence score (0-1) for automated matching',
        naturalLanguageTerms: ['confidence', 'match quality', 'certainty'],
        examples: ['0.95', '0.73'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'total spend for March 2024',
      'monthly spend breakdown',
      'what was the total spend in March',
      'unmatched transactions',
      'P2P match rate',
      'reconciliation variances',
      'matching confidence analysis'
    ]
  },
  {
    tableName: 'supplier_performance_metrics',
    description: 'Aggregated supplier performance KPIs - spend, transaction volume, quality metrics',
    naturalLanguageTerms: [
      'supplier metrics', 'vendor performance', 'supplier KPIs', 'supplier analytics',
      'supplier summary', 'top suppliers', 'supplier spend'
    ],
    primaryKey: 'id',
    columns: [
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier name',
        naturalLanguageTerms: ['supplier', 'vendor name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'decimal',
        description: 'Total spending with this supplier',
        naturalLanguageTerms: ['total spend', 'supplier spend', 'spend amount', 'spending'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions with supplier',
        naturalLanguageTerms: ['transaction count', 'number of invoices', 'invoice count'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'avg_spend_per_transaction',
        dataType: 'decimal',
        description: 'Average spend per transaction',
        naturalLanguageTerms: ['average spend', 'avg transaction', 'mean spend'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Primary commodity category for supplier',
        naturalLanguageTerms: ['commodity', 'category'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'top suppliers by spend',
      'supplier spend ranking',
      'supplier transaction volume',
      'supplier performance summary'
    ],
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (baanspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple'
  },

  // ======================
  // SUMMARY/AGGREGATED TABLES (PRIORITY - Faster performance)
  // ======================
  
  {
    tableName: 'supplier_spend_summary',
    description: 'Pre-aggregated supplier spending metrics by fiscal period - faster alternative to baanspending for supplier analytics',
    naturalLanguageTerms: [
      'supplier summary', 'supplier spend totals', 'vendor spending summary',
      'aggregated supplier data', 'supplier metrics', 'supplier performance',
      'top suppliers', 'supplier rankings', 'vendor analytics'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (baanspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'supplier_name',
        dataType: 'varchar',
        description: 'Supplier/vendor name',
        naturalLanguageTerms: ['supplier', 'vendor', 'provider'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        examples: ['2024', '2023'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter (1-4)',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        examples: ['1', '2', '3', '4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spending with supplier in period',
        naturalLanguageTerms: ['spend', 'total', 'amount', 'spending'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count', 'number of invoices', 'invoice count'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'avg_transaction_amount',
        dataType: 'numeric',
        description: 'Average transaction amount',
        naturalLanguageTerms: ['average spend', 'avg transaction', 'mean amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'data_source',
        dataType: 'varchar',
        description: 'Source system (Baan, Coupa)',
        naturalLanguageTerms: ['source', 'system', 'data source'],
        examples: ['Baan', 'Coupa'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'top suppliers by spend',
      'supplier spending trends',
      'supplier quarterly performance',
      'largest vendors',
      'supplier spend summary'
    ]
  },

  {
    tableName: 'hfm_entity_spend_summary',
    description: 'Pre-aggregated HFM entity spending - faster alternative to coupaspending for entity-level analytics',
    naturalLanguageTerms: [
      'entity summary', 'HFM entity totals', 'business unit spending',
      'entity spend summary', 'legal entity metrics', 'entity performance',
      'entity breakdown', 'organizational spend'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (coupaspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity code',
        naturalLanguageTerms: ['entity', 'HFM entity', 'business unit', 'legal entity'],
        examples: ['LEAsheville', 'LETiger'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total entity spending',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count', 'number of transactions'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'avg_transaction_amount',
        dataType: 'numeric',
        description: 'Average transaction amount',
        naturalLanguageTerms: ['average spend', 'avg transaction'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'entity spending by quarter',
      'HFM entity performance',
      'which entities spend the most',
      'entity spend breakdown',
      'business unit spending'
    ]
  },

  {
    tableName: 'cost_center_spend_summary',
    description: 'Pre-aggregated cost center spending - faster alternative to coupaspending for department analytics',
    naturalLanguageTerms: [
      'cost center summary', 'department totals', 'cost center spend',
      'departmental spending', 'CC metrics', 'cost center performance',
      'department breakdown', 'org unit spending'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (coupaspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'cost_center_code',
        dataType: 'varchar',
        description: 'Cost center code',
        naturalLanguageTerms: ['cost center', 'CC', 'department code'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center_name',
        dataType: 'varchar',
        description: 'Cost center name/description',
        naturalLanguageTerms: ['department', 'cost center name', 'division'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total cost center spending',
        naturalLanguageTerms: ['spend', 'total', 'amount', 'cost'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count', 'number of transactions'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'avg_transaction_amount',
        dataType: 'numeric',
        description: 'Average transaction amount',
        naturalLanguageTerms: ['average spend', 'avg transaction'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'cost center spending by quarter',
      'department performance',
      'which departments spend the most',
      'cost center breakdown',
      'departmental spending trends'
    ]
  },

  {
    tableName: 'commodity_spend_summary',
    description: 'Pre-aggregated commodity category spending - faster alternative to baanspending for commodity analytics',
    naturalLanguageTerms: [
      'commodity summary', 'category totals', 'commodity spend',
      'product category spending', 'commodity metrics', 'category performance',
      'commodity breakdown', 'spend by category'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (baanspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'commodity_name',
        dataType: 'varchar',
        description: 'Commodity/category name',
        naturalLanguageTerms: ['commodity', 'category', 'product type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total commodity spending',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count', 'number of purchases'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'avg_transaction_amount',
        dataType: 'numeric',
        description: 'Average transaction amount',
        naturalLanguageTerms: ['average spend', 'avg transaction'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'supplier_count',
        dataType: 'integer',
        description: 'Number of unique suppliers',
        naturalLanguageTerms: ['supplier count', 'number of vendors'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'top spending commodities',
      'commodity performance by quarter',
      'which categories cost the most',
      'commodity spend breakdown',
      'category spending trends'
    ]
  },

  {
    tableName: 'p2p_match_metrics_summary',
    description: 'Pre-aggregated procure-to-pay matching metrics - summary of reconciliation performance',
    naturalLanguageTerms: [
      'P2P metrics', 'matching summary', 'reconciliation metrics',
      'match rate summary', 'P2P performance', 'procurement reconciliation stats',
      'matching statistics', 'P2P match rate'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_records',
        dataType: 'integer',
        description: 'Total number of P2P records',
        naturalLanguageTerms: ['total records', 'record count'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'matched_records',
        dataType: 'integer',
        description: 'Number of matched records',
        naturalLanguageTerms: ['matched count', 'matched records'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'unmatched_records',
        dataType: 'integer',
        description: 'Number of unmatched records',
        naturalLanguageTerms: ['unmatched count', 'unmatched records'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'match_rate_percentage',
        dataType: 'numeric',
        description: 'Match rate as percentage',
        naturalLanguageTerms: ['match rate', 'matching percentage', 'success rate'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'total_matched_spend',
        dataType: 'numeric',
        description: 'Total dollar amount of matched transactions',
        naturalLanguageTerms: ['matched spend', 'matched amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'total_unmatched_spend',
        dataType: 'numeric',
        description: 'Total dollar amount of unmatched transactions',
        naturalLanguageTerms: ['unmatched spend', 'unmatched amount'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'P2P match rate',
      'reconciliation performance',
      'matching success by quarter',
      'unmatched transaction volume',
      'P2P metrics summary'
    ]
  },

  // Continuing Summary/Aggregated Tables...

  {
    tableName: 'spend_cube_summary',
    description: 'Multidimensional spend analytics cube - pre-aggregated spend across multiple dimensions',
    naturalLanguageTerms: [
      'spend cube', 'multidimensional spend', 'cube summary',
      'dimensional spend', 'analytics cube', 'OLAP spend data'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (baanspending, coupaspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'data_source',
        dataType: 'varchar',
        description: 'Source system',
        naturalLanguageTerms: ['source', 'system'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'dimension_key',
        dataType: 'varchar',
        description: 'Dimension combination key',
        naturalLanguageTerms: ['dimension', 'key'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'dimension_values',
        dataType: 'jsonb',
        description: 'JSON object with dimension values',
        naturalLanguageTerms: ['dimensions', 'values'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'time_period',
        dataType: 'varchar',
        description: 'Time period identifier',
        naturalLanguageTerms: ['period', 'time'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spend for dimension combination',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'multidimensional spend analysis',
      'spend by multiple dimensions',
      'cube analytics'
    ]
  },

  {
    tableName: 'coupa_validation_metrics',
    description: 'Coupa data validation metrics - aggregated validation and reconciliation statistics',
    naturalLanguageTerms: [
      'validation metrics', 'coupa validation', 'data quality metrics',
      'reconciliation metrics', 'validation summary'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity',
        naturalLanguageTerms: ['entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_amount',
        dataType: 'numeric',
        description: 'Total validated amount',
        naturalLanguageTerms: ['amount', 'total'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'coupa data validation',
      'validation metrics by entity',
      'data quality statistics'
    ]
  },

  {
    tableName: 'hfm_hierarchy_validation',
    description: 'HFM hierarchy validation data - validates HFM entity structure and aggregations',
    naturalLanguageTerms: [
      'HFM validation', 'hierarchy validation', 'entity hierarchy',
      'HFM structure validation', 'organization hierarchy'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'data_source',
        dataType: 'varchar',
        description: 'Data source',
        naturalLanguageTerms: ['source'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity',
        naturalLanguageTerms: ['entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spend',
        naturalLanguageTerms: ['spend', 'total'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'HFM hierarchy validation',
      'entity structure validation',
      'hierarchy integrity check'
    ]
  },

  {
    tableName: 'annual_baseline_reference',
    description: 'Annual baseline reference data - year-over-year baseline spending for comparison',
    naturalLanguageTerms: [
      'baseline data', 'annual baseline', 'reference data',
      'baseline reference', 'annual reference', 'year baseline'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'data_source',
        dataType: 'varchar',
        description: 'Data source',
        naturalLanguageTerms: ['source'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'category_type',
        dataType: 'varchar',
        description: 'Category type (supplier, commodity, etc.)',
        naturalLanguageTerms: ['category', 'type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'category_value',
        dataType: 'varchar',
        description: 'Category value',
        naturalLanguageTerms: ['value'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'annual_spend',
        dataType: 'numeric',
        description: 'Annual spend baseline',
        naturalLanguageTerms: ['spend', 'baseline', 'annual'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'annual baseline by category',
      'baseline reference data',
      'year-over-year baseline'
    ]
  },

  {
    tableName: 'baseline_validation',
    description: 'Baseline validation metrics - validates baseline calculations and data integrity',
    naturalLanguageTerms: [
      'baseline validation', 'validation metrics', 'baseline check',
      'data validation', 'baseline integrity'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'low',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'dimension',
        dataType: 'varchar',
        description: 'Dimension being validated',
        naturalLanguageTerms: ['dimension'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'year',
        dataType: 'integer',
        description: 'Year',
        naturalLanguageTerms: ['year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total validated spend',
        naturalLanguageTerms: ['spend', 'total'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'baseline validation results',
      'validation metrics',
      'data integrity check'
    ]
  },

  // ======================
  // TEMPORAL/ANALYTICS TABLES
  // ======================

  {
    tableName: 'temporal_forecasts',
    description: 'Temporal forecasting data - predictive spend forecasts by dimension',
    naturalLanguageTerms: [
      'forecasts', 'predictions', 'forecast data',
      'spend forecasts', 'predictive analytics', 'future spend'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'forecast_date',
        dataType: 'date',
        description: 'Forecast date',
        naturalLanguageTerms: ['date', 'forecast date'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'dimension_type',
        dataType: 'varchar',
        description: 'Dimension type (supplier, commodity, etc.)',
        naturalLanguageTerms: ['dimension', 'type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'dimension_value',
        dataType: 'varchar',
        description: 'Dimension value',
        naturalLanguageTerms: ['value'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'period',
        dataType: 'varchar',
        description: 'Forecast period',
        naturalLanguageTerms: ['period', 'time period'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'forecasted_spend',
        dataType: 'numeric',
        description: 'Forecasted spend amount',
        naturalLanguageTerms: ['forecast', 'predicted spend', 'forecast amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'confidence_lower',
        dataType: 'numeric',
        description: 'Lower confidence bound',
        naturalLanguageTerms: ['lower bound', 'confidence lower'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'confidence_upper',
        dataType: 'numeric',
        description: 'Upper confidence bound',
        naturalLanguageTerms: ['upper bound', 'confidence upper'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'spend forecasts by supplier',
      'future spending predictions',
      'forecast by commodity',
      'predicted spend trends'
    ]
  },

  {
    tableName: 'dimensional_trends',
    description: 'Dimensional trend analysis - trends across various spending dimensions',
    naturalLanguageTerms: [
      'trends', 'trend analysis', 'dimensional trends',
      'spending trends', 'trend data', 'MoM trends', 'YoY trends'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'primary_dimension',
        dataType: 'varchar',
        description: 'Primary dimension',
        naturalLanguageTerms: ['dimension', 'primary dimension'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'primary_value',
        dataType: 'varchar',
        description: 'Primary dimension value',
        naturalLanguageTerms: ['value'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'period',
        dataType: 'varchar',
        description: 'Time period',
        naturalLanguageTerms: ['period', 'time period'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'metric_value',
        dataType: 'numeric',
        description: 'Metric value',
        naturalLanguageTerms: ['value', 'metric'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'mom_change',
        dataType: 'numeric',
        description: 'Month-over-month change',
        naturalLanguageTerms: ['MoM', 'month over month', 'monthly change'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'yoy_change',
        dataType: 'numeric',
        description: 'Year-over-year change',
        naturalLanguageTerms: ['YoY', 'year over year', 'annual change'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'spending trends by supplier',
      'YoY spend changes',
      'MoM trend analysis',
      'dimensional trend breakdown'
    ]
  },

  {
    tableName: 'variance_attribution',
    description: 'Variance attribution analysis - breaks down spend variances into price, volume, and mix effects',
    naturalLanguageTerms: [
      'variance analysis', 'variance attribution', 'spend variance',
      'price variance', 'volume variance', 'mix variance'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'complex',
    columns: [
      {
        columnName: 'dimension',
        dataType: 'varchar',
        description: 'Dimension',
        naturalLanguageTerms: ['dimension'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'dimension_value',
        dataType: 'varchar',
        description: 'Dimension value',
        naturalLanguageTerms: ['value'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'period',
        dataType: 'varchar',
        description: 'Period',
        naturalLanguageTerms: ['period'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_variance',
        dataType: 'numeric',
        description: 'Total variance amount',
        naturalLanguageTerms: ['variance', 'total variance'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'price_effect',
        dataType: 'numeric',
        description: 'Price effect on variance',
        naturalLanguageTerms: ['price effect', 'price variance'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'volume_effect',
        dataType: 'numeric',
        description: 'Volume effect on variance',
        naturalLanguageTerms: ['volume effect', 'volume variance'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'mix_effect',
        dataType: 'numeric',
        description: 'Mix effect on variance',
        naturalLanguageTerms: ['mix effect', 'mix variance'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'variance attribution by supplier',
      'price vs volume variance',
      'what drove the variance',
      'variance breakdown'
    ]
  },

  // ======================
  // FACT TABLES - 8-Level Dimensional Hierarchy
  // ======================

  {
    tableName: 'fact_full_hierarchy',
    description: 'Complete 8-level hierarchy with HFM Entity → Cost Group → FIM Account → Cost Center → GL Account → Commodity → Supplier → Transaction',
    naturalLanguageTerms: [
      'full hierarchy', 'complete hierarchy', '8-level hierarchy', 'complete dimensional data',
      'HFM hierarchy', 'spending by entity', 'cost group analysis', 'supplier spend',
      'commodity breakdown', 'entity spending', 'cost center spending', 'dimensional analysis',
      'hierarchical spend', 'entity and supplier', 'entity and commodity', 'complete spend data',
      'full dimensional analysis', 'entity cost group spending', 'hierarchy drill-down',
      'multi-dimensional spend', 'cross-dimensional analysis'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'p2p_transaction_id',
        dataType: 'integer',
        description: 'Foreign key to procurement_to_pay table',
        naturalLanguageTerms: ['transaction id', 'P2P id'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM Entity - legal business entity code (Level 1)',
        naturalLanguageTerms: ['entity', 'HFM entity', 'business unit', 'legal entity', 'organization'],
        examples: ['LEAsheville', 'LETiger', 'LEAshevilleOther'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_cost_group',
        dataType: 'varchar',
        description: 'HFM Cost Group - high-level expense category (Level 2)',
        naturalLanguageTerms: ['cost group', 'expense category', 'HFM cost group', 'cost category'],
        examples: ['Manufacturing Overhead', 'R&D', 'G&A', 'Sales & Marketing'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fim_account',
        dataType: 'varchar',
        description: 'FIM Account - financial account in FIM system (Level 3)',
        naturalLanguageTerms: ['FIM account', 'financial account', 'FIM'],
        examples: ['Professional Fees', 'IT - Software Expense'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost Center - department or division (Level 4)',
        naturalLanguageTerms: ['cost center', 'department', 'division', 'CC', 'org unit'],
        examples: ['Avl - Mfg Engineering', 'R&D - CE', 'Finance Ops'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'account',
        dataType: 'varchar',
        description: 'GL Account - detailed expense type (Level 5)',
        naturalLanguageTerms: ['account', 'GL account', 'expense account', 'account name'],
        examples: ['Professional Fees', 'IT - Software Expense', 'Consultants'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Commodity - product or service category (Level 6)',
        naturalLanguageTerms: ['commodity', 'category', 'product type', 'service category'],
        examples: ['IT Equipment', 'Professional Fees', 'MRO Supplies'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier - vendor providing goods or services (Level 7)',
        naturalLanguageTerms: ['supplier', 'vendor', 'provider', 'seller'],
        examples: ['ILENSYS', 'TIGER DIRECT', 'GRAINGER'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year of the transaction',
        naturalLanguageTerms: ['year', 'fiscal year'],
        examples: ['2024', '2023'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter (1-4)',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        examples: ['1', '2', '3', '4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_month',
        dataType: 'integer',
        description: 'Fiscal month (1-12)',
        naturalLanguageTerms: ['month', 'month number'],
        examples: ['1', '3', '12'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount_monthly',
        dataType: 'numeric',
        description: 'Transaction amount for monthly aggregation',
        naturalLanguageTerms: ['spend', 'amount', 'total', 'cost', 'spending'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_quarterly',
        dataType: 'numeric',
        description: 'Transaction amount for quarterly aggregation',
        naturalLanguageTerms: ['quarterly spend', 'quarterly amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_yearly',
        dataType: 'numeric',
        description: 'Transaction amount for yearly aggregation',
        naturalLanguageTerms: ['yearly spend', 'annual amount', 'yearly total'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'spending by HFM entity',
      'entity and cost group analysis',
      'supplier spending by entity',
      'commodity spending by cost center',
      'hierarchical drill-down from entity to supplier',
      'entity cost group breakdown',
      'complete dimensional analysis'
    ]
  },

  {
    tableName: 'fact_financial_only',
    description: 'Financial hierarchy without procurement details - for HFM Entity, Cost Group, Cost Center queries',
    naturalLanguageTerms: [
      'financial hierarchy', 'financial only', 'HFM data only', 'entity spending',
      'cost group spending', 'cost center spending', 'financial dimensions',
      'Coupa hierarchy', 'entity breakdown', 'cost group breakdown',
      'financial analysis', 'entity and cost group', 'departmental spending',
      'organizational spending', 'HFM entity analysis'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'p2p_transaction_id',
        dataType: 'integer',
        description: 'Foreign key to procurement_to_pay table',
        naturalLanguageTerms: ['transaction id', 'P2P id'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM Entity - legal business entity code',
        naturalLanguageTerms: ['entity', 'HFM entity', 'business unit', 'legal entity'],
        examples: ['LEAsheville', 'LETiger'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_cost_group',
        dataType: 'varchar',
        description: 'HFM Cost Group - high-level expense category',
        naturalLanguageTerms: ['cost group', 'expense category'],
        examples: ['Manufacturing Overhead', 'R&D'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fim_account',
        dataType: 'varchar',
        description: 'FIM Account - financial account',
        naturalLanguageTerms: ['FIM account', 'financial account'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost Center - department or division',
        naturalLanguageTerms: ['cost center', 'department', 'division'],
        examples: ['Avl - Mfg Engineering', 'R&D - CE'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'account',
        dataType: 'varchar',
        description: 'GL Account - detailed expense type',
        naturalLanguageTerms: ['account', 'GL account'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_month',
        dataType: 'integer',
        description: 'Fiscal month',
        naturalLanguageTerms: ['month'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount_monthly',
        dataType: 'numeric',
        description: 'Monthly transaction amount',
        naturalLanguageTerms: ['spend', 'amount', 'total'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_quarterly',
        dataType: 'numeric',
        description: 'Quarterly transaction amount',
        naturalLanguageTerms: ['quarterly spend'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_yearly',
        dataType: 'numeric',
        description: 'Yearly transaction amount',
        naturalLanguageTerms: ['yearly spend', 'annual amount'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'spending by HFM entity',
      'cost group analysis',
      'cost center spending breakdown',
      'entity and cost group spending',
      'financial hierarchy analysis',
      'departmental spending by entity'
    ]
  },

  {
    tableName: 'fact_operational_only',
    description: 'Procurement details without financial hierarchy - for Commodity and Supplier analysis',
    naturalLanguageTerms: [
      'operational data', 'procurement only', 'supplier data', 'commodity data',
      'supplier spending', 'commodity spending', 'vendor analysis',
      'Baan hierarchy', 'supplier breakdown', 'commodity breakdown',
      'procurement analysis', 'supplier and commodity', 'vendor spending',
      'operational dimensions', 'supplier commodity analysis'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'p2p_transaction_id',
        dataType: 'integer',
        description: 'Foreign key to procurement_to_pay table',
        naturalLanguageTerms: ['transaction id', 'P2P id'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Commodity - product or service category',
        naturalLanguageTerms: ['commodity', 'category', 'product type'],
        examples: ['IT Equipment', 'Professional Fees'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier - vendor providing goods or services',
        naturalLanguageTerms: ['supplier', 'vendor', 'provider'],
        examples: ['ILENSYS', 'TIGER DIRECT'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_month',
        dataType: 'integer',
        description: 'Fiscal month',
        naturalLanguageTerms: ['month'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount_monthly',
        dataType: 'numeric',
        description: 'Monthly transaction amount',
        naturalLanguageTerms: ['spend', 'amount', 'total'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_quarterly',
        dataType: 'numeric',
        description: 'Quarterly transaction amount',
        naturalLanguageTerms: ['quarterly spend'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_yearly',
        dataType: 'numeric',
        description: 'Yearly transaction amount',
        naturalLanguageTerms: ['yearly spend', 'annual amount'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'supplier spending analysis',
      'commodity spending breakdown',
      'supplier and commodity analysis',
      'top suppliers by spend',
      'commodity spending by supplier',
      'procurement spending analysis'
    ]
  },

  {
    tableName: 'fact_orphan',
    description: 'P2P transactions with incomplete data - transactions missing both Coupa financial and Baan procurement details',
    naturalLanguageTerms: [
      'orphan data', 'incomplete transactions', 'missing data',
      'orphan transactions', 'incomplete records', 'data quality issues',
      'unmatched data', 'incomplete dimensional data'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'p2p_transaction_id',
        dataType: 'integer',
        description: 'Foreign key to procurement_to_pay table',
        naturalLanguageTerms: ['transaction id', 'P2P id'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_month',
        dataType: 'integer',
        description: 'Fiscal month',
        naturalLanguageTerms: ['month'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount_monthly',
        dataType: 'numeric',
        description: 'Monthly transaction amount',
        naturalLanguageTerms: ['spend', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_quarterly',
        dataType: 'numeric',
        description: 'Quarterly transaction amount',
        naturalLanguageTerms: ['quarterly spend'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'amount_yearly',
        dataType: 'numeric',
        description: 'Yearly transaction amount',
        naturalLanguageTerms: ['yearly spend'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'orphan transaction analysis',
      'incomplete data review',
      'data quality assessment',
      'orphan spend totals'
    ]
  },

  // ======================
  // UNIFIED VIEWS
  // ======================

  {
    tableName: 'view_spend_by_hierarchy',
    description: 'Unified view across all fact table tiers with data completeness scoring - combines full, financial-only, operational-only, and orphan tiers',
    naturalLanguageTerms: [
      'unified spend view', 'hierarchy view', 'complete spend data', 'all tiers',
      'unified hierarchy', 'spend by hierarchy', 'tiered spend',
      'data completeness', 'complete and incomplete data', 'all transactions',
      'unified dimensional view', 'tier analysis', 'data quality tiers'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'tier',
        dataType: 'varchar',
        description: 'Data tier: full, financial, operational, or orphan',
        naturalLanguageTerms: ['tier', 'data tier', 'completeness tier'],
        examples: ['full', 'financial', 'operational', 'orphan'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM Entity (null for operational/orphan tiers)',
        naturalLanguageTerms: ['entity', 'HFM entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_cost_group',
        dataType: 'varchar',
        description: 'HFM Cost Group (null for operational/orphan tiers)',
        naturalLanguageTerms: ['cost group'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost Center (null for operational/orphan tiers)',
        naturalLanguageTerms: ['cost center', 'department'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Commodity (null for financial/orphan tiers)',
        naturalLanguageTerms: ['commodity', 'category'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier (null for financial/orphan tiers)',
        naturalLanguageTerms: ['supplier', 'vendor'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spending amount',
        naturalLanguageTerms: ['spend', 'amount', 'total'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'data_completeness_score',
        dataType: 'numeric',
        description: 'Data completeness score (0-1, 1 = full hierarchy)',
        naturalLanguageTerms: ['completeness', 'data quality score'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'all spending across all tiers',
      'unified hierarchy analysis',
      'spending with data completeness',
      'tier breakdown',
      'complete and incomplete transactions'
    ]
  },

  // ======================
  // DIMENSION TABLES
  // ======================

  {
    tableName: 'dim_hfm_entity',
    description: 'HFM Entity dimension - legal business entities with hierarchy and metadata',
    naturalLanguageTerms: [
      'HFM entities', 'entity dimension', 'entity lookup', 'business units',
      'legal entities', 'entity list', 'entity master data'
    ],
    primaryKey: 'entity_code',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'entity_code',
        dataType: 'varchar',
        description: 'HFM entity code',
        naturalLanguageTerms: ['entity', 'entity code', 'HFM entity'],
        examples: ['LEAsheville', 'LETiger'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_name',
        dataType: 'varchar',
        description: 'Entity display name',
        naturalLanguageTerms: ['entity name', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_type',
        dataType: 'varchar',
        description: 'Entity type classification',
        naturalLanguageTerms: ['entity type', 'type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'parent_entity',
        dataType: 'varchar',
        description: 'Parent entity in hierarchy',
        naturalLanguageTerms: ['parent', 'parent entity'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all HFM entities',
      'entity hierarchy',
      'entity lookup'
    ]
  },

  {
    tableName: 'dim_cost_center',
    description: 'Cost Center dimension - departments and divisions with organizational hierarchy',
    naturalLanguageTerms: [
      'cost centers', 'cost center dimension', 'cost center lookup', 'departments',
      'divisions', 'cost center list', 'cost center master data', 'organizational units'
    ],
    primaryKey: 'cost_center_code',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'cost_center_code',
        dataType: 'varchar',
        description: 'Cost center code',
        naturalLanguageTerms: ['cost center', 'CC', 'department code'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_center_name',
        dataType: 'varchar',
        description: 'Cost center display name',
        naturalLanguageTerms: ['cost center name', 'department name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'Associated HFM entity',
        naturalLanguageTerms: ['entity', 'HFM entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'department_type',
        dataType: 'varchar',
        description: 'Department type classification',
        naturalLanguageTerms: ['department type', 'type'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all cost centers',
      'cost centers by entity',
      'department lookup'
    ]
  },

  {
    tableName: 'dim_commodity',
    description: 'Commodity dimension - product and service categories with spend classification',
    naturalLanguageTerms: [
      'commodities', 'commodity dimension', 'commodity lookup', 'categories',
      'product categories', 'commodity list', 'commodity master data',
      'spend categories', 'category hierarchy'
    ],
    primaryKey: 'commodity_name',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'commodity_name',
        dataType: 'varchar',
        description: 'Commodity name',
        naturalLanguageTerms: ['commodity', 'category', 'commodity name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'commodity_code',
        dataType: 'varchar',
        description: 'Commodity classification code',
        naturalLanguageTerms: ['commodity code', 'code'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'spend_classification',
        dataType: 'varchar',
        description: 'Spend classification: Direct, Indirect, or External Service',
        naturalLanguageTerms: ['classification', 'spend type', 'spend classification'],
        examples: ['Direct', 'Indirect', 'External Service'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'category_group',
        dataType: 'varchar',
        description: 'Higher-level category grouping',
        naturalLanguageTerms: ['category group', 'group'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all commodities',
      'commodities by spend classification',
      'commodity lookup',
      'Direct spend commodities',
      'Indirect spend commodities'
    ]
  },

  {
    tableName: 'dim_supplier',
    description: 'Supplier dimension - vendor master data with classification and performance metrics',
    naturalLanguageTerms: [
      'suppliers', 'supplier dimension', 'supplier lookup', 'vendors',
      'vendor list', 'supplier master data', 'vendor master data',
      'supplier directory'
    ],
    primaryKey: 'supplier_name',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'supplier_name',
        dataType: 'varchar',
        description: 'Supplier name',
        naturalLanguageTerms: ['supplier', 'vendor', 'supplier name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier_code',
        dataType: 'varchar',
        description: 'Supplier code identifier',
        naturalLanguageTerms: ['supplier code', 'code'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'primary_commodity',
        dataType: 'varchar',
        description: 'Primary commodity/category supplied',
        naturalLanguageTerms: ['commodity', 'primary commodity', 'category'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier_type',
        dataType: 'varchar',
        description: 'Supplier type classification',
        naturalLanguageTerms: ['supplier type', 'type'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all suppliers',
      'suppliers by commodity',
      'supplier lookup',
      'vendor directory'
    ]
  },

  {
    tableName: 'dim_hfm_cost_group',
    description: 'HFM Cost Group dimension (Level 2 in hierarchy) - high-level expense categories in HFM hierarchy',
    naturalLanguageTerms: [
      'cost group', 'cost group dimension', 'cost group lookup', 'HFM cost groups',
      'cost group analysis', 'department grouping', 'expense categories',
      'cost group list', 'cost group master data'
    ],
    primaryKey: 'cost_group_code',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'cost_group_code',
        dataType: 'varchar',
        description: 'Cost group code identifier',
        naturalLanguageTerms: ['cost group code', 'code', 'cost group'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'cost_group_name',
        dataType: 'varchar',
        description: 'Cost group display name',
        naturalLanguageTerms: ['cost group name', 'name', 'cost group'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'Associated HFM entity',
        naturalLanguageTerms: ['entity', 'HFM entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Cost group description',
        naturalLanguageTerms: ['description', 'details'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all cost groups',
      'cost groups by entity',
      'Show spending by cost group {name}',
      'cost group lookup'
    ]
  },

  {
    tableName: 'dim_fim_account',
    description: 'FIM Account dimension (Level 3 in hierarchy) - Financial Information Management account classification',
    naturalLanguageTerms: [
      'FIM account', 'FIM account dimension', 'FIM account lookup', 'financial account',
      'account code', 'FIM accounts', 'FIM account list', 'FIM account master data',
      'financial account classification'
    ],
    primaryKey: 'fim_account_code',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'fim_account_code',
        dataType: 'varchar',
        description: 'FIM account code identifier',
        naturalLanguageTerms: ['FIM account code', 'account code', 'code', 'FIM code'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fim_account_name',
        dataType: 'varchar',
        description: 'FIM account display name',
        naturalLanguageTerms: ['FIM account name', 'account name', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'Associated HFM entity',
        naturalLanguageTerms: ['entity', 'HFM entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_cost_group',
        dataType: 'varchar',
        description: 'Parent cost group in hierarchy',
        naturalLanguageTerms: ['cost group', 'HFM cost group', 'parent cost group'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all FIM accounts',
      'FIM accounts by cost group',
      'Analyze FIM account {code}',
      'FIM account lookup'
    ]
  },

  {
    tableName: 'dim_account',
    description: 'GL Account dimension (Level 5 in hierarchy) - General Ledger accounts for detailed transaction categorization',
    naturalLanguageTerms: [
      'GL account', 'GL account dimension', 'GL account lookup', 'general ledger',
      'account number', 'chart of accounts', 'GL accounts', 'account list',
      'GL account master data', 'ledger accounts'
    ],
    primaryKey: 'account_code',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'account_code',
        dataType: 'varchar',
        description: 'GL account code identifier',
        naturalLanguageTerms: ['account code', 'GL code', 'code', 'account number'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'account_name',
        dataType: 'varchar',
        description: 'GL account display name',
        naturalLanguageTerms: ['account name', 'GL account name', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fim_account',
        dataType: 'varchar',
        description: 'Parent FIM account in hierarchy',
        naturalLanguageTerms: ['FIM account', 'parent account', 'parent FIM account'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'account_category',
        dataType: 'varchar',
        description: 'Account category classification',
        naturalLanguageTerms: ['category', 'account category', 'account type'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'list all GL accounts',
      'GL accounts by FIM account',
      'Show transactions for GL account {code}',
      'GL account lookup',
      'chart of accounts'
    ]
  },

  // ======================
  // MATERIALIZED VIEWS
  // ======================

  {
    tableName: 'mv_monthly_spend_by_entity',
    description: 'Materialized view: Pre-aggregated monthly spending by HFM entity',
    naturalLanguageTerms: [
      'monthly entity spend', 'entity monthly totals', 'monthly spending by entity',
      'entity spend by month', 'monthly entity analysis'
    ],
    primaryKey: "id",
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    preferOver: ['fact_full_hierarchy', 'fact_financial_only'],
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity',
        naturalLanguageTerms: ['entity', 'HFM entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_month',
        dataType: 'integer',
        description: 'Fiscal month',
        naturalLanguageTerms: ['month'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total monthly spending',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count', 'count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'monthly spend by entity',
      'entity spending trends',
      'monthly entity totals'
    ]
  },

  {
    tableName: 'mv_commodity_supplier_rollup',
    description: 'Materialized view: Pre-aggregated commodity and supplier spending',
    naturalLanguageTerms: [
      'commodity supplier rollup', 'supplier commodity summary', 'commodity by supplier',
      'supplier by commodity', 'commodity supplier analysis'
    ],
    primaryKey: "id",
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    preferOver: ['fact_full_hierarchy', 'fact_operational_only'],
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'commodity',
        dataType: 'varchar',
        description: 'Commodity category',
        naturalLanguageTerms: ['commodity', 'category'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'supplier',
        dataType: 'varchar',
        description: 'Supplier name',
        naturalLanguageTerms: ['supplier', 'vendor'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spending',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'commodity spending by supplier',
      'supplier commodity breakdown',
      'commodity supplier analysis'
    ]
  },

  {
    tableName: 'mv_quarterly_cost_center',
    description: 'Materialized view: Pre-aggregated quarterly spending by cost center',
    naturalLanguageTerms: [
      'quarterly cost center spend', 'cost center quarterly totals', 'quarterly department spend',
      'cost center by quarter', 'quarterly cost center analysis'
    ],
    primaryKey: "id",
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    preferOver: ['fact_full_hierarchy', 'fact_financial_only'],
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost center code',
        naturalLanguageTerms: ['cost center', 'department'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_quarter',
        dataType: 'integer',
        description: 'Fiscal quarter',
        naturalLanguageTerms: ['quarter', 'Q1', 'Q2', 'Q3', 'Q4'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total quarterly spending',
        naturalLanguageTerms: ['spend', 'total', 'amount'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'transaction_count',
        dataType: 'integer',
        description: 'Number of transactions',
        naturalLanguageTerms: ['transaction count'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'quarterly spend by cost center',
      'cost center quarterly trends',
      'department quarterly totals'
    ]
  },

  {
    tableName: 'mv_data_quality_summary',
    description: 'Materialized view: Data quality and completeness metrics by tier',
    naturalLanguageTerms: [
      'data quality summary', 'data completeness metrics', 'tier statistics',
      'data quality stats', 'completeness by tier'
    ],
    primaryKey: "id",
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'tier',
        dataType: 'varchar',
        description: 'Data tier',
        naturalLanguageTerms: ['tier', 'data tier'],
        examples: ['full', 'financial', 'operational', 'orphan'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'fiscal_year',
        dataType: 'integer',
        description: 'Fiscal year',
        naturalLanguageTerms: ['year', 'fiscal year'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'record_count',
        dataType: 'integer',
        description: 'Number of records in tier',
        naturalLanguageTerms: ['record count', 'count'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spending in tier',
        naturalLanguageTerms: ['spend', 'total'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'completeness_percentage',
        dataType: 'numeric',
        description: 'Data completeness percentage',
        naturalLanguageTerms: ['completeness', 'percentage'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'data quality by tier',
      'completeness statistics',
      'tier distribution',
      'data quality summary'
    ]
  },

  // ======================
  // SEMANTIC/ONTOLOGY TABLES
  // ======================

  {
    tableName: 'semantic_ontology',
    description: 'Semantic ontology - business term definitions and mappings to database fields',
    naturalLanguageTerms: [
      'ontology', 'business terms', 'term definitions',
      'semantic mappings', 'glossary', 'business vocabulary'
    ],
    primaryKey: 'id',
    tableType: 'semantic',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'term',
        dataType: 'varchar',
        description: 'Business term',
        naturalLanguageTerms: ['term', 'word', 'vocabulary'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'definition',
        dataType: 'text',
        description: 'Term definition',
        naturalLanguageTerms: ['definition', 'meaning'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'maps_to_fields',
        dataType: 'jsonb',
        description: 'Database fields mapped to this term',
        naturalLanguageTerms: ['mappings', 'fields'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'synonyms',
        dataType: 'array',
        description: 'Synonyms for the term',
        naturalLanguageTerms: ['synonyms', 'alternatives'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'what does this term mean',
      'find business term definition',
      'term synonyms',
      'term mappings'
    ]
  },

  {
    tableName: 'hierarchy_paths',
    description: 'Hierarchy path data - materialized paths through organizational hierarchies',
    naturalLanguageTerms: [
      'hierarchies', 'org structure', 'hierarchy paths',
      'organizational structure', 'HFM hierarchies', 'entity hierarchies'
    ],
    primaryKey: 'id',
    tableType: 'semantic',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'path_type',
        dataType: 'varchar',
        description: 'Type of hierarchy path',
        naturalLanguageTerms: ['path type', 'hierarchy type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'full_path',
        dataType: 'text',
        description: 'Full hierarchy path',
        naturalLanguageTerms: ['path', 'hierarchy'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'path_level',
        dataType: 'integer',
        description: 'Level in hierarchy',
        naturalLanguageTerms: ['level', 'depth'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity in path',
        naturalLanguageTerms: ['entity'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'entity hierarchy structure',
      'organizational paths',
      'hierarchy navigation'
    ]
  },

  {
    tableName: 'fuzzy_match_patterns',
    description: 'Fuzzy matching patterns - patterns for matching similar supplier names and entities',
    naturalLanguageTerms: [
      'fuzzy matching', 'match patterns', 'similarity patterns',
      'name matching', 'deduplication patterns'
    ],
    primaryKey: 'id',
    tableType: 'semantic',
    evidenceRelevance: 'low',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'pattern_name',
        dataType: 'varchar',
        description: 'Pattern name',
        naturalLanguageTerms: ['pattern', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'source_table',
        dataType: 'varchar',
        description: 'Source table',
        naturalLanguageTerms: ['table', 'source'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'source_field',
        dataType: 'varchar',
        description: 'Source field',
        naturalLanguageTerms: ['field', 'column'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'extraction_regex',
        dataType: 'varchar',
        description: 'Regular expression for matching',
        naturalLanguageTerms: ['regex', 'pattern'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'fuzzy match patterns',
      'name deduplication rules',
      'matching algorithms'
    ]
  },

  {
    tableName: 'entity_relationships',
    description: 'Entity relationship graph - relationships between suppliers, cost centers, commodities, etc.',
    naturalLanguageTerms: [
      'relationships', 'entity graph', 'entity connections',
      'relationship data', 'entity links', 'connections'
    ],
    primaryKey: 'id',
    tableType: 'semantic',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'complex',
    columns: [
      {
        columnName: 'relationship_type',
        dataType: 'varchar',
        description: 'Type of relationship',
        naturalLanguageTerms: ['type', 'relationship type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_from_type',
        dataType: 'varchar',
        description: 'Source entity type',
        naturalLanguageTerms: ['from type', 'source type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_from_name',
        dataType: 'varchar',
        description: 'Source entity name',
        naturalLanguageTerms: ['from name', 'source name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_to_type',
        dataType: 'varchar',
        description: 'Target entity type',
        naturalLanguageTerms: ['to type', 'target type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'entity_to_name',
        dataType: 'varchar',
        description: 'Target entity name',
        naturalLanguageTerms: ['to name', 'target name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'total_amount',
        dataType: 'numeric',
        description: 'Total transaction amount in relationship',
        naturalLanguageTerms: ['amount', 'total'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'entity relationships',
      'connected entities',
      'relationship graph'
    ]
  },

  {
    tableName: 'schema_embeddings',
    description: 'Schema semantic embeddings - vector embeddings of schema elements for semantic search',
    naturalLanguageTerms: [
      'embeddings', 'vector search', 'semantic embeddings',
      'schema vectors', 'AI embeddings'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'element_type',
        dataType: 'varchar',
        description: 'Type of schema element',
        naturalLanguageTerms: ['type', 'element type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'element_name',
        dataType: 'varchar',
        description: 'Name of schema element',
        naturalLanguageTerms: ['name', 'element name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Element description',
        naturalLanguageTerms: ['description'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'natural_language_terms',
        dataType: 'array',
        description: 'Natural language terms',
        naturalLanguageTerms: ['terms', 'keywords'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'semantic search schema',
      'find similar schema elements'
    ]
  },

  {
    tableName: 'data_dictionary',
    description: 'Data dictionary - comprehensive catalog of all data fields with business definitions',
    naturalLanguageTerms: [
      'data dictionary', 'field catalog', 'data catalog',
      'field definitions', 'column dictionary', 'metadata catalog'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'table_name',
        dataType: 'varchar',
        description: 'Table name',
        naturalLanguageTerms: ['table'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'field_name',
        dataType: 'varchar',
        description: 'Field/column name',
        naturalLanguageTerms: ['field', 'column'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'display_name',
        dataType: 'varchar',
        description: 'Business display name',
        naturalLanguageTerms: ['display name', 'business name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Field description',
        naturalLanguageTerms: ['description', 'definition'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'business_rules',
        dataType: 'text',
        description: 'Business rules and validation logic',
        naturalLanguageTerms: ['rules', 'validation'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'what does this field mean',
      'field definitions',
      'data dictionary lookup',
      'find field description'
    ]
  },

  {
    tableName: 'financial_glossary',
    description: 'Financial terms glossary - definitions of financial and manufacturing terms',
    naturalLanguageTerms: [
      'glossary', 'financial terms', 'term definitions',
      'financial glossary', 'business vocabulary', 'term lookup'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'term',
        dataType: 'varchar',
        description: 'Financial term',
        naturalLanguageTerms: ['term', 'word'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'abbreviation',
        dataType: 'varchar',
        description: 'Term abbreviation',
        naturalLanguageTerms: ['abbreviation', 'acronym'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'definition',
        dataType: 'text',
        description: 'Term definition',
        naturalLanguageTerms: ['definition', 'meaning'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'category',
        dataType: 'varchar',
        description: 'Term category',
        naturalLanguageTerms: ['category', 'type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'related_terms',
        dataType: 'array',
        description: 'Related terms',
        naturalLanguageTerms: ['related', 'similar terms'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'what does HFM mean',
      'define financial term',
      'term definitions',
      'glossary lookup'
    ]
  },

  {
    tableName: 'query_patterns',
    description: 'Query pattern library - common query patterns and templates',
    naturalLanguageTerms: [
      'query patterns', 'query templates', 'common queries',
      'query library', 'saved queries'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'pattern_name',
        dataType: 'varchar',
        description: 'Pattern name',
        naturalLanguageTerms: ['pattern', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'natural_language_query',
        dataType: 'text',
        description: 'Natural language query example',
        naturalLanguageTerms: ['query', 'question'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'intent_category',
        dataType: 'varchar',
        description: 'Query intent category',
        naturalLanguageTerms: ['intent', 'category'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'suggested_sql',
        dataType: 'text',
        description: 'Suggested SQL template',
        naturalLanguageTerms: ['SQL', 'template'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'find query pattern',
      'query templates',
      'common query examples'
    ]
  },

  {
    tableName: 'schema_metadata',
    description: 'Schema metadata catalog - metadata about database tables and structure',
    naturalLanguageTerms: [
      'schema metadata', 'table metadata', 'database schema',
      'table catalog', 'schema info'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'table_name',
        dataType: 'varchar',
        description: 'Table name',
        naturalLanguageTerms: ['table'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'display_name',
        dataType: 'varchar',
        description: 'Display name',
        naturalLanguageTerms: ['display name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Table description',
        naturalLanguageTerms: ['description'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'data_source',
        dataType: 'varchar',
        description: 'Data source',
        naturalLanguageTerms: ['source'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'table metadata',
      'schema information',
      'table descriptions'
    ]
  },

  // ======================
  // EVIDENCE/INSIGHT TABLES
  // ======================

  {
    tableName: 'ai_insights',
    description: 'AI-generated insights - procurement and spending insights with evidence and recommendations',
    naturalLanguageTerms: [
      'insights', 'AI insights', 'recommendations',
      'procurement insights', 'cost savings', 'opportunities'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'high',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'title',
        dataType: 'varchar',
        description: 'Insight title',
        naturalLanguageTerms: ['title', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Insight description',
        naturalLanguageTerms: ['description', 'summary'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'category',
        dataType: 'varchar',
        description: 'Insight category',
        naturalLanguageTerms: ['category', 'type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'savings_amount',
        dataType: 'numeric',
        description: 'Potential savings amount',
        naturalLanguageTerms: ['savings', 'amount', 'opportunity'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'confidence',
        dataType: 'numeric',
        description: 'Confidence score',
        naturalLanguageTerms: ['confidence', 'certainty'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Insight status',
        naturalLanguageTerms: ['status', 'state'],
        examples: ['approved', 'pending', 'rejected'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'Associated HFM entity',
        naturalLanguageTerms: ['entity', 'business unit'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'approved insights',
      'pending insights',
      'insights by category',
      'high confidence insights',
      'insights for entity'
    ]
  },

  {
    tableName: 'insight_evidence_files',
    description: 'Evidence files for insights - CSV/Excel files with detailed evidence data',
    naturalLanguageTerms: [
      'evidence files', 'insight evidence', 'supporting data',
      'evidence documents', 'backup files'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'high',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'insight_id',
        dataType: 'integer',
        description: 'Related insight ID',
        naturalLanguageTerms: ['insight', 'insight ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'evidence_type',
        dataType: 'varchar',
        description: 'Type of evidence',
        naturalLanguageTerms: ['type', 'evidence type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'file_path',
        dataType: 'text',
        description: 'File path',
        naturalLanguageTerms: ['path', 'file'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'record_count',
        dataType: 'integer',
        description: 'Number of records in file',
        naturalLanguageTerms: ['record count', 'rows'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'total_spend',
        dataType: 'numeric',
        description: 'Total spend in evidence',
        naturalLanguageTerms: ['total', 'spend'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'evidence for insight',
      'evidence files',
      'supporting documentation'
    ]
  },

  {
    tableName: 'insight_audit_log',
    description: 'Insight audit log - tracks all changes and actions on insights',
    naturalLanguageTerms: [
      'audit log', 'change history', 'insight history',
      'audit trail', 'changes log'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'low',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'insight_id',
        dataType: 'integer',
        description: 'Related insight ID',
        naturalLanguageTerms: ['insight', 'insight ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'action',
        dataType: 'varchar',
        description: 'Action performed',
        naturalLanguageTerms: ['action', 'change'],
        examples: ['created', 'updated', 'approved', 'rejected'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'reason',
        dataType: 'text',
        description: 'Reason for action',
        naturalLanguageTerms: ['reason', 'notes'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'deleted_by',
        dataType: 'varchar',
        description: 'User who performed action',
        naturalLanguageTerms: ['user', 'actor'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'audit history for insight',
      'who changed this insight',
      'insight change log'
    ]
  },

  {
    tableName: 'insight_changelog',
    description: 'Insight change tracking - detailed changelog for insight modifications',
    naturalLanguageTerms: [
      'changelog', 'change tracking', 'modification history',
      'version history', 'changes'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'low',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'insight_id',
        dataType: 'integer',
        description: 'Related insight ID',
        naturalLanguageTerms: ['insight', 'insight ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'change_type',
        dataType: 'varchar',
        description: 'Type of change',
        naturalLanguageTerms: ['type', 'change type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'pre_savings',
        dataType: 'numeric',
        description: 'Savings before change',
        naturalLanguageTerms: ['before', 'previous savings'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'post_savings',
        dataType: 'numeric',
        description: 'Savings after change',
        naturalLanguageTerms: ['after', 'new savings'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'insight change history',
      'savings changes',
      'modification log'
    ]
  },

  {
    tableName: 'insight_history',
    description: 'Historical snapshots of insights - point-in-time versions',
    naturalLanguageTerms: [
      'insight history', 'historical versions', 'snapshots',
      'version history', 'past versions'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'low',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'insight_id',
        dataType: 'integer',
        description: 'Related insight ID',
        naturalLanguageTerms: ['insight', 'insight ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'snapshot_data',
        dataType: 'jsonb',
        description: 'Historical snapshot data',
        naturalLanguageTerms: ['snapshot', 'data'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'change_reason',
        dataType: 'varchar',
        description: 'Reason for snapshot',
        naturalLanguageTerms: ['reason'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'historical versions',
      'insight snapshots',
      'past versions'
    ]
  },

  {
    tableName: 'verification_reports',
    description: 'Insight verification reports - AI-powered verification of insight accuracy',
    naturalLanguageTerms: [
      'verification', 'validation reports', 'accuracy check',
      'verification results', 'validation'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'insight_id',
        dataType: 'integer',
        description: 'Related insight ID',
        naturalLanguageTerms: ['insight', 'insight ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'claim_valid',
        dataType: 'boolean',
        description: 'Whether claim is valid',
        naturalLanguageTerms: ['valid', 'verified'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'confidence',
        dataType: 'numeric',
        description: 'Verification confidence',
        naturalLanguageTerms: ['confidence', 'certainty'],
        aggregatable: true,
        filterable: true
      },
      {
        columnName: 'validation_status',
        dataType: 'varchar',
        description: 'Validation status',
        naturalLanguageTerms: ['status'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'verification results',
      'validated insights',
      'verification status'
    ]
  },

  {
    tableName: 'validation_logs',
    description: 'Data validation logs - tracks data quality and validation checks',
    naturalLanguageTerms: [
      'validation logs', 'data quality logs', 'validation checks',
      'quality logs', 'validation history'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'check_name',
        dataType: 'varchar',
        description: 'Name of validation check',
        naturalLanguageTerms: ['check', 'validation'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'severity',
        dataType: 'varchar',
        description: 'Issue severity',
        naturalLanguageTerms: ['severity', 'level'],
        examples: ['error', 'warning', 'info'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Check status',
        naturalLanguageTerms: ['status'],
        examples: ['passed', 'failed'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'details',
        dataType: 'text',
        description: 'Details of validation result',
        naturalLanguageTerms: ['details', 'message'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'validation errors',
      'data quality issues',
      'validation results'
    ]
  },

  // Continue in next part due to size...

  // ======================
  // CHAT/CONTEXT TABLES
  // ======================

  {
    tableName: 'chat_messages',
    description: 'Chat conversation messages - user and AI messages in chat sessions',
    naturalLanguageTerms: [
      'chat messages', 'conversation messages', 'chat history',
      'message log', 'chat data'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'session_id',
        dataType: 'varchar',
        description: 'Chat session ID',
        naturalLanguageTerms: ['session', 'chat ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'message_id',
        dataType: 'varchar',
        description: 'Unique message ID',
        naturalLanguageTerms: ['message ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'role',
        dataType: 'varchar',
        description: 'Message role (user/assistant)',
        naturalLanguageTerms: ['role', 'sender'],
        examples: ['user', 'assistant'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'content',
        dataType: 'text',
        description: 'Message content',
        naturalLanguageTerms: ['content', 'message', 'text'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'chat history',
      'messages in session',
      'user messages'
    ]
  },

  {
    tableName: 'saved_chats',
    description: 'Saved chat sessions - bookmarked and saved conversations',
    naturalLanguageTerms: [
      'saved chats', 'saved conversations', 'bookmarked chats',
      'chat sessions', 'saved sessions'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'title',
        dataType: 'varchar',
        description: 'Chat title',
        naturalLanguageTerms: ['title', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'messages',
        dataType: 'jsonb',
        description: 'Chat messages',
        naturalLanguageTerms: ['messages', 'conversation'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'user_id',
        dataType: 'varchar',
        description: 'User ID',
        naturalLanguageTerms: ['user'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'saved chats',
      'my saved conversations',
      'bookmarked chats'
    ]
  },

  {
    tableName: 'chat_folders',
    description: 'Chat organization folders - folders for organizing saved chats',
    naturalLanguageTerms: [
      'chat folders', 'folders', 'chat organization',
      'conversation folders'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'name',
        dataType: 'varchar',
        description: 'Folder name',
        naturalLanguageTerms: ['name', 'folder name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'user_id',
        dataType: 'varchar',
        description: 'User ID',
        naturalLanguageTerms: ['user'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'my folders',
      'chat folders'
    ]
  },

  {
    tableName: 'conversation_context',
    description: 'Conversation context tracking - entities and topics discussed in conversations',
    naturalLanguageTerms: [
      'conversation context', 'chat context', 'discussion topics',
      'context tracking'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'session_id',
        dataType: 'varchar',
        description: 'Session ID',
        naturalLanguageTerms: ['session'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'suppliers',
        dataType: 'array',
        description: 'Suppliers mentioned',
        naturalLanguageTerms: ['suppliers'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'cost_centers',
        dataType: 'array',
        description: 'Cost centers mentioned',
        naturalLanguageTerms: ['cost centers'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'conversation context',
      'entities discussed'
    ]
  },

  {
    tableName: 'conversation_episodes',
    description: 'Conversation episodes - grouped conversation topics and threads',
    naturalLanguageTerms: [
      'conversation episodes', 'chat episodes', 'conversation sessions'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'conversation_id',
        dataType: 'varchar',
        description: 'Conversation ID',
        naturalLanguageTerms: ['conversation'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'topic_summary',
        dataType: 'text',
        description: 'Topic summary',
        naturalLanguageTerms: ['topic', 'summary'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'conversation episodes'
    ]
  },

  {
    tableName: 'conversation_history',
    description: 'Conversation history - full history of all conversations',
    naturalLanguageTerms: [
      'conversation history', 'chat history', 'message history'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'thread_id',
        dataType: 'varchar',
        description: 'Thread ID',
        naturalLanguageTerms: ['thread'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'content',
        dataType: 'text',
        description: 'Message content',
        naturalLanguageTerms: ['content', 'message'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'conversation history'
    ]
  },

  {
    tableName: 'user_conversation_profiles',
    description: 'User conversation preferences and patterns - personalization data',
    naturalLanguageTerms: [
      'user profiles', 'user preferences', 'conversation profiles',
      'user settings'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'user_id',
        dataType: 'varchar',
        description: 'User ID',
        naturalLanguageTerms: ['user'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'preferred_agent',
        dataType: 'varchar',
        description: 'Preferred agent type',
        naturalLanguageTerms: ['agent', 'preference'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'user preferences'
    ]
  },

  {
    tableName: 'user_chat_sessions',
    description: 'User chat sessions - tracks user chat sessions',
    naturalLanguageTerms: [
      'chat sessions', 'user sessions', 'active sessions'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'session_id',
        dataType: 'varchar',
        description: 'Session ID',
        naturalLanguageTerms: ['session'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'user_id',
        dataType: 'varchar',
        description: 'User ID',
        naturalLanguageTerms: ['user'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'user sessions'
    ]
  },

  {
    tableName: 'message_feedback',
    description: 'Message feedback - user ratings and feedback on AI responses',
    naturalLanguageTerms: [
      'message feedback', 'user feedback', 'ratings',
      'message ratings'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'message_id',
        dataType: 'varchar',
        description: 'Message ID',
        naturalLanguageTerms: ['message'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'rating',
        dataType: 'varchar',
        description: 'User rating',
        naturalLanguageTerms: ['rating', 'score'],
        examples: ['positive', 'negative'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'message feedback',
      'user ratings'
    ]
  },

  {
    tableName: 'evidence_references',
    description: 'Evidence references in chat - links between chat messages and evidence',
    naturalLanguageTerms: [
      'evidence references', 'chat evidence', 'evidence links'
    ],
    primaryKey: 'id',
    tableType: 'chat',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'evidence_id',
        dataType: 'varchar',
        description: 'Evidence ID',
        naturalLanguageTerms: ['evidence'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'message_id',
        dataType: 'varchar',
        description: 'Message ID',
        naturalLanguageTerms: ['message'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'evidence_type',
        dataType: 'varchar',
        description: 'Evidence type',
        naturalLanguageTerms: ['type'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'evidence for message',
      'message evidence'
    ]
  },

  {
    tableName: 'stored_message_data',
    description: 'Stored message data - cached query results and response data',
    naturalLanguageTerms: [
      'message data', 'cached data', 'stored responses'
    ],
    primaryKey: 'message_id',
    tableType: 'chat',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'message_id',
        dataType: 'varchar',
        description: 'Message ID',
        naturalLanguageTerms: ['message'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'sql_query',
        dataType: 'text',
        description: 'SQL query',
        naturalLanguageTerms: ['SQL', 'query'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'response_data',
        dataType: 'jsonb',
        description: 'Response data',
        naturalLanguageTerms: ['response', 'data'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'stored message data'
    ]
  },

  // ======================
  // JOB/QUEUE TABLES
  // ======================

  {
    tableName: 'job_queue',
    description: 'Job queue - background job processing queue',
    naturalLanguageTerms: [
      'job queue', 'background jobs', 'job processing',
      'task queue'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'job_id',
        dataType: 'varchar',
        description: 'Job ID',
        naturalLanguageTerms: ['job ID'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'job_type',
        dataType: 'varchar',
        description: 'Job type',
        naturalLanguageTerms: ['type', 'job type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Job status',
        naturalLanguageTerms: ['status', 'state'],
        examples: ['pending', 'running', 'completed', 'failed'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'pending jobs',
      'failed jobs',
      'job status'
    ]
  },

  {
    tableName: 'bulk_insight_jobs',
    description: 'Bulk insight generation jobs - tracks bulk insight generation tasks',
    naturalLanguageTerms: [
      'bulk jobs', 'insight generation jobs', 'batch jobs',
      'bulk insight generation'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Job status',
        naturalLanguageTerms: ['status'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'analysis_type',
        dataType: 'varchar',
        description: 'Analysis type',
        naturalLanguageTerms: ['type', 'analysis'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'bulk job status',
      'insight generation jobs'
    ]
  },

  {
    tableName: 'insight_generation_jobs',
    description: 'Insight generation jobs - individual insight generation task tracking',
    naturalLanguageTerms: [
      'generation jobs', 'insight jobs', 'generation tasks'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Job status',
        naturalLanguageTerms: ['status'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'generation job status'
    ]
  },

  {
    tableName: 'query_workflows',
    description: 'Query workflow execution - tracks query pipeline execution',
    naturalLanguageTerms: [
      'query workflows', 'workflow execution', 'query processing'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'query',
        dataType: 'text',
        description: 'Query text',
        naturalLanguageTerms: ['query'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'status',
        dataType: 'varchar',
        description: 'Workflow status',
        naturalLanguageTerms: ['status'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'workflow status'
    ]
  },

  // ======================
  // CATALOG TABLES
  // ======================

  {
    tableName: 'semantic_catalog_objects',
    description: 'Semantic catalog objects - database objects in semantic catalog',
    naturalLanguageTerms: [
      'catalog objects', 'database objects', 'semantic catalog'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'object_name',
        dataType: 'varchar',
        description: 'Object name',
        naturalLanguageTerms: ['object', 'name'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'object_type',
        dataType: 'varchar',
        description: 'Object type',
        naturalLanguageTerms: ['type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Object description',
        naturalLanguageTerms: ['description'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'catalog objects',
      'database objects'
    ]
  },

  {
    tableName: 'semantic_catalog_facts',
    description: 'Semantic catalog facts - business facts in semantic catalog',
    naturalLanguageTerms: [
      'catalog facts', 'business facts', 'semantic facts'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Fact description',
        naturalLanguageTerms: ['description', 'fact'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'category',
        dataType: 'varchar',
        description: 'Fact category',
        naturalLanguageTerms: ['category'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'business facts',
      'catalog facts'
    ]
  },

  {
    tableName: 'semantic_catalog_examples',
    description: 'Semantic catalog examples - example queries and use cases',
    naturalLanguageTerms: [
      'catalog examples', 'query examples', 'example queries'
    ],
    primaryKey: 'id',
    tableType: 'metadata',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: true,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'query_text',
        dataType: 'text',
        description: 'Example query',
        naturalLanguageTerms: ['query', 'example'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'description',
        dataType: 'text',
        description: 'Example description',
        naturalLanguageTerms: ['description'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'example queries',
      'catalog examples'
    ]
  },

  // ======================
  // OTHER TABLES
  // ======================

  {
    tableName: 'artifacts',
    description: 'Chat artifacts - generated charts, reports, and visualizations',
    naturalLanguageTerms: [
      'artifacts', 'generated artifacts', 'charts', 'reports'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'medium',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'type',
        dataType: 'varchar',
        description: 'Artifact type',
        naturalLanguageTerms: ['type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'title',
        dataType: 'varchar',
        description: 'Artifact title',
        naturalLanguageTerms: ['title'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'generated artifacts',
      'charts and reports'
    ]
  },

  {
    tableName: 'file_uploads',
    description: 'File uploads - user uploaded files and documents',
    naturalLanguageTerms: [
      'file uploads', 'uploaded files', 'documents', 'attachments'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'file_id',
        dataType: 'varchar',
        description: 'File ID',
        naturalLanguageTerms: ['file'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'original_filename',
        dataType: 'varchar',
        description: 'Original filename',
        naturalLanguageTerms: ['filename'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'uploaded files'
    ]
  },

  {
    tableName: 'notifications',
    description: 'User notifications - system notifications and alerts',
    naturalLanguageTerms: [
      'notifications', 'alerts', 'system notifications'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'type',
        dataType: 'varchar',
        description: 'Notification type',
        naturalLanguageTerms: ['type'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'message',
        dataType: 'text',
        description: 'Notification message',
        naturalLanguageTerms: ['message'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'my notifications',
      'unread notifications'
    ]
  },

  {
    tableName: 'notification_user_read_status',
    description: 'Notification read status - tracks which notifications users have read',
    naturalLanguageTerms: [
      'read status', 'notification status', 'read notifications'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'notification_id',
        dataType: 'integer',
        description: 'Notification ID',
        naturalLanguageTerms: ['notification'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'read notifications'
    ]
  },

  {
    tableName: 'business_rules_feedback',
    description: 'Business rules feedback - user feedback on business rules and validations',
    naturalLanguageTerms: [
      'business rules feedback', 'user feedback', 'rule feedback'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'topic',
        dataType: 'varchar',
        description: 'Feedback topic',
        naturalLanguageTerms: ['topic'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'message',
        dataType: 'text',
        description: 'Feedback message',
        naturalLanguageTerms: ['message', 'feedback'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'user feedback'
    ]
  },

  {
    tableName: 'query_cache',
    description: 'Query result cache - cached query results for performance',
    naturalLanguageTerms: [
      'query cache', 'cached queries', 'cache'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'query_hash',
        dataType: 'varchar',
        description: 'Query hash',
        naturalLanguageTerms: ['hash'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'query_text',
        dataType: 'text',
        description: 'Query text',
        naturalLanguageTerms: ['query'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'cached queries'
    ]
  },

  {
    tableName: 'query_results_cache',
    description: 'Query results cache - detailed cache of query execution results',
    naturalLanguageTerms: [
      'results cache', 'query results', 'cached results'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'data_reference',
        dataType: 'varchar',
        description: 'Data reference key',
        naturalLanguageTerms: ['reference'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'sql_query',
        dataType: 'text',
        description: 'SQL query',
        naturalLanguageTerms: ['SQL', 'query'],
        aggregatable: false,
        filterable: false
      }
    ],
    commonQueries: [
      'cached results'
    ]
  },

  {
    tableName: 'query_history',
    description: 'Query execution history - log of all queries executed',
    naturalLanguageTerms: [
      'query history', 'query log', 'execution history'
    ],
    primaryKey: 'id',
    tableType: 'system',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: false
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'query',
        dataType: 'text',
        description: 'Query text',
        naturalLanguageTerms: ['query'],
        aggregatable: false,
        filterable: false
      },
      {
        columnName: 'success',
        dataType: 'boolean',
        description: 'Query success status',
        naturalLanguageTerms: ['success', 'status'],
        aggregatable: false,
        filterable: true
      }
    ],
    commonQueries: [
      'query history',
      'failed queries'
    ]
  },

  {
    tableName: 'financial_data',
    description: 'Generic financial data table - general purpose financial transactions',
    naturalLanguageTerms: [
      'financial data', 'finance data', 'financial transactions'
    ],
    primaryKey: 'id',
    tableType: 'transaction',
    evidenceRelevance: 'low',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: true,
      fuzzyMatch: true,
      semanticSearch: true,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity',
        naturalLanguageTerms: ['entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount',
        dataType: 'numeric',
        description: 'Transaction amount',
        naturalLanguageTerms: ['amount'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'financial transactions'
    ]
  },

  {
    tableName: 'coupaspending_backup_pre_dedup',
    description: 'Coupa spending backup (pre-deduplication) - historical backup before deduplication',
    naturalLanguageTerms: [
      'backup data', 'pre-dedup data', 'coupa backup'
    ],
    primaryKey: 'id',
    tableType: 'transaction',
    evidenceRelevance: 'none',
    aggregationStrategy: 'dynamic',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'hfm_entity',
        dataType: 'varchar',
        description: 'HFM entity',
        naturalLanguageTerms: ['entity'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'amount',
        dataType: 'numeric',
        description: 'Transaction amount',
        naturalLanguageTerms: ['amount'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'backup coupa data'
    ]
  },

  {
    tableName: 'cost_center_efficiency_metrics',
    description: 'Cost center efficiency metrics - KPIs and efficiency measurements by cost center',
    naturalLanguageTerms: [
      'cost center efficiency', 'efficiency metrics', 'cost center KPIs',
      'department efficiency', 'efficiency analysis'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    // preferOver removed - raw tables (coupaspending) have priority per Data Source Priority Rule
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'simple',
    columns: [
      {
        columnName: 'cost_center',
        dataType: 'varchar',
        description: 'Cost center code',
        naturalLanguageTerms: ['cost center', 'department'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'efficiency_score',
        dataType: 'numeric',
        description: 'Efficiency score',
        naturalLanguageTerms: ['efficiency', 'score'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'cost center efficiency',
      'efficiency metrics',
      'department performance'
    ]
  },

  {
    tableName: 'temporal_spend_trends',
    description: 'Temporal spend trends - time-series spending trend analysis',
    naturalLanguageTerms: [
      'spend trends', 'temporal trends', 'time series',
      'spending patterns', 'trend analysis'
    ],
    primaryKey: 'id',
    tableType: 'aggregated',
    evidenceRelevance: 'high',
    aggregationStrategy: 'precomputed',
    searchCapabilities: {
      fullText: false,
      fuzzyMatch: false,
      semanticSearch: false,
      exactMatch: true
    },
    queryComplexity: 'moderate',
    columns: [
      {
        columnName: 'period',
        dataType: 'varchar',
        description: 'Time period',
        naturalLanguageTerms: ['period', 'time'],
        aggregatable: false,
        filterable: true
      },
      {
        columnName: 'trend_value',
        dataType: 'numeric',
        description: 'Trend value',
        naturalLanguageTerms: ['value', 'trend'],
        aggregatable: true,
        filterable: true
      }
    ],
    commonQueries: [
      'spending trends',
      'temporal analysis',
      'time series trends'
    ]
  }

]

/**
 * Query pattern templates for common questions
 */
export const QUERY_PATTERNS: QueryPattern[] = [
  {
    patternId: 'monthly_total_spend',
    naturalLanguagePatterns: [
      'total spend for',
      'what was the total spend',
      'overall spend for',
      'total spending in',
      'how much was spent in',
      'monthly total spend',
      'spend for the month',
      'total for'
    ],
    description: 'Calculate total spend for a specific month and year',
    sqlTemplate: `
      SELECT 
        COUNT(*) as transaction_count,
        SUM(baan_reporting_total) as total_spend
      FROM procurement_to_pay
      WHERE baan_year = {{year}} AND baan_month = {{month}}
    `,
    requiredTables: ['procurement_to_pay'],
    requiredParameters: ['year', 'month'],
    examples: [
      'What was the total spend for March 2024?',
      'Total spending in April 2024',
      'How much was spent in March?',
      'What is the overall spend for March 2024?'
    ]
  },
  {
    patternId: 'top_suppliers_by_spend',
    naturalLanguagePatterns: [
      'top suppliers by spend',
      'top 10 suppliers',
      'highest spending suppliers',
      'supplier ranking by spend',
      'biggest suppliers',
      'largest suppliers by amount'
    ],
    description: 'Find top N suppliers ranked by total spending',
    sqlTemplate: `
      SELECT supplier, SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
      GROUP BY supplier
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['limit', 'year'],
    examples: [
      'Show me top 10 suppliers by spend',
      'What are the top 5 suppliers for 2024?',
      'List highest spending vendors'
    ]
  },
  {
    patternId: 'spending_by_cost_center',
    naturalLanguagePatterns: [
      'spending by cost center',
      'cost center breakdown',
      'department spending',
      'spend per cost center',
      'cost center totals'
    ],
    description: 'Aggregate spending by cost center/department',
    sqlTemplate: `
      SELECT cost_center, SUM(amount) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY cost_center
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show spending by cost center',
      'Which departments spent the most in 2024?',
      'Cost center spend breakdown'
    ]
  },
  {
    patternId: 'quarterly_trend',
    naturalLanguagePatterns: [
      'quarterly trend',
      'spend by quarter',
      'Q1 vs Q2',
      'quarterly comparison',
      'quarter over quarter',
      'quarterly transaction volume',
      'quarterly volume',
      'quarterly spending',
      'quarterly analysis',
      'transactions by quarter',
      'volume by quarter',
      'quarters had the most spending'
    ],
    description: 'Analyze spending trends across quarters',
    sqlTemplate: `
      SELECT quarter, SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
      GROUP BY quarter
      ORDER BY quarter
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show quarterly spending trends',
      'Compare Q1 and Q2 spending',
      'What is the spend by quarter?'
    ]
  },
  {
    patternId: 'monthly_spend_trend',
    naturalLanguagePatterns: [
      'monthly spend',
      'spending by month',
      'month by month',
      'monthly breakdown',
      'spend per month',
      'monthly totals',
      'monthly spending trend',
      'highest spending months',
      'top spending months',
      'best months',
      'worst months',
      'spending months'
    ],
    description: 'Analyze spending trends across months',
    sqlTemplate: `
      SELECT 
        fiscal_year_month as period,
        SUM(amount) as total_spend,
        COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY fiscal_year_month
      ORDER BY fiscal_year_month
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'Show me monthly spend for 2024',
      'Spending by month for 2024',
      'What is the monthly spending trend?',
      'Monthly breakdown of spend in 2024'
    ]
  },
  {
    patternId: 'supplier_commodity_analysis',
    naturalLanguagePatterns: [
      'supplier by commodity',
      'commodity breakdown by supplier',
      'what does supplier provide',
      'supplier commodities'
    ],
    description: 'Show commodity breakdown for specific supplier',
    sqlTemplate: `
      SELECT commodity, SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE supplier ILIKE {{supplier}}
      AND year = {{year}}
      GROUP BY commodity
      ORDER BY total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['supplier', 'year'],
    examples: [
      'What commodities does ILENSYS provide?',
      'Show me spending breakdown by commodity for GRAINGER'
    ]
  },
  {
    patternId: 'suppliers_in_commodity',
    naturalLanguagePatterns: [
      'suppliers in category',
      'suppliers in commodity',
      'suppliers for commodity',
      'show suppliers in',
      'who supplies',
      'industrial gases suppliers',
      'packaging materials suppliers',
      'IT Hardware suppliers',
      'suppliers by category'
    ],
    description: 'Show suppliers in a specific commodity/category',
    sqlTemplate: `
      SELECT 
        supplier,
        commodity,
        SUM(reporting_total) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      WHERE commodity ILIKE {{commodity}}
      AND year = {{year}}
      GROUP BY supplier, commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['commodity', 'year', 'limit'],
    examples: [
      'Show me suppliers in the Industrial Gases category',
      'Who are the suppliers for Packaging Materials?',
      'List IT Hardware suppliers'
    ]
  },
  {
    patternId: 'p2p_match_rate',
    naturalLanguagePatterns: [
      'P2P match rate',
      'procurement reconciliation',
      'matched vs unmatched',
      'matching percentage',
      'reconciliation status'
    ],
    description: 'Calculate procure-to-pay matching rate',
    sqlTemplate: `
      SELECT 
        match_status,
        COUNT(*) as transaction_count,
        SUM(baan_amount) as baan_total,
        SUM(coupa_amount) as coupa_total
      FROM procurement_to_pay
      GROUP BY match_status
    `,
    requiredTables: ['procurement_to_pay'],
    requiredParameters: [],
    examples: [
      'What is the P2P match rate?',
      'Show reconciliation status',
      'How many unmatched transactions?'
    ]
  },
  {
    patternId: 'top_commodities_by_spend',
    naturalLanguagePatterns: [
      'top commodities',
      'commodity spending',
      'highest commodity spend',
      'commodity ranking',
      'top categories',
      'spending by commodity',
      'spending by category',
      'spend by category',
      'category spending',
      'category breakdown',
      'show spending by category'
    ],
    description: 'Find top N commodities ranked by total spending',
    sqlTemplate: `
      SELECT commodity, SUM(reporting_total) as total_spend, COUNT(*) as transaction_count, COUNT(DISTINCT supplier) as supplier_count
      FROM baanspending
      WHERE year = {{year}} AND location = 'Asheville NC' AND commodity IS NOT NULL
      GROUP BY commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['limit', 'year'],
    examples: [
      'Show me top 10 commodities by spend',
      'What are the highest spending categories in 2024?',
      'List top commodity expenses',
      'Show spending by category for 2024'
    ]
  },
  {
    patternId: 'spending_by_account',
    naturalLanguagePatterns: [
      'spending by account',
      'account breakdown',
      'GL account spending',
      'spend per account',
      'account totals',
      'expense by account'
    ],
    description: 'Aggregate spending by GL account',
    sqlTemplate: `
      SELECT account, SUM(amount) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY account
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show spending by account',
      'Which GL accounts had the most spend in 2024?',
      'Account spend breakdown'
    ]
  },
  {
    patternId: 'spending_by_hfm_entity',
    naturalLanguagePatterns: [
      'spending by entity',
      'entity breakdown',
      'HFM entity spending',
      'spend per entity',
      'entity totals',
      'business unit spending'
    ],
    description: 'Aggregate spending by HFM entity',
    sqlTemplate: `
      SELECT hfm_entity, SUM(amount) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY hfm_entity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show spending by HFM entity',
      'Which entities spent the most in 2024?',
      'Entity spend breakdown'
    ]
  },
  {
    patternId: 'spending_by_cost_group',
    naturalLanguagePatterns: [
      'spending by cost group',
      'cost group breakdown',
      'HFM cost group spending',
      'spend per cost group',
      'cost category totals',
      'expense category spending'
    ],
    description: 'Aggregate spending by HFM cost group',
    sqlTemplate: `
      SELECT hfm_cost_group, SUM(amount) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY hfm_cost_group
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show spending by cost group',
      'Which cost groups had the most spend in 2024?',
      'Cost group spend breakdown'
    ]
  },
  {
    patternId: 'commodity_by_cost_center',
    naturalLanguagePatterns: [
      'commodity by cost center',
      'cost center commodity breakdown',
      'what commodities does department buy',
      'department commodity spending'
    ],
    description: 'Show commodity breakdown for specific cost center',
    sqlTemplate: `
      SELECT 
        b.commodity,
        SUM(b.reporting_total) as total_spend
      FROM baanspending b
      JOIN coupaspending c ON b.supplier = c.reference
      WHERE c.cost_center ILIKE {{cost_center}}
      AND b.year = {{year}}
      GROUP BY b.commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending', 'coupaspending'],
    requiredParameters: ['cost_center', 'year', 'limit'],
    examples: [
      'What commodities does Manufacturing Engineering buy?',
      'Show commodity breakdown for R&D department'
    ]
  },
  {
    patternId: 'account_by_entity',
    naturalLanguagePatterns: [
      'accounts by entity',
      'entity account breakdown',
      'what accounts does entity use',
      'entity account spending'
    ],
    description: 'Show account breakdown for specific HFM entity',
    sqlTemplate: `
      SELECT account, SUM(amount) as total_spend
      FROM coupaspending
      WHERE hfm_entity ILIKE {{hfm_entity}}
      AND fiscal_year_number = {{year}}
      GROUP BY account
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['hfm_entity', 'year', 'limit'],
    examples: [
      'What accounts does LEAsheville use?',
      'Show account breakdown for Asheville entity'
    ]
  },
  {
    patternId: 'monthly_commodity_trend',
    naturalLanguagePatterns: [
      'monthly commodity spending',
      'commodity spending by month',
      'commodity trends over time',
      'monthly commodity trend',
      'commodity spend per month',
      'how commodity spending changed',
      'commodity spending over months'
    ],
    description: 'Analyze commodity spending trends across months',
    sqlTemplate: `
      SELECT 
        fiscal_year_month as period,
        commodity,
        SUM(reporting_total) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY fiscal_year_month, commodity
      ORDER BY fiscal_year_month, total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show monthly commodity spending for 2024',
      'How did IT spending trend over months in 2024?',
      'Commodity trends by month'
    ]
  },
  {
    patternId: 'quarterly_commodity_trend',
    naturalLanguagePatterns: [
      'quarterly commodity spending',
      'commodity by quarter',
      'quarterly commodity trend',
      'commodity spending per quarter'
    ],
    description: 'Analyze commodity spending trends across quarters',
    sqlTemplate: `
      SELECT 
        quarter,
        commodity,
        SUM(reporting_total) as total_spend,
        COUNT(*) as transaction_count
      FROM baanspending
      WHERE year = {{year}}
      GROUP BY quarter, commodity
      ORDER BY quarter, total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show quarterly commodity spending for 2024',
      'Commodity spend by quarter'
    ]
  },
  {
    patternId: 'monthly_account_trend',
    naturalLanguagePatterns: [
      'monthly account spending',
      'account spending by month',
      'account trends over time',
      'monthly FIM account trend',
      'account spend per month',
      'how account spending changed'
    ],
    description: 'Analyze FIM account spending trends across months',
    sqlTemplate: `
      SELECT 
        fiscal_year_month as period,
        account as fim_account,
        SUM(amount) as total_spend,
        COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY fiscal_year_month, account
      ORDER BY fiscal_year_month, total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'Show monthly account spending for 2024',
      'How did FIM account 50000 trend over months?',
      'Account trends by month'
    ]
  },
  {
    patternId: 'quarterly_account_trend',
    naturalLanguagePatterns: [
      'quarterly account spending',
      'account by quarter',
      'quarterly FIM account trend',
      'account spending per quarter'
    ],
    description: 'Analyze FIM account spending trends across quarters',
    sqlTemplate: `
      SELECT 
        quarter,
        account as fim_account,
        SUM(amount) as total_spend,
        COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY quarter, account
      ORDER BY quarter, total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'Show quarterly account spending for 2024',
      'FIM account spend by quarter'
    ]
  },
  {
    patternId: 'monthly_entity_trend',
    naturalLanguagePatterns: [
      'monthly entity spending',
      'entity spending by month',
      'entity trends over time',
      'monthly HFM entity trend'
    ],
    description: 'Analyze HFM entity spending trends across months',
    sqlTemplate: `
      SELECT 
        fiscal_year_month as period,
        hfm_entity,
        SUM(amount) as total_spend,
        COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY fiscal_year_month, hfm_entity
      ORDER BY fiscal_year_month, total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'Show monthly entity spending for 2024',
      'How did LEAsheville spending trend over months?',
      'Entity trends by month'
    ]
  },
  {
    patternId: 'entity_total_spend',
    naturalLanguagePatterns: [
      'total spend for',
      'total spending for',
      'what is our total spend for',
      'entity total spend',
      'entity spending total',
      'total spend LEAsheville',
      'total spend LETiger',
      'total entity spend',
      'overall spend for entity'
    ],
    description: 'Calculate total spending for a specific HFM entity from Coupa financial data',
    sqlTemplate: `
      SELECT hfm_entity, SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend, COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}} AND hfm_entity IS NOT NULL AND hfm_entity != ''
      GROUP BY hfm_entity
      ORDER BY total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'What is our total spend for LEAsheville?',
      'Total spending for LETiger',
      'Show me entity total spend'
    ]
  },
  {
    patternId: 'cost_group_total_spend',
    naturalLanguagePatterns: [
      'total Manufacturing Overhead spending',
      'Manufacturing Overhead spending',
      'total R&D spending',
      'R&D spending',
      'total G&A spending',
      'G&A spending',
      'Service Overhead spending',
      'Marketing spending',
      'total cost group spending',
      'cost group total',
      'overhead spending',
      'what is our Manufacturing Overhead',
      'what is our R&D',
      'what is our G&A',
      'show me Manufacturing Overhead',
      'show me R&D spending',
      'show me Marketing spending'
    ],
    description: 'Calculate total spending for HFM cost groups (Manufacturing Overhead, R&D, G&A, etc.) from Coupa financial data',
    sqlTemplate: `
      SELECT hfm_cost_group, SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend, COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}} AND hfm_cost_group IS NOT NULL
      GROUP BY hfm_cost_group
      ORDER BY total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'What is our total Manufacturing Overhead spending?',
      'Show me total R&D spending',
      'What is our G&A spending?',
      'What is our Service Overhead spending?',
      'Show me Marketing spending breakdown'
    ]
  },
  {
    patternId: 'top_commodities_unified',
    naturalLanguagePatterns: [
      'top commodities',
      'top 5 commodities',
      'top 10 commodities',
      'highest spending commodities',
      'commodity ranking',
      'biggest commodity spend',
      'what are the top commodities'
    ],
    description: 'Find top N commodities ranked by total spending from Baan ERP data',
    sqlTemplate: `
      SELECT commodity, SUM(reporting_total) as total_spend, COUNT(*) as transaction_count, COUNT(DISTINCT supplier) as supplier_count
      FROM baanspending
      WHERE year = {{year}} AND location = 'Asheville NC' AND commodity IS NOT NULL AND commodity != ''
      GROUP BY commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['limit', 'year'],
    examples: [
      'What are the top 5 commodities?',
      'Show me top 10 commodities by spend',
      'List highest spending commodity categories'
    ]
  },
  {
    patternId: 'hfm_entity_breakdown_unified',
    naturalLanguagePatterns: [
      'breakdown by entity',
      'spending by entity',
      'entity breakdown',
      'HFM entity spending',
      'spend by HFM entity',
      'entity spend breakdown',
      'break down spending by entity'
    ],
    description: 'Aggregate spending breakdown by HFM entity from Coupa financial data',
    sqlTemplate: `
      SELECT hfm_entity, SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend, COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}} AND hfm_entity IS NOT NULL AND hfm_entity != ''
      GROUP BY hfm_entity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Break down spending by HFM entity',
      'Show me entity spend breakdown',
      'What is the spending by entity?'
    ]
  },
  {
    patternId: 'commodity_breakdown_unified',
    naturalLanguagePatterns: [
      'spending breakdown by commodity',
      'commodity breakdown',
      'breakdown by commodity',
      'commodity spending breakdown',
      'show spending by commodity',
      'spending by category',
      'category breakdown'
    ],
    description: 'Comprehensive commodity spending breakdown from Baan ERP data',
    sqlTemplate: `
      SELECT 
        commodity,
        SUM(reporting_total) as total_spend,
        COUNT(*) as transaction_count,
        ROUND(AVG(reporting_total), 2) as avg_transaction
      FROM baanspending
      WHERE year = {{year}} 
        AND commodity IS NOT NULL 
        AND commodity != ''
      GROUP BY commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show spending breakdown by commodity',
      'What is the commodity spending breakdown?',
      'Break down spending by category'
    ]
  },
  {
    patternId: 'monthly_spending_unified',
    naturalLanguagePatterns: [
      'monthly spending',
      'show monthly spending',
      'spending by month',
      'monthly breakdown',
      'month by month spending',
      'monthly totals',
      'monthly spend for 2024'
    ],
    description: 'Monthly spending breakdown from P2P reconciliation data',
    sqlTemplate: `
      SELECT 
        baan_month as month,
        SUM(baan_reporting_total) as total_spend,
        COUNT(*) as transaction_count
      FROM procurement_to_pay
      WHERE baan_year = {{year}}
      GROUP BY baan_month
      ORDER BY baan_month
    `,
    requiredTables: ['procurement_to_pay'],
    requiredParameters: ['year'],
    examples: [
      'Show monthly spending for 2024',
      'What is the monthly spending breakdown?',
      'Spending by month in 2024'
    ]
  },
  {
    patternId: 'savings_opportunities',
    naturalLanguagePatterns: [
      'savings opportunities',
      'savings opportunity',
      'cost savings',
      'cost reduction',
      'reduce costs',
      'optimization opportunities',
      'where can we save',
      'potential savings',
      'identified savings',
      'what are the savings opportunities',
      'show me savings opportunities',
      'list savings opportunities'
    ],
    description: 'Retrieve identified cost savings opportunities from AI insights',
    sqlTemplate: `
      SELECT 
        id,
        title,
        description,
        savings_amount,
        savings_percentage,
        status,
        category,
        confidence,
        created_at
      FROM ai_insights
      WHERE status IN ('approved', 'pending_review')
        AND savings_amount IS NOT NULL
        AND savings_amount > 0
      ORDER BY savings_amount DESC
    `,
    requiredTables: ['ai_insights'],
    requiredParameters: [],
    examples: [
      'What are the savings opportunities?',
      'Show me cost savings',
      'Where can we reduce costs?',
      'List all savings opportunities',
      'What optimization opportunities exist?'
    ]
  },
  {
    patternId: 'insights_portfolio',
    naturalLanguagePatterns: [
      'insight portfolio',
      'approved insights',
      'all insights',
      'show all insights',
      'list all insights',
      'what insights do we have',
      'generated insights',
      'show me insights portfolio',
      'insights overview'
    ],
    description: 'Retrieve insights portfolio from AI insights table',
    sqlTemplate: `
      SELECT 
        id,
        title,
        description,
        category,
        status,
        savings_amount,
        savings_percentage,
        confidence,
        created_at
      FROM ai_insights
      ORDER BY 
        CASE status 
          WHEN 'approved' THEN 1 
          WHEN 'pending_review' THEN 2 
          ELSE 3 
        END,
        savings_amount DESC NULLS LAST
    `,
    requiredTables: ['ai_insights'],
    requiredParameters: [],
    examples: [
      'Show me all insights',
      'List approved insights',
      'Show the insights portfolio',
      'What insights do we have'
    ]
  },
  {
    patternId: 'cost_group_spending',
    naturalLanguagePatterns: [
      'R&D spending',
      'R&D spend',
      'research and development spending',
      'cost group spending',
      'HFM cost group',
      'spending by cost group',
      'cost group breakdown',
      'manufacturing spending',
      'show manufacturing spending',
      'manufacturing overhead spending',
      'G&A spending',
      'marketing spending',
      'selling spending',
      'service overhead spending'
    ],
    description: 'Analyze spending by HFM cost group (R&D, Manufacturing, etc.) from Coupa financial data',
    sqlTemplate: `
      SELECT 
        hfm_cost_group,
        SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend,
        COUNT(*) as transaction_count
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
        AND hfm_cost_group IS NOT NULL
      GROUP BY hfm_cost_group
      ORDER BY total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'What is R&D spending in 2024?',
      'Show spending by cost group',
      'How much did we spend on R&D?'
    ]
  }
]

/**
 * Query routing patterns - guide the query router to use optimal tables
 * 
 * DATA SOURCE PRIORITY RULE (CRITICAL):
 * 1. ALWAYS use raw tables first: baanspending, coupaspending
 * 2. Use baan_coupa_matched for cross-dimensional queries (supplier + entity)
 * 3. Only use aggregated/summary tables if raw tables cannot answer the query
 * 
 * Raw Table Capabilities:
 * - coupaspending: Authoritative for totals, temporal (quarterly/monthly), HFM hierarchy
 * - baanspending: Has supplier, commodity columns
 * - baan_coupa_matched: Cross-system dimensional analysis (supplier + entity)
 */
export const TABLE_ROUTING_GUIDE = {
  // For supplier analysis, USE baanspending (has supplier column)
  supplierAnalysis: {
    preferredTable: 'baanspending',
    fallbackTable: 'baan_coupa_matched',
    useWhen: ['supplier spending', 'top suppliers', 'supplier totals', 'supplier rankings']
  },
  
  // For entity/business unit analysis, USE coupaspending (authoritative for HFM hierarchy)
  entityAnalysis: {
    preferredTable: 'coupaspending',
    fallbackTable: 'baan_coupa_matched',
    useWhen: ['entity spending', 'business unit totals', 'HFM entity metrics']
  },
  
  // For cost center analysis, USE coupaspending (has cost_center column)
  costCenterAnalysis: {
    preferredTable: 'coupaspending',
    fallbackTable: 'baan_coupa_matched',
    useWhen: ['department spending', 'cost center totals', 'departmental metrics']
  },
  
  // For commodity analysis, USE baanspending (has commodity column)
  commodityAnalysis: {
    preferredTable: 'baanspending',
    fallbackTable: 'baan_coupa_matched',
    useWhen: ['commodity spending', 'category totals', 'product category metrics']
  },
  
  // For P2P reconciliation, USE baan_coupa_matched (cross-system matching)
  p2pAnalysis: {
    preferredTable: 'baan_coupa_matched',
    fallbackTable: null,
    useWhen: ['match rate', 'reconciliation metrics', 'P2P performance']
  },
  
  // For multi-dimensional analysis (supplier + entity), USE baan_coupa_matched
  multiDimensionalAnalysis: {
    preferredTable: 'baan_coupa_matched',
    fallbackTable: null,
    useWhen: ['cross-dimensional', 'supplier by entity', 'commodity by entity']
  },
  
  // For forecasting and predictions, use temporal_forecasts (specialized)
  forecastingAnalysis: {
    preferredTable: 'temporal_forecasts',
    fallbackTable: 'coupaspending',
    useWhen: ['forecasts', 'predictions', 'future spend']
  },
  
  // For trend analysis, USE coupaspending (has fiscal temporal columns)
  trendAnalysis: {
    preferredTable: 'coupaspending',
    fallbackTable: 'baanspending',
    useWhen: ['trends', 'YoY analysis', 'MoM analysis', 'time series']
  },
  
  // For variance analysis, USE coupaspending with calculation
  varianceAnalysis: {
    preferredTable: 'coupaspending',
    fallbackTable: 'baanspending',
    useWhen: ['variance', 'price variance', 'volume variance', 'mix variance']
  },
  
  // For insights, use ai_insights (specialized table)
  insightQueries: {
    preferredTable: 'ai_insights',
    fallbackTable: null,
    useWhen: ['insights', 'recommendations', 'savings opportunities']
  },
  
  // For definitions and glossary, use semantic tables (specialized)
  definitionQueries: {
    preferredTables: ['financial_glossary', 'data_dictionary', 'semantic_ontology'],
    useWhen: ['what does', 'define', 'meaning of', 'what is']
  }
} as const

/**
 * Enhanced query patterns with routing hints
 */
export const ENHANCED_QUERY_PATTERNS = [
  {
    pattern: 'supplier_spend_ranking',
    naturalLanguagePatterns: [
      'top suppliers by spend',
      'largest suppliers',
      'supplier spend ranking',
      'biggest vendors',
      'top vendors by amount',
      'supplier leaderboard'
    ],
    preferredTable: 'baanspending',
    dimensions: ['supplier', 'year'],
    metrics: ['reporting_total'],
    reasoning: 'Use baanspending raw table for supplier analytics (has supplier column)'
  },
  
  {
    pattern: 'entity_performance',
    naturalLanguagePatterns: [
      'entity spending breakdown',
      'HFM entity performance',
      'business unit spending',
      'spending by entity',
      'entity spend analysis'
    ],
    preferredTable: 'coupaspending',
    dimensions: ['hfm_entity', 'fiscal_year_number', 'fiscal_quarter_number'],
    metrics: ['amount'],
    reasoning: 'Use coupaspending raw table for entity analytics (authoritative for HFM hierarchy)'
  },
  
  {
    pattern: 'cost_center_budget',
    naturalLanguagePatterns: [
      'department spending',
      'cost center budget',
      'departmental costs',
      'cost center spending breakdown',
      'how much did each department spend'
    ],
    preferredTable: 'coupaspending',
    dimensions: ['cost_center', 'fiscal_year_number', 'fiscal_quarter_number'],
    metrics: ['amount'],
    reasoning: 'Use coupaspending raw table for cost center analytics (has cost_center column)'
  },
  
  {
    pattern: 'commodity_analysis',
    naturalLanguagePatterns: [
      'commodity spending',
      'spend by category',
      'spending by category',
      'top spending commodities',
      'category breakdown',
      'product category spending',
      'show spending by category'
    ],
    preferredTable: 'baanspending',
    dimensions: ['commodity', 'fiscal_year_number'],
    metrics: ['reporting_total'],
    reasoning: 'Use baanspending for commodity/category analytics with raw transaction data'
  },
  
  {
    pattern: 'p2p_reconciliation',
    naturalLanguagePatterns: [
      'P2P match rate',
      'reconciliation performance',
      'matching success',
      'unmatched transactions',
      'procurement reconciliation metrics'
    ],
    preferredTable: 'baan_coupa_matched',
    dimensions: ['coupa_fiscal_year_number', 'coupa_fiscal_quarter_number'],
    metrics: ['baan_reporting_total', 'coupa_amount'],
    reasoning: 'Use baan_coupa_matched raw table for P2P reconciliation (cross-system matched records)'
  },
  
  {
    pattern: 'spend_forecast',
    naturalLanguagePatterns: [
      'forecast spending',
      'predicted spend',
      'future spending',
      'spend projections',
      'spending forecast'
    ],
    preferredTable: 'temporal_forecasts',
    dimensions: ['forecast_date', 'dimension_type', 'dimension_value', 'period'],
    metrics: ['forecasted_spend', 'confidence_lower', 'confidence_upper'],
    reasoning: 'Use temporal_forecasts for predictive analytics'
  },
  
  {
    pattern: 'trend_analysis',
    naturalLanguagePatterns: [
      'spending trends',
      'year over year',
      'month over month',
      'YoY change',
      'MoM change',
      'trend analysis'
    ],
    preferredTable: 'coupaspending',
    dimensions: ['fiscal_year_number', 'fiscal_quarter_number', 'fiscal_year_month'],
    metrics: ['amount'],
    reasoning: 'Use coupaspending raw table for trend analysis (has fiscal temporal columns)'
  },
  
  {
    pattern: 'variance_breakdown',
    naturalLanguagePatterns: [
      'variance analysis',
      'price variance',
      'volume variance',
      'what drove the variance',
      'variance attribution',
      'breakdown of variance'
    ],
    preferredTable: 'coupaspending',
    dimensions: ['fiscal_year_number', 'hfm_entity', 'hfm_cost_group'],
    metrics: ['amount'],
    reasoning: 'Use coupaspending raw table for variance analysis (calculate variance from period comparisons)'
  },
  
  {
    pattern: 'insight_discovery',
    naturalLanguagePatterns: [
      'show insights',
      'cost savings opportunities',
      'recommendations',
      'approved insights',
      'high confidence insights'
    ],
    preferredTable: 'ai_insights',
    dimensions: ['category', 'status', 'hfm_entity'],
    metrics: ['savings_amount', 'confidence'],
    reasoning: 'Use ai_insights for AI-generated recommendations'
  },
  
  {
    pattern: 'term_definition',
    naturalLanguagePatterns: [
      'what does',
      'define',
      'what is the meaning of',
      'explain term',
      'glossary lookup'
    ],
    preferredTable: 'financial_glossary',
    fallbackTables: ['data_dictionary', 'semantic_ontology'],
    reasoning: 'Use glossary and semantic tables for terminology questions'
  },

  // ======================
  // RAW TABLE QUERY PATTERNS (Data Source Priority Rule: raw tables first)
  // ======================

  {
    patternId: 'entity_hierarchy_spending',
    naturalLanguagePatterns: [
      'spending by HFM entity',
      'entity spending breakdown',
      'show spending by entity',
      'HFM entity analysis',
      'entity cost group analysis',
      'spending for entity',
      'entity and cost group spending',
      'hierarchical spending by entity'
    ],
    description: 'Spending by HFM entity with full hierarchy - uses coupaspending raw table',
    sqlTemplate: `
      SELECT 
        hfm_entity,
        hfm_cost_group,
        SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY hfm_entity, hfm_cost_group
      ORDER BY total_spend DESC
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year'],
    examples: [
      'Show spending by HFM entity for 2024',
      'Entity spending breakdown',
      'HFM entity and cost group analysis for 2024'
    ]
  },

  {
    patternId: 'cost_center_hierarchy_analysis',
    naturalLanguagePatterns: [
      'analyze cost center',
      'cost center spending',
      'department spending breakdown',
      'cost center by entity',
      'spending by cost center',
      'departmental analysis'
    ],
    description: 'Cost center spending analysis with financial hierarchy - uses coupaspending raw table',
    sqlTemplate: `
      SELECT 
        cost_center,
        hfm_entity,
        hfm_cost_group,
        SUM(CAST(REPLACE(REPLACE(amount, '$', ''), ',', '') AS DECIMAL)) as total_spend
      FROM coupaspending
      WHERE fiscal_year_number = {{year}}
      GROUP BY cost_center, hfm_entity, hfm_cost_group
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['coupaspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Analyze cost center spending for 2024',
      'Show top 10 cost centers by spend',
      'Department spending breakdown'
    ]
  },

  {
    patternId: 'supplier_commodity_spend',
    naturalLanguagePatterns: [
      'supplier spend for',
      'spending by supplier',
      'supplier commodity breakdown',
      'commodity spending by supplier',
      'vendor spend analysis',
      'supplier and commodity spending'
    ],
    description: 'Supplier spending with commodity breakdown - uses baanspending raw table',
    sqlTemplate: `
      SELECT 
        supplier,
        commodity,
        SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
        AND location = 'Asheville NC'
      GROUP BY supplier, commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Supplier spend for ILENSYS',
      'Show supplier commodity breakdown',
      'Top suppliers by commodity'
    ]
  },

  {
    patternId: 'entity_supplier_cross_dimensional',
    naturalLanguagePatterns: [
      'entity and supplier spending',
      'supplier spending by entity',
      'entity supplier breakdown',
      'cross-dimensional entity supplier analysis',
      'supplier spend across entities'
    ],
    description: 'Cross-dimensional analysis: entity and supplier - uses baan_coupa_matched',
    sqlTemplate: `
      SELECT 
        coupa_hfm_entity as hfm_entity,
        baan_supplier as supplier,
        baan_commodity as commodity,
        SUM(baan_reporting_total) as total_spend
      FROM baan_coupa_matched
      WHERE coupa_fiscal_year_number = {{year}}
      GROUP BY coupa_hfm_entity, baan_supplier, baan_commodity
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['baan_coupa_matched'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show entity and supplier spending',
      'Supplier spending by entity',
      'Cross-dimensional entity supplier analysis'
    ]
  },

  {
    patternId: 'direct_spend_classification',
    naturalLanguagePatterns: [
      'direct spend',
      'direct spending',
      'direct procurement',
      'show direct spend commodities',
      'direct spend by commodity'
    ],
    description: 'Direct spend analysis - uses baanspending raw table with spend_classification column',
    sqlTemplate: `
      SELECT 
        commodity,
        spend_classification,
        SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
        AND location = 'Asheville NC'
        AND spend_classification = 'Direct'
      GROUP BY commodity, spend_classification
      ORDER BY total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show direct spend for 2024',
      'Direct spending by commodity',
      'Direct procurement analysis'
    ]
  },

  {
    patternId: 'indirect_spend_classification',
    naturalLanguagePatterns: [
      'indirect spend',
      'indirect spending',
      'indirect procurement',
      'show indirect spend commodities',
      'indirect spend by commodity'
    ],
    description: 'Indirect spend analysis - uses baanspending raw table with spend_classification column',
    sqlTemplate: `
      SELECT 
        commodity,
        spend_classification,
        SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
        AND location = 'Asheville NC'
        AND spend_classification = 'Indirect'
      GROUP BY commodity, spend_classification
      ORDER BY total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show indirect spend for 2024',
      'Indirect spending by commodity',
      'Indirect procurement analysis'
    ]
  },

  {
    patternId: 'external_service_spend_classification',
    naturalLanguagePatterns: [
      'external service spend',
      'external services spending',
      'external service procurement',
      'show external service commodities',
      'external service spend by commodity'
    ],
    description: 'External service spend analysis - uses baanspending raw table with spend_classification column',
    sqlTemplate: `
      SELECT 
        commodity,
        spend_classification,
        SUM(reporting_total) as total_spend
      FROM baanspending
      WHERE year = {{year}}
        AND location = 'Asheville NC'
        AND spend_classification = 'External Service'
      GROUP BY commodity, spend_classification
      ORDER BY total_spend DESC
    `,
    requiredTables: ['baanspending'],
    requiredParameters: ['year'],
    examples: [
      'Show external service spend for 2024',
      'External services spending by commodity',
      'External service procurement analysis'
    ]
  },

  {
    patternId: 'unified_hierarchy_view',
    naturalLanguagePatterns: [
      'unified spend view',
      'all tiers spending',
      'complete spend data',
      'spending across all tiers',
      'unified hierarchy analysis',
      'data completeness analysis'
    ],
    description: 'Unified view across all fact table tiers',
    sqlTemplate: `
      SELECT 
        tier,
        hfm_entity,
        supplier,
        commodity,
        SUM(total_spend) as total_spend,
        AVG(data_completeness_score) as avg_completeness
      FROM view_spend_by_hierarchy
      WHERE fiscal_year = {{year}}
      GROUP BY tier, hfm_entity, supplier, commodity
      ORDER BY total_spend DESC
    `,
    requiredTables: ['view_spend_by_hierarchy'],
    requiredParameters: ['year'],
    examples: [
      'Show unified spend view for 2024',
      'All tiers spending analysis',
      'Complete spend data with completeness scores'
    ]
  },

  {
    patternId: 'monthly_entity_rollup',
    naturalLanguagePatterns: [
      'monthly entity spending',
      'entity spend by month',
      'monthly entity analysis',
      'entity monthly totals'
    ],
    description: 'Monthly spending by entity using materialized view',
    sqlTemplate: `
      SELECT 
        hfm_entity,
        fiscal_month,
        total_spend,
        transaction_count
      FROM mv_monthly_spend_by_entity
      WHERE fiscal_year = {{year}}
      ORDER BY fiscal_month, total_spend DESC
    `,
    requiredTables: ['mv_monthly_spend_by_entity'],
    requiredParameters: ['year'],
    examples: [
      'Show monthly entity spending for 2024',
      'Entity spend by month',
      'Monthly entity totals'
    ]
  },

  {
    patternId: 'quarterly_cost_center_rollup',
    naturalLanguagePatterns: [
      'quarterly cost center spending',
      'cost center spend by quarter',
      'quarterly department analysis',
      'cost center quarterly totals'
    ],
    description: 'Quarterly spending by cost center using materialized view',
    sqlTemplate: `
      SELECT 
        cost_center,
        fiscal_quarter,
        total_spend,
        transaction_count
      FROM mv_quarterly_cost_center
      WHERE fiscal_year = {{year}}
      ORDER BY fiscal_quarter, total_spend DESC
    `,
    requiredTables: ['mv_quarterly_cost_center'],
    requiredParameters: ['year'],
    examples: [
      'Show quarterly cost center spending for 2024',
      'Cost center spend by quarter',
      'Department quarterly totals'
    ]
  },

  {
    patternId: 'commodity_supplier_rollup',
    naturalLanguagePatterns: [
      'commodity supplier summary',
      'supplier commodity rollup',
      'commodity by supplier totals',
      'supplier commodity breakdown'
    ],
    description: 'Commodity and supplier spending using materialized view',
    sqlTemplate: `
      SELECT 
        commodity,
        supplier,
        total_spend,
        transaction_count
      FROM mv_commodity_supplier_rollup
      WHERE fiscal_year = {{year}}
      ORDER BY total_spend DESC
      LIMIT {{limit}}
    `,
    requiredTables: ['mv_commodity_supplier_rollup'],
    requiredParameters: ['year', 'limit'],
    examples: [
      'Show commodity supplier summary for 2024',
      'Top supplier commodity combinations',
      'Commodity supplier rollup'
    ]
  },

  {
    patternId: 'data_quality_tier_analysis',
    naturalLanguagePatterns: [
      'data quality by tier',
      'tier completeness analysis',
      'data completeness metrics',
      'tier distribution',
      'data quality summary'
    ],
    description: 'Data quality and completeness metrics by tier',
    sqlTemplate: `
      SELECT 
        tier,
        record_count,
        total_spend,
        completeness_percentage
      FROM mv_data_quality_summary
      WHERE fiscal_year = {{year}}
      ORDER BY tier
    `,
    requiredTables: ['mv_data_quality_summary'],
    requiredParameters: ['year'],
    examples: [
      'Show data quality by tier for 2024',
      'Tier completeness analysis',
      'Data quality summary'
    ]
  }
] as const

/**
 * Hierarchy-aware query patterns for dimensional analysis
 * These patterns recognize queries that require hierarchical data
 */
export const HIERARCHY_QUERY_PATTERNS = {
  hfm_entity_spending: {
    pattern: /(?:spending|spend|expenditure).*(?:by|for|in)\s+(?:entity|hfm\s+entity|P\d+)/i,
    description: 'Spending by HFM Entity',
    table: 'view_spend_by_hierarchy',
    columns: ['hfm_entity', 'hfm_cost_group', 'amount_monthly', 'fiscal_year'],
    intent: 'aggregation',
    requiresDimension: 'hfm_entity'
  },

  cost_center_analysis: {
    pattern: /(?:cost\s+center|cc[-\s]?\d+).*(?:spending|analysis|breakdown)/i,
    description: 'Cost center spending analysis',
    table: 'view_spend_by_hierarchy',
    columns: ['cost_center', 'hfm_entity', 'amount_monthly', 'fiscal_year'],
    intent: 'aggregation',
    requiresDimension: 'cost_center'
  },

  commodity_by_supplier: {
    pattern: /(?:commodity|commodities).*(?:by|per)\s+supplier/i,
    description: 'Commodity spending by supplier',
    table: 'fact_full_hierarchy',
    columns: ['commodity', 'supplier', 'amount_monthly', 'fiscal_year'],
    intent: 'aggregation',
    requiresDimension: ['commodity', 'supplier']
  },

  hierarchy_drill_down: {
    pattern: /(?:drill[\s-]down|breakdown|hierarchy).*(?:entity|cost\s+group|account)/i,
    description: 'Hierarchical drill-down analysis',
    table: 'view_spend_by_hierarchy',
    columns: ['hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center', 'amount_yearly'],
    intent: 'hierarchy',
    requiresDimension: 'any'
  }
} as const

/**
 * 8-level dimensional hierarchy structure
 * Defines the complete hierarchy from HFM Entity down to transaction level
 */
export const DIMENSION_HIERARCHY = {
  levels: [
    {
      level: 1,
      name: 'hfm_entity',
      displayName: 'HFM Entity',
      description: 'Legal business entity (top-level organizational unit)',
      examples: ['LEAsheville', 'LETiger', 'LEAshevilleOther']
    },
    {
      level: 2,
      name: 'hfm_cost_group',
      displayName: 'HFM Cost Group',
      description: 'High-level expense category in HFM hierarchy',
      examples: ['Manufacturing Overhead', 'R&D', 'G&A', 'Sales & Marketing']
    },
    {
      level: 3,
      name: 'fim_account',
      displayName: 'FIM Account',
      description: 'Financial account in FIM system',
      examples: ['Professional Fees', 'IT - Software Expense', 'Consultants']
    },
    {
      level: 4,
      name: 'cost_center',
      displayName: 'Cost Center',
      description: 'Department or division responsible for costs',
      examples: ['Avl - Mfg Engineering', 'R&D - CE', 'Finance Ops']
    },
    {
      level: 5,
      name: 'supplier',
      displayName: 'Supplier',
      description: 'Vendor providing goods or services',
      examples: ['ILENSYS', 'TIGER DIRECT', 'GRAINGER']
    },
    {
      level: 6,
      name: 'commodity',
      displayName: 'Commodity',
      description: 'Product or service category',
      examples: ['IT Equipment', 'Professional Fees', 'MRO Supplies']
    },
    {
      level: 7,
      name: 'fiscal_period',
      displayName: 'Fiscal Period',
      description: 'Time dimension (year, quarter, month)',
      examples: ['2024', 'Q1', 'March']
    },
    {
      level: 8,
      name: 'transaction',
      displayName: 'Transaction',
      description: 'Individual transaction record',
      examples: ['Invoice line item', 'Purchase order detail']
    }
  ],
  
  // Hierarchy paths for drill-down analysis
  paths: {
    financial: ['hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center'],
    procurement: ['supplier', 'commodity', 'fiscal_period', 'transaction'],
    full: ['hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center', 'supplier', 'commodity', 'fiscal_period', 'transaction']
  }
} as const

/**
 * Dimension source mapping - defines which tables contain which dimensions
 * Helps query router determine optimal table based on required dimensions
 */
export const DIMENSION_SOURCES = {
  // Financial dimensions (from Coupa)
  hfm_entity: {
    primaryTable: 'coupaspending',
    aggregatedTables: ['hfm_entity_spend_summary', 'view_spend_by_hierarchy', 'mv_monthly_spend_by_entity'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'procurement_to_pay'],
    dimensionTable: 'dim_hfm_entity'
  },
  
  hfm_cost_group: {
    primaryTable: 'coupaspending',
    aggregatedTables: ['view_spend_by_hierarchy'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only'],
    dimensionTable: 'dim_hfm_cost_group'
  },
  
  fim_account: {
    primaryTable: 'coupaspending',
    aggregatedTables: ['view_spend_by_hierarchy'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only'],
    dimensionTable: 'dim_fim_account'
  },
  
  cost_center: {
    primaryTable: 'coupaspending',
    aggregatedTables: ['cost_center_spend_summary', 'view_spend_by_hierarchy', 'mv_quarterly_cost_center'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'procurement_to_pay'],
    dimensionTable: 'dim_cost_center'
  },
  
  account: {
    primaryTable: 'coupaspending',
    aggregatedTables: ['view_spend_by_hierarchy'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only'],
    dimensionTable: 'dim_account'
  },
  
  // Procurement dimensions (from Baan)
  supplier: {
    primaryTable: 'baanspending',
    aggregatedTables: ['supplier_spend_summary', 'supplier_performance_metrics', 'mv_commodity_supplier_rollup'],
    factTables: ['fact_full_hierarchy', 'fact_operational_only', 'procurement_to_pay'],
    dimensionTable: 'dim_supplier'
  },
  
  commodity: {
    primaryTable: 'baanspending',
    aggregatedTables: ['commodity_spend_summary', 'mv_commodity_supplier_rollup'],
    factTables: ['fact_full_hierarchy', 'fact_operational_only', 'procurement_to_pay'],
    dimensionTable: 'dim_commodity'
  },
  
  // Time dimensions (available in both systems)
  fiscal_year: {
    primaryTable: 'procurement_to_pay',
    aggregatedTables: ['dimensional_trends', 'temporal_spend_trends', 'mv_monthly_spend_by_entity', 'mv_quarterly_cost_center', 'mv_commodity_supplier_rollup'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'fact_operational_only', 'fact_orphan', 'baanspending', 'coupaspending']
  },
  
  fiscal_quarter: {
    primaryTable: 'procurement_to_pay',
    aggregatedTables: ['dimensional_trends', 'temporal_spend_trends', 'mv_quarterly_cost_center'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'fact_operational_only', 'fact_orphan', 'baanspending', 'coupaspending']
  },

  fiscal_month: {
    primaryTable: 'procurement_to_pay',
    aggregatedTables: ['mv_monthly_spend_by_entity'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'fact_operational_only', 'fact_orphan']
  },
  
  // Cross-dimensional queries (require fact tables or views)
  multi_dimension: {
    requiredTables: ['fact_full_hierarchy', 'view_spend_by_hierarchy'],
    fallbackStrategy: 'join_primary_tables',
    preferredTable: 'fact_full_hierarchy'
  },

  // Data quality analysis
  tier: {
    primaryTable: 'view_spend_by_hierarchy',
    aggregatedTables: ['mv_data_quality_summary'],
    factTables: ['fact_full_hierarchy', 'fact_financial_only', 'fact_operational_only', 'fact_orphan']
  }
} as const

/**
 * Get table schema by name or natural language term
 */
export function findTableByTerm(term: string): SchemaTable | null {
  const lowerTerm = term.toLowerCase()
  
  return SCHEMA_REGISTRY.find(table => 
    table.tableName.toLowerCase() === lowerTerm ||
    table.naturalLanguageTerms.some(nlTerm => nlTerm.toLowerCase().includes(lowerTerm))
  ) || null
}

/**
 * Get column schema by natural language term
 */
export function findColumnByTerm(term: string, tableName?: string): SchemaColumn[] {
  const lowerTerm = term.toLowerCase()
  const results: SchemaColumn[] = []
  
  const tables = tableName 
    ? SCHEMA_REGISTRY.filter(t => t.tableName === tableName)
    : SCHEMA_REGISTRY
  
  tables.forEach(table => {
    table.columns.forEach(column => {
      if (
        column.columnName.toLowerCase().includes(lowerTerm) ||
        column.naturalLanguageTerms.some(nlTerm => nlTerm.toLowerCase().includes(lowerTerm))
      ) {
        results.push(column)
      }
    })
  })
  
  return results
}

/**
 * Find matching query pattern by natural language
 * Uses word boundary matching for more accurate pattern detection
 * ENHANCED: Boosts temporal patterns when query contains time keywords
 */
export function findQueryPattern(query: string): QueryPattern | null {
  const lowerQuery = query.toLowerCase()
  
  // Detect temporal keywords in query
  const temporalKeywords = [
    'monthly', 'month', 'months', 'per month',
    'quarterly', 'quarter', 'quarters', 'q1', 'q2', 'q3', 'q4',
    'yearly', 'year', 'annual', 'per year',
    'trend', 'trends', 'trending', 'over time',
    'time series', 'timeline', 'history', 'historical',
    'week', 'weekly', 'daily', 'day by day'
  ]
  
  const hasTemporalIntent = temporalKeywords.some(keyword => 
    lowerQuery.includes(keyword)
  )
  
  // Temporal pattern IDs that should get boosted
  const temporalPatternIds = [
    'monthly_spend_trend',
    'quarterly_trend',
    'year_over_year_comparison',
    'monthly_total_spend',
    'time_series_analysis',
    'temporal_trend',
    'monthly_commodity_trend',
    'quarterly_commodity_trend',
    'monthly_account_trend',
    'quarterly_account_trend',
    'monthly_entity_trend'
  ]
  
  // Score each pattern based on match quality
  const scoredPatterns = QUERY_PATTERNS.map(pattern => {
    let bestScore = 0
    let bestMatch = ''
    
    for (const nlPattern of pattern.naturalLanguagePatterns) {
      const lowerPattern = nlPattern.toLowerCase()
      
      // Exact match gets highest score
      if (lowerQuery === lowerPattern) {
        bestScore = 1000
        bestMatch = lowerPattern
        break
      }
      
      // Word boundary match (pattern must be a complete phrase)
      const wordBoundaryRegex = new RegExp(`\\b${lowerPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
      if (wordBoundaryRegex.test(lowerQuery)) {
        const score = lowerPattern.split(' ').length * 100 // Longer matches = higher score
        if (score > bestScore) {
          bestScore = score
          bestMatch = lowerPattern
        }
      }
      
      // Partial match with word boundaries (all words must be present)
      const patternWords = lowerPattern.split(' ')
      const allWordsPresent = patternWords.every(word => {
        const wordRegex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
        return wordRegex.test(lowerQuery)
      })
      
      if (allWordsPresent) {
        const score = patternWords.length * 10 // Lower score than exact phrase match
        if (score > bestScore) {
          bestScore = score
          bestMatch = lowerPattern
        }
      }
    }
    
    // TEMPORAL BOOST: If query has temporal intent and this is a temporal pattern, boost score significantly
    if (hasTemporalIntent && temporalPatternIds.includes(pattern.patternId)) {
      bestScore = bestScore * 5 // 5x multiplier for temporal patterns
      console.log(`[Temporal Boost] ${pattern.patternId} boosted from ${bestScore/5} to ${bestScore}`)
    }
    
    return { pattern, score: bestScore, match: bestMatch }
  })
  
  // Return the highest scoring pattern (must have score > 0)
  const best = scoredPatterns
    .filter(sp => sp.score > 0)
    .sort((a, b) => b.score - a.score)[0]
  
  return best?.pattern || null
}
