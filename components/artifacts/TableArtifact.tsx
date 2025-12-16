'use client'

import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  TableIcon,
} from 'lucide-react'
import { TableArtifact as TableArtifactType, TableColumn } from '@/lib/types/streaming-events'

interface TableArtifactProps {
  artifact: TableArtifactType
  metadata?: {
    generated_at: string
    confidence?: number
  }
}

export function TableArtifact({ artifact, metadata }: TableArtifactProps) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [sortColumn, setSortColumn] = useState<string | null>(
    artifact.sorting?.column || null
  )
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(
    artifact.sorting?.direction || 'asc'
  )
  const [filterText, setFilterText] = useState('')
  const [currentPage, setCurrentPage] = useState(artifact.pagination?.page || 1)
  const pageSize = artifact.pagination?.pageSize || 10

  const handleSort = (columnId: string) => {
    const column = artifact.columns.find((col) => col.id === columnId)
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
    let result = [...artifact.data]

    if (filterText) {
      result = result.filter((row) =>
        artifact.columns.some((col) => {
          const value = row[col.accessor]
          return value?.toString().toLowerCase().includes(filterText.toLowerCase())
        })
      )
    }

    if (sortColumn) {
      result.sort((a, b) => {
        const aVal = a[sortColumn]
        const bVal = b[sortColumn]
        
        if (aVal === bVal) return 0
        
        const comparison = aVal > bVal ? 1 : -1
        return sortDirection === 'asc' ? comparison : -comparison
      })
    }

    return result
  }, [artifact.data, artifact.columns, filterText, sortColumn, sortDirection])

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize
    return filteredAndSortedData.slice(startIndex, startIndex + pageSize)
  }, [filteredAndSortedData, currentPage, pageSize])

  const totalPages = Math.ceil(filteredAndSortedData.length / pageSize)

  const handleExportCSV = () => {
    const headers = artifact.columns.map((col) => col.header).join(',')
    const rows = filteredAndSortedData
      .map((row) =>
        artifact.columns
          .map((col) => {
            const value = row[col.accessor]
            return typeof value === 'string' && value.includes(',')
              ? `"${value}"`
              : value
          })
          .join(',')
      )
      .join('\n')

    const csv = `${headers}\n${rows}`
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `table-export-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const formatCellValue = (value: any, column: TableColumn) => {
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
          maximumFractionDigits: 0,
        }).format(value)
      case 'date':
        return new Date(value).toLocaleDateString()
      default:
        return value
    }
  }

  return (
    <Card className="w-full border-purple-200 bg-purple-50/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TableIcon className="h-5 w-5 text-purple-600" />
            <CardTitle className="text-lg">Data Table</CardTitle>
            <Badge variant="outline" className="bg-white">
              {filteredAndSortedData.length} rows
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {metadata?.confidence && (
              <Badge variant="outline" className="bg-white">
                {Math.round(metadata.confidence * 100)}% confidence
              </Badge>
            )}
            {!isCollapsed && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                className="gap-2"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="h-7 w-7 p-0"
            >
              {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </CardHeader>
      {!isCollapsed && (
        <CardContent className="space-y-4">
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
          </div>

          <div className="rounded-md border border-gray-200 bg-white overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {artifact.columns.map((column) => (
                    <TableHead key={column.id} className="whitespace-nowrap">
                      {column.sortable ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleSort(column.id)}
                          className="gap-1 h-auto p-0 hover:bg-transparent"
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
                      colSpan={artifact.columns.length}
                      className="text-center text-gray-500"
                    >
                      No data found
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedData.map((row, rowIndex) => (
                    <TableRow key={`row-${rowIndex}`}>
                      {artifact.columns.map((column) => (
                        <TableCell key={`${rowIndex}-${column.id}`} className="whitespace-nowrap">
                          {formatCellValue(row[column.accessor], column)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-600">
                Showing {(currentPage - 1) * pageSize + 1} to{' '}
                {Math.min(currentPage * pageSize, filteredAndSortedData.length)} of{' '}
                {filteredAndSortedData.length} results
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Button>
                <div className="text-sm">
                  Page {currentPage} of {totalPages}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
