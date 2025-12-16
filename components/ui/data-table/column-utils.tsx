"use client"

import { ColumnDef } from "@tanstack/react-table"
import { Badge } from "@/components/ui/badge"

export const COLUMN_LABELS: Record<string, string> = {
  id: 'ID',
  invoice_number: 'Invoice #',
  baan_invoice_number: 'Baan Invoice #',
  invoice_created_date: 'Invoice Date',
  invoice_date: 'Invoice Date',
  fiscal_year_number: 'Fiscal Year',
  coupa_fiscal_year_number: 'Fiscal Year',
  baan_year: 'Year',
  year: 'Year',
  month: 'Month',
  baan_month: 'Month',
  quarter: 'Quarter',
  baan_quarter: 'Quarter',
  quarter_year: 'Quarter-Year',
  commodity: 'Commodity',
  baan_commodity: 'Commodity',
  description: 'Description',
  baan_description: 'Description',
  supplier: 'Supplier',
  baan_supplier: 'Supplier',
  reporting_total: 'Amount',
  baan_reporting_total: 'Baan Amount',
  po_ship_to_city: 'Ship To City',
  baan_po_ship_to_city: 'Ship To City',
  location: 'Location',
  chart_of_accounts: 'Chart of Accounts',
  accounting_currency: 'Currency',
  spend_classification: 'Classification',
  reference: 'Reference #',
  coupa_reference: 'Reference #',
  fiscal_quarter_number: 'Fiscal Quarter',
  coupa_fiscal_quarter_number: 'Fiscal Quarter',
  fiscal_year_month: 'Fiscal Month',
  fiscal_quarter: 'Fiscal Quarter',
  fiscal_day: 'Fiscal Day',
  finalization_date: 'Finalization Date',
  hfm_entity: 'HFM Entity',
  coupa_hfm_entity: 'HFM Entity',
  hfm_cost_group: 'Cost Group',
  coupa_hfm_cost_group: 'Cost Group',
  fim_account: 'FIM Account',
  coupa_fim_account: 'FIM Account',
  account_code: 'Account Code',
  coupa_account_code: 'Account Code',
  account: 'Account',
  coupa_account: 'Account',
  cost_center_code: 'Cost Center Code',
  cost_center: 'Cost Center',
  coupa_cost_center: 'Cost Center',
  amount: 'Amount',
  coupa_amount: 'Coupa Amount',
  transaction_type_code: 'Transaction Type',
  coupa_transaction_type_code: 'Transaction Type',
  is_matched: 'Matched',
  total_amount: 'Total Amount',
  total_spend: 'Total Spend',
  transaction_count: 'Transactions',
  avg_amount: 'Avg Amount',
  percentage: 'Percentage',
}

export function getColumnLabel(columnId: string): string {
  return COLUMN_LABELS[columnId] || columnId
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (l) => l.toUpperCase())
}

export function isAmountColumn(columnName: string): boolean {
  const amountPatterns = [
    'amount', 'total', 'spend', 'cost', 'price', 'value', 'sum',
    'reporting_total', 'coupa_amount', 'baan_reporting_total'
  ]
  const lowerName = columnName.toLowerCase()
  return amountPatterns.some(pattern => lowerName.includes(pattern))
}

export function isDateColumn(columnName: string): boolean {
  const datePatterns = ['date', 'day', 'created_at', 'updated_at', 'timestamp']
  const lowerName = columnName.toLowerCase()
  return datePatterns.some(pattern => lowerName.includes(pattern))
}

export function isPercentageColumn(columnName: string): boolean {
  const percentPatterns = ['percent', 'pct', 'rate', 'ratio']
  const lowerName = columnName.toLowerCase()
  return percentPatterns.some(pattern => lowerName.includes(pattern))
}

export function formatCurrency(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '—'
  
  const absValue = Math.abs(value)
  const formatted = absValue.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
  
  return value < 0 ? `(${formatted})` : formatted
}

export function formatNumber(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '—'
  return value.toLocaleString('en-US')
}

export function formatPercentage(value: number): string {
  if (value === null || value === undefined || isNaN(value)) return '—'
  return `${value.toFixed(1)}%`
}

export function formatDate(value: any): string {
  if (!value) return '—'
  const date = new Date(value)
  if (isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatCellValue(value: any, columnName: string): React.ReactNode {
  if (value === null || value === undefined) {
    return <span className="text-muted-foreground">—</span>
  }

  if (isAmountColumn(columnName)) {
    const num = typeof value === 'number' ? value : parseFloat(value)
    if (!isNaN(num)) {
      return (
        <span className={num < 0 ? 'text-red-600 font-medium' : 'text-green-700 font-medium'}>
          {formatCurrency(num)}
        </span>
      )
    }
  }

  if (isDateColumn(columnName)) {
    return formatDate(value)
  }

  if (isPercentageColumn(columnName)) {
    const num = typeof value === 'number' ? value : parseFloat(value)
    if (!isNaN(num)) {
      return formatPercentage(num)
    }
  }

  if (columnName === 'is_matched') {
    return value ? (
      <Badge variant="default" className="bg-green-100 text-green-800 hover:bg-green-100">Matched</Badge>
    ) : (
      <Badge variant="secondary">Unmatched</Badge>
    )
  }

  if (typeof value === 'number') {
    return formatNumber(value)
  }

  if (typeof value === 'string' && value.length > 60) {
    return (
      <span title={value} className="cursor-help">
        {value.substring(0, 57)}...
      </span>
    )
  }

  return String(value)
}

export function generateColumnsFromData<T extends Record<string, any>>(
  data: T[],
  options?: {
    excludeColumns?: string[]
    columnOrder?: string[]
    customFormatters?: Record<string, (value: any) => React.ReactNode>
  }
): ColumnDef<T>[] {
  if (!data || data.length === 0) return []

  const firstRow = data[0]
  let columnKeys = Object.keys(firstRow)

  const excludePatterns = [
    'embedding', 'search_text', 'created_at', 'updated_at',
    ...(options?.excludeColumns || [])
  ]
  
  columnKeys = columnKeys.filter(key => 
    !excludePatterns.some(pattern => key.toLowerCase().includes(pattern.toLowerCase()))
  )

  if (options?.columnOrder) {
    const orderedKeys = options.columnOrder.filter(key => columnKeys.includes(key))
    const remainingKeys = columnKeys.filter(key => !options.columnOrder?.includes(key))
    columnKeys = [...orderedKeys, ...remainingKeys]
  }

  return columnKeys.map((key): ColumnDef<T> => ({
    accessorKey: key,
    header: getColumnLabel(key),
    cell: ({ row }) => {
      const value = row.getValue(key)
      
      if (options?.customFormatters?.[key]) {
        return options.customFormatters[key](value)
      }
      
      return formatCellValue(value, key)
    },
    enableSorting: true,
    enableHiding: true,
  }))
}

export function exportToCSV<T extends Record<string, any>>(
  data: T[],
  filename: string,
  columns?: string[]
): void {
  if (!data || data.length === 0) return

  const headers = columns || Object.keys(data[0])
  
  const csvContent = [
    headers.join(','),
    ...data.map(row =>
      headers.map(h => {
        const val = row[h]
        if (val === null || val === undefined) return ''
        const str = String(val)
        return str.includes(',') || str.includes('"') || str.includes('\n')
          ? `"${str.replace(/"/g, '""')}"`
          : str
      }).join(',')
    )
  ].join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
