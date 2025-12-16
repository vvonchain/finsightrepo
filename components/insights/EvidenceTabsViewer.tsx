'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Download, Table2, Loader2, Search, X, Filter, AlertCircle, BarChart3, CheckCircle, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { EnhancedInsight } from '@/lib/types/insights'
import { formatCurrency, formatNumber } from '@/lib/utils/number-format'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'

/**
 * Enable verbose logging for debugging (disable in production)
 * Set NODE_ENV=production to disable detailed client-side logs
 */
const ENABLE_VERBOSE_LOGGING = process.env.NODE_ENV !== 'production'

interface EvidenceFile {
  id: number
  evidence_type: string
  file_path: string
  record_count: number
  total_spend: number
  generated_at: string
}

interface EvidenceTabsViewerProps {
  insightId: number
  insight?: EnhancedInsight
}

const EVIDENCE_TYPE_LABELS: Record<string, string> = {
  'raw_transactions': 'Raw Transactions',
  'baanspending': 'Baan Transactions',
  'coupaspending': 'Coupa Transactions',
  'procurement_to_pay': 'P2P Combined',
  'validation_pivot_supplier': 'By Supplier',
  'validation_pivot_entity': 'By Entity',
  'validation_pivot_cost_group': 'By Cost Group',
  'validation_pivot_commodity': 'By Commodity',
  'validation_pivot_coupa_detailed': 'Coupa Detailed',
  'validation_pivot_quarterly': 'By Quarter',
  'pivot_monthly_payment': 'Payment Terms - Monthly',
  'pivot_quarterly_payment': 'Payment Terms - Quarterly'
}

// Insights that should NOT show baanspending transactions (user requested for #3 and #4 only)
const COUPA_ONLY_INSIGHTS = [3, 4]

// Insights that should NOT show supplier pivot table (user requested for #6)
const HIDE_SUPPLIER_PIVOT_INSIGHTS = [6]

// Define available pivot table options with labels
const PIVOT_OPTIONS: Record<string, string> = {
  'yearly': 'By Fiscal Year',
  'quarterly': 'By Quarter',
  'supplier': 'By Supplier',
  'commodity': 'By Commodity',
  'cost_group': 'By Cost Group',
  'coupa_account': 'By Coupa Account',
  'entity': 'By Entity'
}

export function EvidenceTabsViewer({ insightId, insight }: EvidenceTabsViewerProps) {
  const [rawTransactions, setRawTransactions] = useState<any[]>([])
  const [pivotTables, setPivotTables] = useState<Record<string, any[]>>({})
  const [loading, setLoading] = useState(true)
  const [filterText, setFilterText] = useState('')
  const [approvalStatus, setApprovalStatus] = useState<'pending' | 'approved' | 'rejected' | 'unknown'>('unknown')
  const [expandedPivots, setExpandedPivots] = useState<Record<string, boolean>>({})
  const [selectedPivots, setSelectedPivots] = useState<Record<string, boolean>>({})
  
  // Helper to parse numbers from strings with commas, currency symbols, parentheses (negative), etc.
  const parseNumericValue = (value: any): number => {
    if (typeof value === 'number') {
      return value
    }
    
    let strValue = String(value).trim()
    
    // Handle accounting notation: (12,345.67) means -12,345.67
    let isNegative = false
    if (strValue.startsWith('(') && strValue.endsWith(')')) {
      isNegative = true
      strValue = strValue.slice(1, -1).trim() // Remove parentheses
    }
    
    // Sanitize string: remove commas, dollar signs, whitespace
    const sanitized = strValue
      .replace(/[$,\s]/g, '') // Remove $, commas, whitespace
      .trim()
    
    const num = parseFloat(sanitized)
    return isNegative ? -num : num
  }

  useEffect(() => {
    loadEvidenceData()
  }, [insightId])

  const loadEvidenceData = async () => {
    try {
      setLoading(true)

      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[EvidenceTabsViewer] ===== LOADING EVIDENCE START (Insight ${insightId}) =====`)
      }
      
      // Check if evidence is approved
      const approvalResponse = await fetch(`/api/evidence/approved/${insightId}`)
      
      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[EvidenceTabsViewer] API Response Status: ${approvalResponse.status} ${approvalResponse.statusText}`)
        console.log(`[EvidenceTabsViewer] API Response OK: ${approvalResponse.ok}`)
        console.log(`[EvidenceTabsViewer] API Response Headers:`, {
          contentType: approvalResponse.headers.get('content-type'),
          contentLength: approvalResponse.headers.get('content-length')
        })
      }
      
      // Handle non-ok responses
      if (!approvalResponse.ok) {
        let errorDetails: any = null
        const errorText = await approvalResponse.text()
        
        // Try to parse as JSON for structured error details
        try {
          errorDetails = JSON.parse(errorText)
          console.error(`[EvidenceTabsViewer] API Error Response (JSON):`, errorDetails)
          
          // Surface meaningful error details to user
          if (errorDetails.error) {
            toast.error(`Evidence Error: ${errorDetails.error}`)
          } else {
            toast.error(`Failed to load evidence: ${approvalResponse.status} ${approvalResponse.statusText}`)
          }
          
          // Log additional diagnostic info if available
          if (errorDetails.expectedPath) {
            console.error(`[EvidenceTabsViewer] Expected evidence path:`, errorDetails.expectedPath)
          }
        } catch (e) {
          // Not JSON, log as plain text
          console.error(`[EvidenceTabsViewer] API Error Response (Text):`, errorText)
          toast.error(`Failed to load evidence: ${approvalResponse.status} ${approvalResponse.statusText}`)
        }
        
        return
      }
      
      const approvalData = await approvalResponse.json()
      
      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[EvidenceTabsViewer] ===== API RESPONSE DATA =====`)
        console.log(`[EvidenceTabsViewer] Full response structure:`, {
          approved: approvalData.approved,
          status: approvalData.status,
          insightId: approvalData.insightId,
          hasEvidence: !!approvalData.evidence,
          evidenceKeys: approvalData.evidence ? Object.keys(approvalData.evidence) : []
        })
      }
      
      if (approvalData.evidence) {
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[EvidenceTabsViewer] Evidence details:`, {
            rawTransactionCount: approvalData.evidence.rawTransactions?.length || 0,
            rawTransactionCountField: approvalData.evidence.rawTransactionCount,
            hasPivots: !!approvalData.evidence.pivots,
            pivotKeys: approvalData.evidence.pivots ? Object.keys(approvalData.evidence.pivots) : [],
            pivotCount: approvalData.evidence.pivots ? Object.keys(approvalData.evidence.pivots).length : 0,
            pivotFilesArray: approvalData.evidence.pivotFiles || []
          })
        }
        
        // Log each pivot table's details
        if (approvalData.evidence.pivots) {
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[EvidenceTabsViewer] Individual pivot details:`)
            Object.entries(approvalData.evidence.pivots).forEach(([key, data]: [string, any]) => {
              console.log(`  - ${key}: ${Array.isArray(data) ? data.length : 'N/A'} rows`)
            })
          }
        }
      }

      if (approvalData.approved && approvalData.evidence) {
        // Load from approved evidence
        if (ENABLE_VERBOSE_LOGGING) {
          console.log('[EvidenceTabsViewer] ✓ Loading approved evidence (raw + pivots)')
        }
        setApprovalStatus('approved')

        const { evidence } = approvalData
        const rawTxns = evidence.rawTransactions || []
        const pivots = evidence.pivots || {}
        
        // DIAGNOSTIC LOGGING: Track raw transactions loaded
        if (ENABLE_VERBOSE_LOGGING) {
          console.log('[EvidenceTabsViewer] Raw transactions loaded (no client-side filtering):', rawTxns.length)
          console.log(`[EvidenceTabsViewer] Setting state with:`, {
            rawTransactions: rawTxns.length,
            pivotTables: Object.keys(pivots).length
          })
        }
        
        setRawTransactions(rawTxns)
        setPivotTables(pivots)
        
        // Auto-expand all pivots by default
        const initialExpanded: Record<string, boolean> = {}
        const initialSelected: Record<string, boolean> = {}
        Object.keys(pivots).forEach(key => {
          initialExpanded[key] = true
          // Select yearly and cost_group by default, others unchecked
          initialSelected[key] = key === 'yearly' || key === 'cost_group'
        })
        setExpandedPivots(initialExpanded)
        setSelectedPivots(initialSelected)
        
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[EvidenceTabsViewer] ✓ Successfully loaded ${rawTxns.length} raw transactions and ${Object.keys(pivots).length} pivot tables`)
          console.log(`[EvidenceTabsViewer] ===== LOADING EVIDENCE COMPLETE =====`)
        }
        return
      }

      // Fall back to on-demand evidence generation (not yet implemented for new layout)
      if (ENABLE_VERBOSE_LOGGING) {
        console.warn('[EvidenceTabsViewer] No approved evidence available')
        console.log(`[EvidenceTabsViewer] Approval status: ${approvalData.status}`)
      }
      setApprovalStatus(approvalData.status || 'pending')
      setRawTransactions([])
      setPivotTables({})
      
    } catch (error) {
      console.error('[EvidenceTabsViewer] ===== ERROR LOADING EVIDENCE =====')
      console.error('[EvidenceTabsViewer] Error type:', error instanceof Error ? error.constructor.name : typeof error)
      console.error('[EvidenceTabsViewer] Error message:', error instanceof Error ? error.message : String(error))
      console.error('[EvidenceTabsViewer] Error stack:', error instanceof Error ? error.stack : 'N/A')
      console.error('[EvidenceTabsViewer] Full error object:', error)
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred'
      toast.error(`Failed to load evidence data: ${errorMessage}`)
    } finally {
      setLoading(false)
    }
  }

  // Check if this insight should only show Coupa data (hide baanspending)
  const isCoupaOnlyInsight = COUPA_ONLY_INSIGHTS.includes(insightId)

  // Apply search text filtering only - show ALL evidence as generated and approved
  const filteredTransactions = useMemo(() => {
    if (!rawTransactions.length) {
      return []
    }
    
    let filtered = rawTransactions
    
    // For Coupa-only insights, filter out baanspending transactions
    if (isCoupaOnlyInsight) {
      filtered = filtered.filter(row => {
        const dataSource = row.data_source?.toLowerCase() || ''
        return dataSource !== 'baanspending'
      })
    }
    
    // Only apply search text filtering if user has entered search text
    if (!filterText) return filtered
    
    const searchLower = filterText.toLowerCase()
    const searchFiltered = filtered.filter(row => {
      return Object.values(row).some(value => 
        String(value).toLowerCase().includes(searchLower)
      )
    })
    
    if (ENABLE_VERBOSE_LOGGING && rawTransactions.length !== searchFiltered.length) {
      console.log(`[EvidenceTabsViewer] Search filter results:`, {
        beforeSearch: rawTransactions.length,
        afterSearch: searchFiltered.length,
        searchTerm: filterText
      })
    }
    
    return searchFiltered
  }, [rawTransactions, filterText, isCoupaOnlyInsight])
  
  // Generate Coupa Account aggregation for Factory Equipment & Surcharges only
  const coupaAccountAggregation = useMemo(() => {
    if (!filteredTransactions.length) return []
    
    // Filter for Factory Equipment and Surcharges accounts only (exact match requested by user)
    const relevantAccounts = filteredTransactions.filter(row => {
      // Check multiple possible account field names
      const account = (row.account || row.coupa_account || row.coupa_account_name || '').toLowerCase()
      // Only match "factory equipment" or "surcharges" - nothing else
      return account.includes('factory equipment') || 
             account.includes('surcharges') ||
             account === 'surcharges'
    })
    
    if (relevantAccounts.length === 0) return []
    
    // Aggregate by account
    const accountGroups: Record<string, { total: number, count: number }> = {}
    
    relevantAccounts.forEach(row => {
      const account = row.account || row.coupa_account || row.coupa_account_name || 'Unknown Account'
      const amount = parseNumericValue(row.spend_amount || row.coupa_amount || row.amount || row.reporting_total || row.baan_reporting_total || 0)
      
      if (!accountGroups[account]) {
        accountGroups[account] = { total: 0, count: 0 }
      }
      accountGroups[account].total += amount
      accountGroups[account].count += 1
    })
    
    // Convert to array and sort by total spend
    return Object.entries(accountGroups)
      .map(([account, data]) => ({
        account,
        total_spend: data.total,
        transaction_count: data.count
      }))
      .sort((a, b) => b.total_spend - a.total_spend)
  }, [filteredTransactions])
  
  // Toggle pivot selection
  const togglePivotSelection = (pivotKey: string) => {
    setSelectedPivots(prev => ({
      ...prev,
      [pivotKey]: !prev[pivotKey]
    }))
  }
  
  // Calculate totals for raw transactions
  const transactionTotals = useMemo(() => {
    if (!filteredTransactions.length) return {}
    
    const totals: Record<string, number> = {}
    const firstRow = filteredTransactions[0]
    const columns = Object.keys(firstRow)
    
    for (const col of columns) {
      const colLower = col.toLowerCase()
      // Sum numeric columns that represent money or counts
      if (colLower.includes('spend') || 
          colLower.includes('amount') || 
          colLower.includes('total') ||
          colLower.includes('invoice') && !colLower.includes('number') && !colLower.includes('date')) {
        const numericValues = filteredTransactions
          .map(row => parseNumericValue(row[col]))
          .filter(val => !isNaN(val))
        
        totals[col] = numericValues.reduce((sum, val) => sum + val, 0)
      }
    }
    
    return totals
  }, [filteredTransactions])
  
  // Toggle pivot expansion
  const togglePivot = (pivotKey: string) => {
    setExpandedPivots(prev => ({
      ...prev,
      [pivotKey]: !prev[pivotKey]
    }))
  }

  // Technical/database columns to exclude from CSV exports and table display
  // NOTE: Server-side filtering is the primary defense, this is backup
  const TECHNICAL_COLUMNS = [
    // Embedding columns (MUST be filtered from exports)
    'supplier_embedding',
    'supplier_embedding_768',
    'commodity_embedding',
    'commodity_embedding_768',
    'combined_text_embedding',
    'combined_text_embedding_768',
    'search_text',
    // Already filtered columns
    'supplier_e',
    'commodit',
    'combined_search_text',
    'combined_text_embe',
    // Generic technical columns
    'embedding',
    'vector',
    'search_vector',
    'tsv',
    'tsvector',
    // Metadata columns
    'id',
    'created_at',
    'updated_at',
    'deleted_at',
    // Internal parsing columns
    'parsed_data',
    'parsed data'
  ]

  // Clean column name for user-friendly display
  const cleanColumnName = (columnName: string): string => {
    // Handle common abbreviations and technical names
    const nameMap: Record<string, string> = {
      'hfm_entity': 'HFM Entity',
      'hfm_cost_group': 'HFM Cost Group',
      'fim_account': 'FIM Account',
      'gl_account': 'GL Account',
      'cost_center': 'Cost Center',
      'fiscal_year_number': 'Fiscal Year',
      'fiscal_year': 'Fiscal Year',
      'fiscal_quarter': 'Quarter',
      'fiscal_quarter_number': 'Quarter',
      'fiscal_month': 'Month',
      'transaction_count': 'Transactions',
      'invoice_date': 'Invoice Date',
      'invoice_created_date': 'Invoice Date',
      'transaction_date': 'Transaction Date',
      'total_spend': 'Total Spend',
      'spend_amount': 'Spend Amount',
      'reporting_total': 'Spend Amount',
      'avg_unit_price': 'Avg Unit Price',
      'commodity': 'Commodity',
      'supplier': 'Supplier',
      'invoice_number': 'Invoice #',
      'po_ship_to_city': 'Location',
      'data_source': 'Data Source',
      'quarter_year': 'Quarter-Year',
      'q1': 'Q1',
      'q2': 'Q2',
      'q3': 'Q3',
      'q4': 'Q4'
    }

    const lower = columnName.toLowerCase()
    if (nameMap[lower]) {
      return nameMap[lower]
    }

    // Default: capitalize first letter of each word, replace underscores with spaces
    return columnName
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  // Format values for display in evidence tables with proper currency and number formatting
  const formatEvidenceValue = (columnName: string, value: any): string => {
    // Handle null/undefined
    if (value === null || value === undefined || value === '') return '-'
    
    // Check if it's the TOTAL row label
    if (value === 'TOTAL' || value === 'Total' || value === 'Grand Total') {
      return String(value)
    }
    
    const colLower = columnName.toLowerCase()
    
    // Map PROCUREMENT_TO_PAY to actual table name for data_source column
    if (colLower === 'data_source' || colLower === 'source') {
      const sourceValue = String(value).toUpperCase()
      if (sourceValue === 'PROCUREMENT_TO_PAY' || sourceValue === 'P2P' || sourceValue === 'FACT_P2P_UNIFIED') {
        return 'baan_coupa_matched'
      }
      // Return the value as-is if it's already a table name
      return String(value)
    }
    
    // Detect year columns - return as plain string (no formatting, no commas)
    if (colLower === 'year' || colLower === 'fiscal_year' || colLower === 'yr') {
      // Convert to string and remove decimals - ensure it's displayed as "2023" not "2,023"
      const yearStr = String(value).replace(/\.0+$/, '').replace(/,/g, '')
      return yearStr
    }
    
    // Detect YoY change columns - return as number without percentage symbol
    if (colLower.includes('yoy') || colLower.includes('y-o-y') || colLower.includes('year_over_year')) {
      const numValue = parseNumericValue(value)
      if (!isNaN(numValue)) {
        // Return as plain number with 1 decimal place, no % symbol
        return numValue.toFixed(1)
      }
    }
    
    // Detect month columns - return as plain string (no formatting)
    if (colLower === 'month' || colLower === 'fiscal_month' || colLower.includes('month')) {
      return String(value).replace(/\.0+$/, '')
    }
    
    // Detect currency columns: spend, amount, total, invoice (but not invoice_number or invoice_date)
    const isCurrency = (
      colLower.includes('spend') ||
      colLower.includes('amount') ||
      colLower.includes('total') ||
      (colLower.includes('invoice') && !colLower.includes('number') && !colLower.includes('date'))
    )
    
    // Detect count/quantity columns
    const isCount = (
      colLower.includes('count') ||
      colLower.includes('quantity') ||
      colLower.includes('qty')
    )
    
    // Parse as number using sanitization helper
    const numValue = parseNumericValue(value)
    
    if (!isNaN(numValue)) {
      if (isCurrency) {
        // Format as currency with no decimals for clean display: "$1,234"
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 0,
          maximumFractionDigits: 0
        }).format(numValue)
      } else if (isCount) {
        // Format as number with no decimals: "1,234"
        return new Intl.NumberFormat('en-US', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 0
        }).format(numValue)
      } else {
        // Other numeric columns - format with no decimals for clean display
        return new Intl.NumberFormat('en-US', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 0
        }).format(numValue)
      }
    }
    
    // Not numeric - return as string
    return String(value)
  }

  // Filter out technical columns from data
  const filterTechnicalColumns = (data: any[]): any[] => {
    if (!data || data.length === 0) return data

    return data.map(row => {
      const cleaned: any = {}
      Object.keys(row).forEach(key => {
        // Only include non-technical columns
        if (!TECHNICAL_COLUMNS.some(tech => key.toLowerCase().includes(tech.toLowerCase()))) {
          cleaned[key] = row[key]
        }
      })
      return cleaned
    })
  }

  // Priority column order for better readability (commodity/supplier first for baan data)
  const PRIORITY_COLUMNS = [
    'fiscal_year', 'year', 'fiscal_quarter', 'quarter', 'fiscal_month', 'month',
    'commodity', 'supplier',
    'spend_amount', 'reporting_total', 'amount', 'total_spend',
    'invoice_number', 'transaction_date', 'invoice_created_date',
    'location', 'po_ship_to_city', 'data_source'
  ]

  // Get user-friendly columns (excluding technical ones) with priority ordering
  const getUserFriendlyColumns = (data: any[]): string[] => {
    if (!data || data.length === 0) return []
    const allColumns = Object.keys(data[0])
    const filteredColumns = allColumns.filter(col => 
      !TECHNICAL_COLUMNS.some(tech => col.toLowerCase().includes(tech.toLowerCase()))
    )
    
    // Sort columns: priority columns first, then alphabetically
    return filteredColumns.sort((a, b) => {
      const aLower = a.toLowerCase()
      const bLower = b.toLowerCase()
      const aIndex = PRIORITY_COLUMNS.findIndex(p => aLower === p || aLower.includes(p))
      const bIndex = PRIORITY_COLUMNS.findIndex(p => bLower === p || bLower.includes(p))
      
      // If both are priority columns, sort by priority order
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex
      // Priority columns come first
      if (aIndex !== -1) return -1
      if (bIndex !== -1) return 1
      // Otherwise alphabetical
      return aLower.localeCompare(bLower)
    })
  }

  const downloadCSV = (data: any[], filename: string) => {
    if (!data || data.length === 0) {
      toast.error('No data available to download')
      return
    }
    
    try {
      // Filter out technical columns and clean data for export
      const cleanedData = filterTechnicalColumns(data)
      
      if (cleanedData.length === 0 || Object.keys(cleanedData[0]).length === 0) {
        toast.error('No exportable data available')
        return
      }

      // Get cleaned headers with user-friendly names
      const rawHeaders = Object.keys(cleanedData[0])
      const friendlyHeaders = rawHeaders.map(h => cleanColumnName(h))
      
      const csvRows = [friendlyHeaders.join(',')]
      
      for (const row of cleanedData) {
        const values = rawHeaders.map(header => {
          const val = row[header]
          // Format values for CSV export
          let formatted = val
          
          // Format currency values
          const colLower = header.toLowerCase()
          if (typeof val === 'number' && (
            colLower.includes('spend') || 
            colLower.includes('amount') || 
            colLower.includes('total') ||
            colLower === 'q1' || colLower === 'q2' || colLower === 'q3' || colLower === 'q4'
          )) {
            formatted = val.toFixed(2)
          }
          
          const escaped = ('' + formatted).replace(/"/g, '""')
          return `"${escaped}"`
        })
        csvRows.push(values.join(','))
      }
      
      const csvContent = csvRows.join('\n')
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      
      toast.success(`File downloaded successfully (${friendlyHeaders.length} columns, ${cleanedData.length} rows)`)
    } catch (error) {
      console.error('[EvidenceTabsViewer] Error downloading CSV:', error)
      toast.error('Failed to download file')
    }
  }

  const formatCurrency = (amount: number): string => {
    if (typeof amount !== 'number' || isNaN(amount)) return '$0'
    
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }

  const formatNumber = (num: number): string => {
    return num.toLocaleString()
  }

  const formatPercentage = (value: number): string => {
    if (typeof value !== 'number' || isNaN(value)) return '0%'
    return `${value.toFixed(1)}%`
  }

  const isGrandTotalRow = (row: any): boolean => {
    const firstValue = Object.values(row)[0]
    if (typeof firstValue === 'string') {
      const lower = firstValue.toLowerCase()
      return lower.includes('grand total') || lower.includes('total')
    }
    return false
  }

  const renderTransactionsTable = (data: any[], totals: Record<string, number>) => {
    if (data.length === 0) {
      return (
        <div className="text-center py-8">
          <AlertCircle className="h-12 w-12 text-slate-400 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">
            {filterText 
              ? 'No matching transactions found' 
              : 'No transaction evidence available for this insight'}
          </p>
          {filterText && (
            <p className="text-sm text-slate-500 mt-2">
              Try clearing the search filter to see all transactions
            </p>
          )}
        </div>
      )
    }

    // Get user-friendly columns (excluding technical ones)
    const displayColumns = getUserFriendlyColumns(data)

    return (
      <div className="space-y-3">
        {/* Sidebar-style scrollable container with max height */}
        <div className="overflow-x-auto overflow-y-auto max-h-[600px] border border-slate-200 rounded-lg shadow-sm">
          <table className="w-full text-xs border-collapse relative">
            <thead className="sticky top-0 z-10">
              <tr className="border-b-2 border-slate-300 bg-slate-100">
                {displayColumns.map((col, idx) => (
                  <th 
                    key={col} 
                    className={`text-left py-3 px-4 text-slate-700 font-semibold whitespace-nowrap ${
                      idx === 0 ? 'sticky left-0 bg-slate-100 shadow-[2px_0_4px_rgba(0,0,0,0.1)] z-20' : ''
                    }`}
                  >
                    {cleanColumnName(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, idx) => (
                <tr key={idx} className="border-b border-slate-200 hover:bg-slate-50">
                  {displayColumns.map((col, colIdx) => (
                    <td 
                      key={col} 
                      className={`py-2 px-4 text-slate-900 ${
                        colIdx === 0 ? 'sticky left-0 bg-white hover:bg-slate-50 shadow-[2px_0_4px_rgba(0,0,0,0.05)] z-10 font-medium' : ''
                      }`}
                    >
                      {formatCellValue(row[col], col)}
                    </td>
                  ))}
                </tr>
              ))}
              {/* Totals Row */}
              {Object.keys(totals).length > 0 && (
                <tr className="bg-blue-50 border-t-2 border-blue-300 sticky bottom-0">
                  {displayColumns.map((col, idx) => (
                    <td 
                      key={col} 
                      className={`py-3 px-4 text-blue-900 font-bold ${
                        idx === 0 ? 'sticky left-0 bg-blue-50 shadow-[2px_0_4px_rgba(0,0,0,0.1)] z-20' : ''
                      }`}
                    >
                      {idx === 0 ? 'TOTAL' : (totals[col] ? formatCellValue(totals[col], col) : '')}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500 italic">
          Tip: Scroll horizontally to view all columns. First column is pinned for easy reference.
        </p>
      </div>
    )
  }

  const renderPivotTable = (data: any[], pivotName: string) => {
    if (data.length === 0) {
      return (
        <div className="text-center py-4 text-slate-500">
          No data available
        </div>
      )
    }

    // Filter out validation rows, baseline calculation rows, separator rows, and Total rows
    // The CSV files may include metadata rows that should not be displayed as data
    const filteredData = data.filter(row => {
      const firstValue = Object.values(row)[0]
      if (typeof firstValue === 'string') {
        const lower = firstValue.toLowerCase().trim()
        // Filter out separator rows (---)
        if (lower === '---' || lower === '-' || lower.startsWith('---')) return false
        // Filter out baseline calculation metadata rows
        if (lower.includes('baseline calculation')) return false
        if (lower.includes('2-year total')) return false
        if (lower.includes('2-year average')) return false
        if (lower.includes('annualized baseline')) return false
        if (lower.includes('year total')) return false
        if (lower.includes('year average')) return false
        // Filter out validation status rows
        if (lower.includes('validation status')) return false
        if (lower.includes('expected baseline')) return false
        if (lower.includes('actual grand total')) return false
        if (lower.includes('grand total')) return false
        // Remove rows where first column is exactly "Total"
        if (lower === 'total') return false
      }
      // Also filter out rows where fiscal year is just a number like "2" (malformed parsing)
      if (typeof firstValue === 'number' && firstValue < 100) return false
      return true
    })

    if (filteredData.length === 0) {
      return (
        <div className="text-center py-4 text-slate-500">
          No data available
        </div>
      )
    }

    // Get user-friendly columns (excluding technical ones, "Percentage of Total", and YoY columns)
    const displayColumns = getUserFriendlyColumns(filteredData).filter(col => {
      const colLower = col.toLowerCase()
      return !colLower.includes('percentage') && 
             !colLower.includes('% of total') &&
             !colLower.includes('yoy') &&
             !colLower.includes('y-o-y') &&
             !colLower.includes('year_over_year') &&
             !colLower.includes('change') &&
             col !== 'Percentage of Total'
    })

    return (
      <div className="space-y-2">
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-300 bg-slate-50">
                {displayColumns.map(col => (
                  <th key={col} className="text-left py-2 px-3 text-slate-700 font-semibold whitespace-nowrap">
                    {cleanColumnName(col)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredData.map((row, idx) => {
                const isTotalRow = isGrandTotalRow(row)
                return (
                  <tr 
                    key={idx} 
                    className={`border-b border-slate-200 ${
                      isTotalRow 
                        ? 'bg-blue-50 border-t-2 border-blue-300' 
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    {displayColumns.map(col => (
                      <td 
                        key={col} 
                        className={`py-2 px-3 ${isTotalRow ? 'text-blue-900 font-bold' : 'text-slate-900'}`}
                      >
                        {formatEvidenceValue(col, row[col])}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {displayColumns.length > 6 && (
          <p className="text-xs text-blue-600 italic flex items-center gap-1">
            <span>→</span> Scroll horizontally to view all {displayColumns.length} columns
          </p>
        )}
      </div>
    )
  }

  const formatDate = (value: any): string => {
    if (!value) return 'N/A'
    try {
      const date = new Date(value)
      if (isNaN(date.getTime())) return String(value)
      return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit' 
      })
    } catch (e) {
      return String(value)
    }
  }

  const formatCellValue = (value: any, columnName: string): string => {
    if (value === null || value === undefined) return '-'
    
    const colLower = columnName.toLowerCase()
    
    // CRITICAL: Check for date columns FIRST (before currency check)
    // This prevents invoice_date from being formatted as currency
    if (colLower.includes('date') || 
        colLower.includes('day') ||
        colLower === 'invoice_date' ||
        colLower === 'transaction_date' ||
        colLower === 'created_date' ||
        colLower === 'updated_date') {
      return formatDate(value)
    }
    
    // Format percentage columns
    if (colLower.includes('percent') || colLower.includes('% of')) {
      const num = parseNumericValue(value)
      if (!isNaN(num)) {
        return formatPercentage(num)
      }
    }
    
    // Format currency columns (now invoice_date won't match this)
    if (colLower.includes('spend') || 
        colLower.includes('amount') || 
        colLower.includes('total') ||
        (colLower.includes('invoice') && !colLower.includes('number') && !colLower.includes('date')) ||
        colLower === 'q1' || colLower === 'q2' || colLower === 'q3' || colLower === 'q4' ||
        colLower === 'year total') {
      const num = parseNumericValue(value)
      if (!isNaN(num)) {
        return formatCurrency(num)
      }
    }
    
    // Format transaction count
    if (colLower.includes('transaction')) {
      const num = parseNumericValue(value)
      if (!isNaN(num)) {
        return formatNumber(num)
      }
    }
    
    return String(value)
  }

  if (loading) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900">
            <Table2 className="h-5 w-5 text-slate-600" />
            Evidence Data
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (rawTransactions.length === 0 && Object.keys(pivotTables).length === 0) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-900">
            <Table2 className="h-5 w-5 text-slate-600" />
            Evidence Data
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-slate-500">
            No evidence data available for this insight
          </div>
        </CardContent>
      </Card>
    )
  }

  // Sort pivot keys for consistent display (include all pivots)
  // Filter out supplier pivot for specific insights
  const shouldHideSupplierPivot = HIDE_SUPPLIER_PIVOT_INSIGHTS.includes(insightId)
  
  const sortedPivotKeys = Object.keys(pivotTables)
    .filter(key => {
      // Hide supplier pivot for specified insights
      if (shouldHideSupplierPivot && key === 'supplier') return false
      return true
    })
    .sort((a, b) => {
      // Yearly pivot first
      if (a === 'yearly' && b !== 'yearly') return -1
      if (a !== 'yearly' && b === 'yearly') return 1
      // Payment pivots last
      if (a.includes('payment') && !b.includes('payment')) return 1
      if (!a.includes('payment') && b.includes('payment')) return -1
      return a.localeCompare(b)
    })

  return (
    <div className="space-y-6">
      {/* Coupa Account Aggregation (Factory Equipment & Surcharges) */}
      {coupaAccountAggregation.length > 0 && (
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-slate-900">
              <Table2 className="h-5 w-5 text-green-600" />
              Coupa Account Summary: Equipment & Surcharges
            </CardTitle>
            <CardDescription className="mt-1">
              Aggregated spend by Coupa account for Factory Equipment and Surcharges categories only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-green-50">
                  <tr className="border-b border-green-200">
                    <th className="text-left py-3 px-4 font-semibold text-green-900">Account</th>
                    <th className="text-right py-3 px-4 font-semibold text-green-900">Total Spend</th>
                    <th className="text-right py-3 px-4 font-semibold text-green-900">Transactions</th>
                  </tr>
                </thead>
                <tbody>
                  {coupaAccountAggregation.map((row, idx) => (
                    <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-2 px-4 text-slate-900">{row.account}</td>
                      <td className="py-2 px-4 text-right text-slate-900 font-medium">
                        {formatCurrency(row.total_spend)}
                      </td>
                      <td className="py-2 px-4 text-right text-slate-600">
                        {row.transaction_count.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {/* Total row */}
                  <tr className="bg-green-100 border-t-2 border-green-300">
                    <td className="py-3 px-4 font-bold text-green-900">TOTAL</td>
                    <td className="py-3 px-4 text-right font-bold text-green-900">
                      {formatCurrency(coupaAccountAggregation.reduce((sum, r) => sum + r.total_spend, 0))}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-green-900">
                      {coupaAccountAggregation.reduce((sum, r) => sum + r.transaction_count, 0).toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Pivot Tables Section */}
      {sortedPivotKeys.length > 0 && (
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-slate-900">
              <BarChart3 className="h-5 w-5 text-slate-600" />
              Analysis Pivot Tables
            </CardTitle>
            <CardDescription className="mt-1 space-y-2">
              <div>Pre-aggregated strategic views showing different breakdowns of the evidence data.</div>
              {/* Pivot Table Selector */}
              <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-slate-200">
                <span className="text-xs font-medium text-slate-700 mr-2">Show tables:</span>
                {sortedPivotKeys.map(pivotKey => {
                  const label = PIVOT_OPTIONS[pivotKey] || pivotKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
                  const isSelected = selectedPivots[pivotKey] === true
                  return (
                    <label 
                      key={pivotKey}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-xs cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-100 text-blue-800 border border-blue-300' : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => togglePivotSelection(pivotKey)}
                        className="w-3 h-3 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      {label}
                    </label>
                  )
                })}
              </div>
            </CardDescription>
          </CardHeader>
          
          <CardContent className="space-y-6">
            {sortedPivotKeys
              .filter(pivotKey => selectedPivots[pivotKey] === true)
              .map((pivotKey, index, filteredKeys) => {
              const pivotData = pivotTables[pivotKey]
              const isExpanded = expandedPivots[pivotKey] !== false // Default to expanded
              
              // Determine pivot label
              let pivotLabel = PIVOT_OPTIONS[pivotKey] || 
                              EVIDENCE_TYPE_LABELS[`validation_pivot_${pivotKey}`] || 
                              EVIDENCE_TYPE_LABELS[`pivot_${pivotKey}`] ||
                              pivotKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
              
              return (
                <div key={pivotKey} className="space-y-3">
                  {/* Pivot Header */}
                  <div className="flex items-center justify-between">
                    <Button
                      variant="ghost"
                      onClick={() => togglePivot(pivotKey)}
                      className="flex items-center gap-2 hover:bg-slate-100 px-2 -mx-2"
                    >
                      {isExpanded ? (
                        <AlertCircle className="h-4 w-4 text-slate-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-slate-400" />
                      )}
                      <span className="font-semibold text-slate-900">{pivotLabel}</span>
                      <Badge variant="outline" className="ml-2">
                        {pivotData.length} rows
                      </Badge>
                    </Button>
                    <Button
                      onClick={() => downloadCSV(pivotData, `Insight-${insightId}-pivot-${pivotKey}.csv`)}
                      size="sm"
                      variant="outline"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      CSV
                    </Button>
                  </div>

                  {/* Pivot Table (Collapsible) */}
                  {isExpanded && (
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                      <div className="max-h-[400px] overflow-y-auto">
                        {renderPivotTable(pivotData, pivotLabel)}
                      </div>
                    </div>
                  )}

                  {/* Separator between pivots */}
                  {index < filteredKeys.length - 1 && (
                    <div className="border-t border-slate-200 mt-4" />
                  )}
                </div>
              )
            })}
            
            {/* No pivots selected message */}
            {sortedPivotKeys.filter(k => selectedPivots[k]).length === 0 && (
              <div className="text-center py-8 text-slate-500">
                <AlertCircle className="h-8 w-8 mx-auto mb-2 text-slate-400" />
                <p>No pivot tables selected. Use the checkboxes above to show analysis tables.</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
