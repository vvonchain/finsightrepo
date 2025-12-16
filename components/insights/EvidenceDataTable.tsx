'use client'

import { useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/ui/data-table/data-table'
import { 
  formatCurrency, 
  formatDate, 
  getColumnLabel,
  exportToCSV 
} from '@/components/ui/data-table/column-utils'

interface EvidenceDataTableProps {
  data: Record<string, any>[]
  title?: string
  tableName?: string
  maxRows?: number
  compact?: boolean
  showExport?: boolean
}

export function EvidenceDataTable({
  data,
  title = 'Evidence',
  tableName = 'evidence',
  maxRows = 100,
  compact = true,
  showExport = true
}: EvidenceDataTableProps) {
  const columns = useMemo((): ColumnDef<Record<string, any>>[] => {
    if (!data || data.length === 0) return []
    
    const columnKeys = Object.keys(data[0])
    
    const excludePatterns = ['embedding', 'search_text', 'created_at', 'updated_at', 'id']
    const filteredKeys = columnKeys.filter(key => 
      !excludePatterns.some(pattern => key.toLowerCase() === pattern.toLowerCase())
    )

    return filteredKeys.map((key): ColumnDef<Record<string, any>> => ({
      accessorKey: key,
      header: getColumnLabel(key),
      cell: ({ row }) => {
        const value = row.getValue(key)
        if (value === null || value === undefined) {
          return <span className="text-muted-foreground">—</span>
        }

        const isAmount = key.includes('total') || key.includes('amount') || 
                         key.includes('spend') || key.includes('savings') ||
                         key === 'reporting_total'
        if (isAmount && typeof value === 'number') {
          return (
            <span className={value < 0 ? 'text-red-600 font-medium' : 'text-green-700 font-medium'}>
              {formatCurrency(value)}
            </span>
          )
        }

        if (key.includes('date') || key === 'fiscal_day' || key === 'finalization_date') {
          return formatDate(value)
        }

        if (typeof value === 'number') {
          return value.toLocaleString()
        }

        if (typeof value === 'string' && value.length > 50) {
          return (
            <span title={value} className="cursor-help">
              {value.substring(0, 47)}...
            </span>
          )
        }

        return String(value)
      },
      enableSorting: true,
    }))
  }, [data])

  const displayData = data.slice(0, maxRows)

  const handleExport = () => {
    exportToCSV(data, `${tableName}_export`)
  }

  if (!data || data.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        No evidence data available
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="font-medium text-sm">{title}</h4>
          <Badge variant="outline" className="text-xs">
            {data.length.toLocaleString()} rows
          </Badge>
        </div>
        {showExport && (
          <Button variant="ghost" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={displayData}
        compact={compact}
        striped
        stickyHeader
        emptyMessage="No data available"
        tableClassName="max-h-[400px]"
      />

      {data.length > maxRows && (
        <p className="text-xs text-muted-foreground text-center">
          Showing {maxRows} of {data.length} rows. Export to view all.
        </p>
      )}
    </div>
  )
}
