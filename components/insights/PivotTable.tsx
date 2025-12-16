'use client'

import { useState, useMemo } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { ArrowUpDown, ArrowUp, ArrowDown, Download } from 'lucide-react'
import { formatCurrency, formatNumber, formatPercentage } from '@/lib/utils/number-format'
import { PivotTable as PivotTableType } from '@/lib/utils/pivot-generator'

interface PivotTableProps {
  pivotTable: PivotTableType
  maxRows?: number
}

type SortColumn = 'dimension' | 'transactionCount' | 'totalAmount' | 'percentage' | 'averageTransaction'
type SortDirection = 'asc' | 'desc'

export function PivotTable({ pivotTable, maxRows = 10 }: PivotTableProps) {
  const [sortColumn, setSortColumn] = useState<SortColumn>('totalAmount')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [showAll, setShowAll] = useState(false)

  const sortedRows = useMemo(() => {
    const sorted = [...pivotTable.rows].sort((a, b) => {
      let aValue: any = a[sortColumn]
      let bValue: any = b[sortColumn]

      if (sortColumn === 'dimension') {
        aValue = String(aValue).toLowerCase()
        bValue = String(bValue).toLowerCase()
        return sortDirection === 'asc' 
          ? aValue.localeCompare(bValue) 
          : bValue.localeCompare(aValue)
      }

      return sortDirection === 'asc' ? aValue - bValue : bValue - aValue
    })

    return showAll ? sorted : sorted.slice(0, maxRows)
  }, [pivotTable.rows, sortColumn, sortDirection, showAll, maxRows])

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortColumn(column)
      setSortDirection('desc')
    }
  }

  const getSortIcon = (column: SortColumn) => {
    if (sortColumn !== column) {
      return <ArrowUpDown className="h-4 w-4 ml-1 opacity-30" />
    }
    return sortDirection === 'asc' 
      ? <ArrowUp className="h-4 w-4 ml-1" />
      : <ArrowDown className="h-4 w-4 ml-1" />
  }

  const exportToCSV = () => {
    const headers = ['Dimension', 'Transaction Count', 'Total Amount', 'Percentage', 'Average Transaction']
    const rows = pivotTable.rows.map(row => [
      row.dimension,
      row.transactionCount,
      row.totalAmount,
      row.percentage,
      row.averageTransaction
    ])
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n')
    
    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pivot-${pivotTable.label.toLowerCase().replace(/\s+/g, '-')}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  if (!pivotTable.rows || pivotTable.rows.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        No data available for this pivot table
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Showing {sortedRows.length} of {pivotTable.rows.length} rows
        </div>
        <div className="flex gap-2">
          {pivotTable.rows.length > maxRows && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show Top 10' : `Show All (${pivotTable.rows.length})`}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={exportToCSV}
          >
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="font-semibold">
                <button
                  onClick={() => handleSort('dimension')}
                  className="flex items-center hover:text-foreground transition-colors"
                >
                  {pivotTable.label.replace('By ', '')}
                  {getSortIcon('dimension')}
                </button>
              </TableHead>
              <TableHead className="text-right font-semibold">
                <button
                  onClick={() => handleSort('transactionCount')}
                  className="flex items-center ml-auto hover:text-foreground transition-colors"
                >
                  Transactions
                  {getSortIcon('transactionCount')}
                </button>
              </TableHead>
              <TableHead className="text-right font-semibold">
                <button
                  onClick={() => handleSort('totalAmount')}
                  className="flex items-center ml-auto hover:text-foreground transition-colors"
                >
                  Total Amount
                  {getSortIcon('totalAmount')}
                </button>
              </TableHead>
              <TableHead className="text-right font-semibold">
                <button
                  onClick={() => handleSort('percentage')}
                  className="flex items-center ml-auto hover:text-foreground transition-colors"
                >
                  % of Total
                  {getSortIcon('percentage')}
                </button>
              </TableHead>
              <TableHead className="text-right font-semibold">
                <button
                  onClick={() => handleSort('averageTransaction')}
                  className="flex items-center ml-auto hover:text-foreground transition-colors"
                >
                  Avg Transaction
                  {getSortIcon('averageTransaction')}
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedRows.map((row, index) => (
              <TableRow key={index} className="hover:bg-muted/30 transition-colors">
                <TableCell className="font-medium">{row.dimension}</TableCell>
                <TableCell className="text-right">{formatNumber(row.transactionCount)}</TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(row.totalAmount)}</TableCell>
                <TableCell className="text-right">
                  <span className="inline-flex items-center gap-1">
                    {formatPercentage(row.percentage)}
                    <div className="w-16 h-2 bg-muted rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-blue-500" 
                        style={{ width: `${Math.min(row.percentage, 100)}%` }}
                      />
                    </div>
                  </span>
                </TableCell>
                <TableCell className="text-right font-mono">{formatCurrency(row.averageTransaction)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
