'use client'

import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { downloadCSVWithColumns } from '@/lib/services/csv-export-service'

interface EvidenceColumn {
  id: string
  header: string
  accessor: string
  type?: 'string' | 'number' | 'date' | 'currency'
  sortable?: boolean
}

interface EvidenceMetadata {
  query?: string
  timestamp?: string
  filters?: Record<string, any>
  [key: string]: any
}

interface EvidenceViewerProps {
  data: any[]
  columns: EvidenceColumn[]
  query?: string
  metadata?: EvidenceMetadata
  defaultCollapsed?: boolean
  className?: string
}

export function EvidenceViewer({
  data,
  columns,
  query,
  metadata = {},
  defaultCollapsed = true,
  className
}: EvidenceViewerProps) {
  const [isOpen, setIsOpen] = useState(!defaultCollapsed)
  const [sortColumn, setSortColumn] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [filterText, setFilterText] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 100

  const handleSort = (columnId: string) => {
    const column = columns.find((col) => col.id === columnId)
    if (!column?.sortable) return

    if (sortColumn === columnId) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortColumn(columnId)
      setSortDirection('asc')
    }
    setCurrentPage(1)
  }

  const filteredAndSortedData = useMemo(() => {
    let result = [...data]

    // Apply filter
    if (filterText) {
      result = result.filter((row) =>
        columns.some((col) => {
          const value = row[col.accessor]
          return value?.toString().toLowerCase().includes(filterText.toLowerCase())
        })
      )
    }

    // Apply sorting
    if (sortColumn) {
      result.sort((a, b) => {
        const aVal = a[sortColumn]
        const bVal = b[sortColumn]
        
        // Handle null/undefined
        if (aVal == null && bVal == null) return 0
        if (aVal == null) return 1
        if (bVal == null) return -1
        
        // Numeric comparison
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal
        }
        
        // String comparison
        const comparison = String(aVal).localeCompare(String(bVal))
        return sortDirection === 'asc' ? comparison : -comparison
      })
    }

    return result
  }, [data, columns, filterText, sortColumn, sortDirection])

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize
    return filteredAndSortedData.slice(startIndex, startIndex + pageSize)
  }, [filteredAndSortedData, currentPage, pageSize])

  const totalPages = Math.ceil(filteredAndSortedData.length / pageSize)

  const handleExportCSV = () => {
    const exportMetadata = {
      ...metadata,
      query: query || metadata.query,
      timestamp: metadata.timestamp || new Date().toISOString(),
      rowCount: filteredAndSortedData.length
    }

    const filename = `evidence-data-${new Date().toISOString().split('T')[0]}.csv`

    downloadCSVWithColumns(
      filteredAndSortedData,
      columns.map(col => ({
        header: col.header,
        accessor: col.accessor,
        type: col.type
      })),
      {
        filename,
        includeMetadata: true,
        metadata: exportMetadata
      }
    )
  }

  const formatCellValue = (value: any, column: EvidenceColumn) => {
    if (value === null || value === undefined) return '-'

    switch (column.type) {
      case 'currency':
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 0,
          maximumFractionDigits: 0,
        }).format(value)
      case 'number':
        return new Intl.NumberFormat('en-US', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        }).format(value)
      case 'date':
        try {
          return new Date(value).toLocaleDateString()
        } catch {
          return value
        }
      default:
        return value
    }
  }

  const formatRowCount = (count: number): string => {
    return count.toLocaleString('en-US')
  }

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className={cn("w-full", className)}>
      <Card className="w-full border-blue-200 bg-blue-50/50">
        <CardHeader className="pb-3">
          <CollapsibleTrigger asChild>
            <div className="flex items-center justify-between cursor-pointer hover:opacity-80 transition-opacity">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                <span className="font-semibold text-base">
                  {isOpen ? 'Evidence Data' : '📊 Evidence Data'}
                </span>
                <Badge variant="outline" className="bg-white">
                  {formatRowCount(filteredAndSortedData.length)} rows
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                {isOpen && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleExportCSV()
                    }}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    Download CSV
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                >
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </CollapsibleTrigger>
        </CardHeader>

        <CollapsibleContent>
          <CardContent className="space-y-4">
            {/* Query Display */}
            {query && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="text-xs font-medium text-blue-700 mb-1">Query:</p>
                <p className="text-sm text-gray-700">{query}</p>
              </div>
            )}

            {/* Filter Input */}
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-gray-400" />
              <Input
                placeholder="Filter table..."
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value)
                  setCurrentPage(1)
                }}
                className="max-w-sm"
              />
              {filterText && (
                <Badge variant="secondary" className="ml-2">
                  {filteredAndSortedData.length} / {data.length} rows
                </Badge>
              )}
            </div>

            {/* Table */}
            <div className="rounded-md border border-gray-200 bg-white overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {columns.map((column) => (
                      <TableHead key={column.id} className="whitespace-nowrap">
                        {column.sortable !== false ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSort(column.id)}
                            className="gap-1 h-auto p-0 hover:bg-transparent font-medium"
                          >
                            {column.header}
                            {sortColumn === column.id ? (
                              sortDirection === 'asc' ? (
                                <ArrowUp className="h-4 w-4" />
                              ) : (
                                <ArrowDown className="h-4 w-4" />
                              )
                            ) : (
                              <ArrowUpDown className="h-4 w-4 opacity-50" />
                            )}
                          </Button>
                        ) : (
                          column.header
                        )}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedData.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={columns.length}
                        className="text-center text-gray-500 py-8"
                      >
                        {filterText ? 'No matching data found' : 'No data available'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedData.map((row, rowIndex) => (
                      <TableRow key={`row-${rowIndex}`}>
                        {columns.map((column) => (
                          <TableCell
                            key={`${rowIndex}-${column.id}`}
                            className="whitespace-nowrap"
                          >
                            {formatCellValue(row[column.accessor], column)}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between">
                <div className="text-sm text-gray-600">
                  Showing {((currentPage - 1) * pageSize + 1).toLocaleString()} to{' '}
                  {Math.min(currentPage * pageSize, filteredAndSortedData.length).toLocaleString()} of{' '}
                  {filteredAndSortedData.length.toLocaleString()} results
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <div className="text-sm font-medium">
                    Page {currentPage} of {totalPages}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="gap-1"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
