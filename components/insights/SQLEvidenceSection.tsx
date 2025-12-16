'use client'

import { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { 
  Code, 
  Database, 
  Filter, 
  ChevronDown, 
  ChevronUp,
  Copy,
  Check,
  Table2,
  Info,
  Download
} from 'lucide-react'
import { toast } from 'sonner'
import { formatCurrency } from '@/lib/utils/number-format'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { formatSQL, createSQLFileContent } from '@/lib/utils/sql-formatter'

interface SQLEvidenceSectionProps {
  insightId: number
  sql?: string
  filters?: {
    commodity?: string
    supplier?: string
    hfmEntity?: string
    costGroup?: string
    costCenter?: string
    account?: string
    fiscalYears?: number[]
    quarters?: string[]
    location?: string
    limit?: number
  }
  evidenceData?: any[]
  dataSource?: string
  location?: string // Direct prop for SQL interpolation
}


export function SQLEvidenceSection({ 
  insightId,
  sql, 
  filters,
  evidenceData = [],
  dataSource = 'baanspending',
  location
}: SQLEvidenceSectionProps) {
  const [showSQL, setShowSQL] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showAllRows, setShowAllRows] = useState(false)

  // Merge location prop into filters for SQL interpolation
  const mergedFilters = useMemo(() => ({
    ...filters,
    location: filters?.location || location
  }), [filters, location])

  // Use centralized SQL formatter with parameter interpolation
  const displaySQL = useMemo(() => {
    if (!sql) return ''
    return formatSQL(sql, {
      addComments: false,
      addDocumentation: false,
      includeContext: mergedFilters
    })
  }, [sql, mergedFilters])

  // Generate downloadable SQL file with full documentation
  const downloadableSQL = useMemo(() => {
    if (!sql) return ''
    return createSQLFileContent(sql, mergedFilters, evidenceData)
  }, [sql, mergedFilters, evidenceData])

  const handleDownloadSQL = () => {
    const blob = new Blob([downloadableSQL], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `insight_${insightId}_evidence.sql`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success('SQL file downloaded')
  }

  const handleCopySQL = async () => {
    if (!displaySQL) return
    try {
      await navigator.clipboard.writeText(displaySQL)
      setCopied(true)
      toast.success('SQL copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      toast.error('Failed to copy SQL')
    }
  }

  const normalizedSource = dataSource.toLowerCase()
  const isBaanSource = normalizedSource === 'baanspending'
  const isCoupaSource = normalizedSource === 'coupaspending'
  const isMatchedSource = normalizedSource === 'baan_coupa_matched'

  const activeFilters = useMemo(() => {
    const active: { label: string; value: string }[] = []
    
    if (isBaanSource) {
      if (filters?.commodity) {
        active.push({ label: 'Commodity', value: filters.commodity })
      }
      if (filters?.supplier) {
        active.push({ label: 'Supplier', value: filters.supplier })
      }
    } else if (isCoupaSource) {
      if (filters?.hfmEntity) {
        active.push({ label: 'HFM Entity', value: filters.hfmEntity })
      }
      if (filters?.costGroup) {
        active.push({ label: 'Cost Group', value: filters.costGroup })
      }
      if (filters?.costCenter) {
        active.push({ label: 'Cost Center', value: filters.costCenter })
      }
      if (filters?.account) {
        active.push({ label: 'Account', value: filters.account })
      }
    } else if (isMatchedSource) {
      if (filters?.commodity) {
        active.push({ label: 'Commodity', value: filters.commodity })
      }
      if (filters?.supplier) {
        active.push({ label: 'Supplier', value: filters.supplier })
      }
      if (filters?.hfmEntity) {
        active.push({ label: 'HFM Entity', value: filters.hfmEntity })
      }
      if (filters?.costGroup) {
        active.push({ label: 'Cost Group', value: filters.costGroup })
      }
    }
    
    if (filters?.fiscalYears && filters.fiscalYears.length > 0) {
      active.push({ label: 'Fiscal Years', value: filters.fiscalYears.map(y => `FY${y}`).join(', ') })
    }
    if (filters?.quarters && filters.quarters.length > 0) {
      active.push({ label: 'Quarters', value: filters.quarters.join(', ') })
    }
    return active
  }, [filters, isBaanSource, isCoupaSource, isMatchedSource])

  const columns = useMemo(() => {
    if (!evidenceData || evidenceData.length === 0) return []
    const firstRow = evidenceData[0]
    const allCols = Object.keys(firstRow).filter(col => 
      !col.startsWith('_') && 
      col !== 'id' &&
      col !== 'created_at' &&
      col !== 'updated_at'
    )
    
    if (isCoupaSource) {
      const hasRefNum = allCols.includes('reference_number')
      if (hasRefNum) {
        const otherCols = allCols.filter(c => c !== 'reference_number')
        return ['reference_number', ...otherCols]
      }
    }
    
    return allCols
  }, [evidenceData, isCoupaSource])

  const displayedRows = showAllRows ? evidenceData : evidenceData.slice(0, 50)

  const handleDownloadCSV = () => {
    if (!evidenceData || evidenceData.length === 0) return
    
    const headers = columns.join(',')
    const rows = evidenceData.map(row => 
      columns.map(col => {
        const value = row[col]
        if (value === null || value === undefined) return ''
        const strValue = String(value)
        if (strValue.includes(',') || strValue.includes('"') || strValue.includes('\n')) {
          return `"${strValue.replace(/"/g, '""')}"`
        }
        return strValue
      }).join(',')
    )
    
    const csv = [headers, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `insight_${insightId}_evidence_data.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success(`Downloaded ${evidenceData.length} records`)
  }

  const formatColumnName = (col: string): string => {
    return col
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  const formatCellValue = (value: any, column: string): string => {
    if (value === null || value === undefined) return '-'
    
    const numericColumns = ['amount', 'total', 'spend', 'reporting_total', 'total_spend', 'baan_total', 'coupa_total']
    const isNumeric = numericColumns.some(nc => column.toLowerCase().includes(nc))
    
    if (isNumeric && typeof value === 'number') {
      return formatCurrency(value)
    }
    
    if (typeof value === 'number') {
      return value.toLocaleString()
    }
    
    return String(value)
  }

  if (!displaySQL && evidenceData.length === 0) {
    return null
  }

  return (
    <Card className="border-blue-200 bg-blue-50/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Database className="h-5 w-5 text-blue-600" />
          SQL Query & Evidence Data
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">

        {activeFilters.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <Filter className="h-4 w-4 text-blue-600" />
              Applied Filters & Context
            </div>
            <div className="flex flex-wrap gap-2">
              {activeFilters.map((filter, idx) => (
                <Badge 
                  key={idx} 
                  variant="outline" 
                  className="bg-white border-blue-300 text-blue-800 px-3 py-1 text-sm"
                >
                  <span className="font-semibold mr-1">{filter.label}:</span>
                  {filter.value}
                </Badge>
              ))}
              <Badge 
                variant="outline" 
                className="bg-white border-gray-300 text-gray-700 px-3 py-1 text-sm"
              >
                <span className="font-semibold mr-1">Data Source:</span>
                {dataSource}
              </Badge>
            </div>
            <div className="flex items-start gap-2 text-xs text-gray-600 bg-blue-100/50 p-3 rounded-lg">
              <Info className="h-4 w-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <span>
                The transaction data below is filtered to show only records matching the above criteria. 
                This provides full traceability that all transactions belong to the specified {activeFilters[0]?.label.toLowerCase() || 'category'}.
              </span>
            </div>
          </div>
        )}

        {displaySQL && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowSQL(!showSQL)}
                className="gap-2 text-blue-700 border-blue-300 hover:bg-blue-100"
              >
                <Code className="h-4 w-4" />
                {showSQL ? 'Hide SQL Query' : 'Show SQL Query'}
                {showSQL ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
              
              {showSQL && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleCopySQL}
                    className="gap-2"
                  >
                    {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Copied!' : 'Copy'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDownloadSQL}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    Download .sql
                  </Button>
                </div>
              )}
            </div>
            
            {showSQL && (
              <div className="rounded-lg overflow-hidden">
                <SyntaxHighlighter 
                  language="sql" 
                  style={vscDarkPlus}
                  customStyle={{
                    margin: 0,
                    padding: '1rem',
                    fontSize: '0.875rem',
                    borderRadius: '0.5rem'
                  }}
                  wrapLines={true}
                  wrapLongLines={true}
                >
                  {displaySQL}
                </SyntaxHighlighter>
              </div>
            )}
          </div>
        )}

        {evidenceData.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                <Table2 className="h-4 w-4 text-blue-600" />
                Evidence Transaction Data
                <Badge variant="secondary" className="ml-2">
                  {evidenceData.length.toLocaleString()} records
                </Badge>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadCSV}
                className="gap-2 text-blue-700 border-blue-300 hover:bg-blue-100"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </Button>
            </div>
            
            <div className="border rounded-lg overflow-hidden bg-white">
              <div className="max-h-[400px] overflow-y-auto overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-b sticky top-0">
                    <tr>
                      {columns.map((col) => (
                        <th 
                          key={col} 
                          className="px-4 py-3 text-left font-semibold text-gray-700 whitespace-nowrap bg-gray-50"
                        >
                          {formatColumnName(col)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {displayedRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-gray-50">
                        {columns.map((col) => (
                          <td 
                            key={col} 
                            className="px-4 py-2 text-gray-600 whitespace-nowrap"
                          >
                            {formatCellValue(row[col], col)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {evidenceData.length > 50 && (
                <div className="border-t bg-gray-50 px-4 py-3 text-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowAllRows(!showAllRows)}
                    className="text-blue-600 hover:text-blue-800"
                  >
                    {showAllRows 
                      ? `Show first 50 of ${evidenceData.length.toLocaleString()} records` 
                      : `Show all ${evidenceData.length.toLocaleString()} records`
                    }
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

      </CardContent>
    </Card>
  )
}
