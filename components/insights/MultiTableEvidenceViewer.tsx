'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DataTable } from '@/components/ui/data-table'
import { Download, FileArchive, Database, Table, CheckCircle2, AlertCircle, BarChart3, Info } from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'
import JSZip from 'jszip'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatFiscalYear, isYearColumn } from '@/lib/utils/format'

interface EvidenceTable {
  name: string
  label: string
  description?: string
  whyNeeded?: string
  data: any[]
  rowCount?: number
  isEmpty?: boolean
  emptyReason?: string
  icon?: React.ReactNode
}

interface MultiTableEvidenceViewerProps {
  tables: EvidenceTable[]
  insightTitle: string
}

export function MultiTableEvidenceViewer({ tables, insightTitle }: MultiTableEvidenceViewerProps) {
  const [downloading, setDownloading] = useState(false)
  
  // Filter out empty tables - only show tables with actual data
  const nonEmptyTables = tables.filter(table => !table.isEmpty && table.data && table.data.length > 0)
  
  // Show sample in UI for performance, download ALL records in CSV
  const DISPLAY_SAMPLE_SIZE = 100

  const getSampleData = (data: any[]): any[] => {
    if (!data || data.length <= DISPLAY_SAMPLE_SIZE) {
      return data
    }
    return data.slice(0, DISPLAY_SAMPLE_SIZE)
  }

  const convertToCSV = (data: any[]): string => {
    if (!data || data.length === 0) return ''
    
    const headers = Object.keys(data[0])
    const csvRows = [headers.join(',')]
    
    for (const row of data) {
      const values = headers.map(header => {
        const val = row[header]
        const escaped = ('' + val).replace(/"/g, '""')
        return `"${escaped}"`
      })
      csvRows.push(values.join(','))
    }
    
    return csvRows.join('\n')
  }

  const downloadCSV = (csvContent: string, filename: string) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleDownloadTable = (table: EvidenceTable) => {
    const csv = convertToCSV(table.data)
    const filename = `${insightTitle.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-${table.name}.csv`
    downloadCSV(csv, filename)
    toast.success(`Downloaded ${table.label}`)
  }

  const handleDownloadZIP = async () => {
    setDownloading(true)
    try {
      const zip = new JSZip()

      // Add each table with data as a CSV file
      const tablesWithData = tables.filter(t => !t.isEmpty)
      tablesWithData.forEach(table => {
        const csv = convertToCSV(table.data)
        zip.file(`${table.name}.csv`, csv)
      })

      // Add README with metadata
      const readme = `Evidence Package for: ${insightTitle}
Generated: ${new Date().toLocaleString()}

Files included:
${tablesWithData.map(t => `- ${t.name}.csv: ${t.label} (${t.data.length} records)`).join('\n')}

Tables without data (not included in ZIP):
${tables.filter(t => t.isEmpty).map(t => `- ${t.label}: ${t.emptyReason || 'No data available'}`).join('\n')}

Note: All data represents manufacturing overhead analytics from Baan and Coupa systems.
2025 data is through Q2 only (H1 actuals).
`
      zip.file('README.txt', readme)

      // Generate ZIP
      const blob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${insightTitle.replace(/[^a-z0-9]/gi, '-').toLowerCase()}-evidence-package.zip`
      link.click()
      URL.revokeObjectURL(url)

      toast.success('Evidence package downloaded')
    } catch (error) {
      console.error('ZIP download failed:', error)
      toast.error('Failed to download evidence package')
    } finally {
      setDownloading(false)
    }
  }

  const generateColumns = (data: any[]): ColumnDef<any>[] => {
    if (!data || data.length === 0) return []

    const firstRow = data[0]
    return Object.keys(firstRow).map(key => ({
      accessorKey: key,
      header: key.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      cell: ({ row }: { row: any }) => {
        const value = row.getValue(key)
        
        // Format fiscal years as plain numbers (2023 not 2,023)
        if (isYearColumn(key)) {
          return formatFiscalYear(value)
        }
        
        // Format currency
        if (key.includes('amount') || key.includes('total') || key.includes('spend')) {
          const num = parseFloat(value)
          if (!isNaN(num)) {
            return <span className="font-mono">${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          }
        }
        
        // Format dates
        if (key.includes('date')) {
          try {
            const date = new Date(value)
            return date.toLocaleDateString()
          } catch {
            return value
          }
        }

        return value
      }
    }))
  }

  const totalRecords = tables.reduce((sum, table) => sum + (table.rowCount || table.data.length), 0)
  const tablesWithData = tables.filter(t => t.data.length > 0).length
  const totalPossibleTables = 6
  const coveragePercentage = Math.round((tablesWithData / totalPossibleTables) * 100)
  const meetsMinimumThreshold = totalRecords >= 50

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-5 w-5" />
              Evidence Data
            </CardTitle>
            <CardDescription>
              Supporting transaction data from multiple sources
            </CardDescription>
          </div>
          {nonEmptyTables.length > 1 && (
            <Button
              onClick={handleDownloadZIP}
              disabled={downloading}
              variant="outline"
              size="sm"
            >
              <FileArchive className="h-4 w-4 mr-2" />
              {downloading ? 'Generating...' : 'Download All (ZIP)'}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        
        {/* Evidence Coverage Indicator */}
        <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
          <div className="flex items-center gap-3">
            <Database className="h-4 w-4 text-slate-600" />
            <div className="text-sm">
              <span className="font-medium text-slate-900">{tablesWithData} of {totalPossibleTables}</span>
              <span className="text-slate-600"> evidence sources available</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {tables.map(table => (
              <TooltipProvider key={table.name}>
                <Tooltip>
                  <TooltipTrigger>
                    <div className={`w-2 h-2 rounded-full ${table.isEmpty ? 'bg-amber-300' : 'bg-emerald-500'}`} />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs">{table.label}: {table.isEmpty ? 'Not available' : `${(table.rowCount || 0).toLocaleString()} records`}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ))}
          </div>
        </div>
        
        <TooltipProvider>
        {nonEmptyTables.length === 0 ? (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-8 text-center">
            <Database className="h-12 w-12 text-slate-400 mx-auto mb-3" />
            <h4 className="text-base font-semibold text-slate-700 mb-2">No Evidence Data Available</h4>
            <p className="text-sm text-slate-600">This insight does not have supporting evidence tables at this time.</p>
          </div>
        ) : nonEmptyTables.length === 1 ? (
          <div className="space-y-3">
            {nonEmptyTables[0].description && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
                  <Table className="h-4 w-4" />
                  About This Data
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed">{nonEmptyTables[0].description}</p>
                {nonEmptyTables[0].whyNeeded && (
                  <div className="mt-3 pt-3 border-t border-slate-200">
                    <p className="text-xs text-slate-600"><strong>Why This Table Matters:</strong> {nonEmptyTables[0].whyNeeded}</p>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-wrap">
                <Table className="h-4 w-4 text-slate-500" />
                <span className="font-medium">{nonEmptyTables[0].label}</span>
                <span className="text-sm text-slate-500">
                  ({(nonEmptyTables[0].rowCount || nonEmptyTables[0].data.length).toLocaleString()} records)
                </span>
                {nonEmptyTables[0].data.length > DISPLAY_SAMPLE_SIZE && (
                  <Badge variant="secondary" className="text-xs">
                    Showing first {DISPLAY_SAMPLE_SIZE.toLocaleString()}
                  </Badge>
                )}
              </div>
              <Button
                onClick={() => handleDownloadTable(nonEmptyTables[0])}
                variant="outline"
                size="sm"
              >
                <Download className="h-4 w-4 mr-2" />
                Download CSV
              </Button>
            </div>
            <>
              <DataTable
                columns={generateColumns(getSampleData(nonEmptyTables[0].data))}
                data={getSampleData(nonEmptyTables[0].data)}
              />
              {nonEmptyTables[0].data.length > DISPLAY_SAMPLE_SIZE && (
                <div className="mt-3 text-center py-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-sm text-slate-600">
                    <Info className="h-4 w-4 inline mr-2" />
                    Showing first {DISPLAY_SAMPLE_SIZE.toLocaleString()} of {nonEmptyTables[0].data.length.toLocaleString()} records.
                    <strong className="ml-1">CSV download includes all records.</strong>
                  </p>
                </div>
              )}
            </>
          </div>
        ) : (
          <Tabs defaultValue={nonEmptyTables[0].name} className="w-full">
            <TabsList className="grid w-full" style={{ gridTemplateColumns: `repeat(${nonEmptyTables.length}, 1fr)` }}>
              {nonEmptyTables.map(table => (
                <TabsTrigger key={table.name} value={table.name} className="text-xs relative">
                  {table.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {nonEmptyTables.map(table => (
              <TabsContent key={table.name} value={table.name} className="space-y-3">
                {table.description && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                    <h4 className="text-sm font-semibold text-slate-900 mb-2 flex items-center gap-2">
                      <Table className="h-4 w-4" />
                      About This Data
                    </h4>
                    <p className="text-sm text-slate-700 leading-relaxed">{table.description}</p>
                    {table.whyNeeded && (
                      <div className="mt-3 pt-3 border-t border-slate-200">
                        <p className="text-xs text-slate-600"><strong>Why This Table Matters:</strong> {table.whyNeeded}</p>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-slate-500">{(table.rowCount || table.data.length).toLocaleString()} records</span>
                    {table.isEmpty && (
                      <Badge variant="outline" className="bg-amber-100 text-amber-800 border-amber-300 text-xs">
                        Empty
                      </Badge>
                    )}
                    {!table.isEmpty && table.data.length > DISPLAY_SAMPLE_SIZE && (
                      <Badge variant="secondary" className="text-xs">
                        Showing first {DISPLAY_SAMPLE_SIZE.toLocaleString()}
                      </Badge>
                    )}
                  </div>
                  {table.isEmpty ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled
                          >
                            <Download className="h-4 w-4 mr-2" />
                            Download CSV
                          </Button>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="max-w-xs">Cannot download: No data available for this table</p>
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <Button
                      onClick={() => handleDownloadTable(table)}
                      variant="outline"
                      size="sm"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Download CSV
                    </Button>
                  )}
                </div>
                {table.isEmpty ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-8 text-center">
                    <AlertCircle className="h-10 w-10 text-amber-600 mx-auto mb-3" />
                    <h4 className="text-base font-semibold text-amber-900 mb-2">No Data Available</h4>
                    <p className="text-sm text-amber-800 max-w-2xl mx-auto">{table.emptyReason || 'This table does not contain any data for this insight.'}</p>
                  </div>
                ) : (
                  <>
                    <DataTable
                      columns={generateColumns(getSampleData(table.data))}
                      data={getSampleData(table.data)}
                    />
                    {table.data.length > DISPLAY_SAMPLE_SIZE && (
                      <div className="mt-3 text-center py-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <p className="text-sm text-slate-600">
                          <Info className="h-4 w-4 inline mr-2" />
                          Showing first {DISPLAY_SAMPLE_SIZE.toLocaleString()} of {table.data.length.toLocaleString()} records.
                          <strong className="ml-1">CSV download includes all records.</strong>
                        </p>
                      </div>
                    )}
                  </>
                )}
              </TabsContent>
            ))}
          </Tabs>
        )}
        </TooltipProvider>
      </CardContent>
    </Card>
  )
}
