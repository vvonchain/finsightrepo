/**
 * Schema Registry - Single source of truth for database table definitions
 * 
 * This registry centralizes all table schemas to:
 * 1. Prevent column name mismatches (e.g., fiscal_year_number vs year)
 * 2. Validate retrieved records against expected structure
 * 3. Document embedding column usage
 * 4. Enable automated schema migrations
 */

export interface ColumnDefinition {
  type: 'integer' | 'varchar' | 'numeric' | 'date' | 'text' | 'vector' | 'timestamp'
  required: boolean
  maxLength?: number
  description?: string
}

export interface TableSchema {
  tableName: string
  columns: Record<string, ColumnDefinition>
  embeddingColumns: string[]
  primaryKey: string
  indexes: string[]
}

export const BAAN_PROCUREMENT_SCHEMA: TableSchema = {
  tableName: 'baanspending',
  primaryKey: 'id',
  columns: {
    id: {
      type: 'integer',
      required: true,
      description: 'Primary key'
    },
    invoice_created_date: {
      type: 'date',
      required: false,
      description: 'Date the invoice was created'
    },
    year: {
      type: 'integer',
      required: false,
      description: 'Fiscal year (IMPORTANT: Different from Coupa fiscal_year_number)'
    },
    month: {
      type: 'integer',
      required: false,
      description: 'Month of transaction'
    },
    quarter: {
      type: 'varchar',
      required: false,
      maxLength: 5,
      description: 'Quarter identifier (Q1, Q2, Q3, Q4)'
    },
    quarter_year: {
      type: 'varchar',
      required: false,
      maxLength: 10,
      description: 'Quarter and year combined (e.g., Q1 2023)'
    },
    commodity: {
      type: 'varchar',
      required: false,
      maxLength: 200,
      description: 'Commodity category'
    },
    description: {
      type: 'text',
      required: false,
      description: 'Transaction description'
    },
    supplier: {
      type: 'varchar',
      required: true,
      maxLength: 300,
      description: 'Supplier name'
    },
    reporting_total: {
      type: 'numeric',
      required: false,
      description: 'Total amount in reporting currency'
    },
    po_ship_to_city: {
      type: 'varchar',
      required: false,
      maxLength: 100,
      description: 'Purchase order ship-to city'
    },
    chart_of_accounts: {
      type: 'varchar',
      required: false,
      maxLength: 50,
      description: 'Chart of accounts reference'
    },
    accounting_currency: {
      type: 'varchar',
      required: false,
      maxLength: 10,
      description: 'Currency code'
    },
    invoice_number: {
      type: 'varchar',
      required: false,
      maxLength: 100,
      description: 'Invoice reference number'
    },
    search_text: {
      type: 'text',
      required: false,
      description: 'Full-text search field'
    },
    created_at: {
      type: 'timestamp',
      required: false,
      description: 'Record creation timestamp'
    },
    updated_at: {
      type: 'timestamp',
      required: false,
      description: 'Record update timestamp'
    }
  },
  embeddingColumns: [
    'supplier_embedding_768',
    'commodity_embedding_768',
    'combined_text_embedding_768'
  ],
  indexes: [
    'idx_baanspending_supplier',
    'idx_baanspending_commodity',
    'idx_baanspending_year',
    'idx_baanspending_amount',
    'idx_baanspending_supplier_embedding',
    'idx_baanspending_commodity_embedding'
  ]
}

export const COUPA_FINANCIAL_SCHEMA: TableSchema = {
  tableName: 'coupaspending',
  primaryKey: 'id',
  columns: {
    id: {
      type: 'integer',
      required: true,
      description: 'Primary key'
    },
    fiscal_year_number: {
      type: 'integer',
      required: false,
      description: 'Fiscal year number (IMPORTANT: Different from Baan year column)'
    },
    fiscal_year_month: {
      type: 'varchar',
      required: false,
      maxLength: 10,
      description: 'Fiscal year and month'
    },
    fiscal_year_week: {
      type: 'varchar',
      required: false,
      maxLength: 10,
      description: 'Fiscal year and week'
    },
    fiscal_day: {
      type: 'date',
      required: false,
      description: 'Fiscal day of transaction'
    },
    finalization_date: {
      type: 'date',
      required: false,
      description: 'Date transaction was finalized'
    },
    hfm_entity: {
      type: 'varchar',
      required: false,
      maxLength: 100,
      description: 'HFM (Hyperion Financial Management) entity'
    },
    hfm_cost_group: {
      type: 'varchar',
      required: false,
      maxLength: 100,
      description: 'HFM cost group'
    },
    fim_account: {
      type: 'varchar',
      required: false,
      maxLength: 100,
      description: 'FIM account identifier'
    },
    account_code: {
      type: 'varchar',
      required: false,
      maxLength: 20,
      description: 'Account code'
    },
    account: {
      type: 'varchar',
      required: true,
      maxLength: 200,
      description: 'Account name'
    },
    cost_center_code: {
      type: 'varchar',
      required: false,
      maxLength: 20,
      description: 'Cost center code'
    },
    cost_center: {
      type: 'varchar',
      required: false,
      maxLength: 200,
      description: 'Cost center name'
    },
    amount: {
      type: 'numeric',
      required: false,
      description: 'Transaction amount'
    },
    search_text: {
      type: 'text',
      required: false,
      description: 'Full-text search field'
    },
    created_at: {
      type: 'timestamp',
      required: false,
      description: 'Record creation timestamp'
    },
    updated_at: {
      type: 'timestamp',
      required: false,
      description: 'Record update timestamp'
    }
  },
  embeddingColumns: [
    'account_embedding_768',
    'cost_center_embedding_768',
    'combined_text_embedding_768'
  ],
  indexes: [
    'idx_coupaspending_account',
    'idx_coupaspending_cost_center',
    'idx_coupaspending_fiscal_year',
    'idx_coupaspending_amount',
    'idx_coupaspending_account_embedding',
    'idx_coupaspending_cost_center_embedding'
  ]
}

/**
 * Schema registry for all data sources
 */
export const SCHEMA_REGISTRY = {
  BAAN: BAAN_PROCUREMENT_SCHEMA,
  COUPA: COUPA_FINANCIAL_SCHEMA
}

/**
 * Get fiscal year column name for a data source
 */
export function getFiscalYearColumn(dataSource: 'BAAN' | 'COUPA'): string {
  return dataSource === 'BAAN' ? 'year' : 'fiscal_year_number'
}

/**
 * Get date column name for a data source
 */
export function getDateColumn(dataSource: 'BAAN' | 'COUPA'): string {
  return dataSource === 'BAAN' ? 'invoice_created_date' : 'fiscal_day'
}

/**
 * Get amount column name for a data source
 */
export function getAmountColumn(dataSource: 'BAAN' | 'COUPA'): string {
  return dataSource === 'BAAN' ? 'reporting_total' : 'amount'
}

/**
 * Validate a record against its schema
 */
export function validateRecord(record: any, schema: TableSchema): {
  valid: boolean
  missing: string[]
  errors: string[]
} {
  const missing: string[] = []
  const errors: string[] = []

  for (const [fieldName, definition] of Object.entries(schema.columns)) {
    if (definition.required && !record[fieldName]) {
      missing.push(fieldName)
    }
  }

  return {
    valid: missing.length === 0 && errors.length === 0,
    missing,
    errors
  }
}

/**
 * Validate multiple records
 */
export function validateRecords(
  records: any[],
  dataSource: 'BAAN' | 'COUPA'
): {
  validCount: number
  invalidCount: number
  validationErrors: Array<{ recordId: any; issues: string[] }>
} {
  const schema = dataSource === 'BAAN' ? BAAN_PROCUREMENT_SCHEMA : COUPA_FINANCIAL_SCHEMA
  let validCount = 0
  let invalidCount = 0
  const validationErrors: Array<{ recordId: any; issues: string[] }> = []

  for (const record of records) {
    const validation = validateRecord(record, schema)
    
    if (validation.valid) {
      validCount++
    } else {
      invalidCount++
      validationErrors.push({
        recordId: record.id || 'unknown',
        issues: [
          ...validation.missing.map(field => `Missing required field: ${field}`),
          ...validation.errors
        ]
      })
    }
  }

  return {
    validCount,
    invalidCount,
    validationErrors
  }
}
