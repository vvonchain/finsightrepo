"use client"

import * as React from "react"
import { useState, useMemo, useCallback } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { 
  Database, 
  Table2, 
  Download, 
  ChevronLeft, 
  ChevronRight,
  Maximize2,
  Minimize2,
  X
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { DataTable } from "@/components/ui/data-table/data-table"
import { DataTablePagination } from "@/components/ui/data-table/data-table-pagination"
import { 
  formatCurrency, 
  formatDate, 
  getColumnLabel,
  exportToCSV 
} from "@/components/ui/data-table/column-utils"

export interface TableResult {
  id: string
  label: string
  description?: string
  table: string
  data: Record<string, any>[]
  columns?: string[]
  totalCount?: number
  query?: string
}

interface MultiTableChatViewerProps {
  tables: TableResult[]
  title?: string
  compact?: boolean
  maxRows?: number
  allowExpand?: boolean
  onTableSelect?: (tableId: string) => void
}

const TABLE_ICONS: Record<string, string> = {
  baanspending: '📦',
  coupaspending: '📊',
  baan_coupa_matched: '🔗',
  ai_insights: '💡',
  default: '📋'
}

function getTableIcon(tableName: string): string {
  return TABLE_ICONS[tableName.toLowerCase()] || TABLE_ICONS.default
}

function generateColumns(data: Record<string, any>[], columns?: string[]): ColumnDef<Record<string, any>>[] {
  if (!data || data.length === 0) return []
  
  const columnKeys = columns || Object.keys(data[0])
  
  const excludePatterns = ['embedding', 'search_text', 'created_at', 'updated_at']
  const filteredKeys = columnKeys.filter(key => 
    !excludePatterns.some(pattern => key.toLowerCase().includes(pattern.toLowerCase()))
  )

  return filteredKeys.map((key): ColumnDef<Record<string, any>> => ({
    accessorKey: key,
    header: getColumnLabel(key),
    cell: ({ row }) => {
      const value = row.getValue(key)
      if (value === null || value === undefined) {
        return <span className="text-muted-foreground">—</span>
      }

      const isAmount = key.includes('total') || key.includes('amount') || key === 'reporting_total' || key.includes('spend') || key.includes('savings')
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

      if (key === 'is_matched') {
        return value ? (
          <Badge variant="default" className="bg-green-100 text-green-800">Matched</Badge>
        ) : (
          <Badge variant="secondary">Unmatched</Badge>
        )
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
}

function SingleTableView({ 
  table, 
  compact = false, 
  maxRows = 100,
  showPagination = true 
}: { 
  table: TableResult
  compact?: boolean
  maxRows?: number
  showPagination?: boolean
}) {
  const displayData = table.data.slice(0, maxRows)
  const columns = useMemo(() => generateColumns(displayData, table.columns), [displayData, table.columns])

  const handleExport = useCallback(() => {
    exportToCSV(table.data, `${table.table}_export`)
  }, [table])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">{getTableIcon(table.table)}</span>
          <div>
            <h4 className="font-medium text-sm">{table.label}</h4>
            {table.description && (
              <p className="text-xs text-muted-foreground">{table.description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs">
            {table.totalCount?.toLocaleString() || table.data.length.toLocaleString()} rows
          </Badge>
          <Button variant="ghost" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4" />
          </Button>
        </div>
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

      {table.data.length > maxRows && (
        <p className="text-xs text-muted-foreground text-center">
          Showing {maxRows} of {table.data.length} rows. Export to view all.
        </p>
      )}
    </div>
  )
}

export function MultiTableChatViewer({
  tables,
  title = "Evidence Data",
  compact = true,
  maxRows = 50,
  allowExpand = true,
  onTableSelect,
}: MultiTableChatViewerProps) {
  const [activeTable, setActiveTable] = useState(tables[0]?.id || '')
  const [isExpanded, setIsExpanded] = useState(false)

  if (!tables || tables.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center border rounded-lg bg-muted/30">
        <Database className="h-8 w-8 text-muted-foreground mb-2" />
        <p className="text-sm text-muted-foreground">No evidence data available</p>
      </div>
    )
  }

  const currentTable = tables.find(t => t.id === activeTable) || tables[0]

  const handleTableChange = (tableId: string) => {
    setActiveTable(tableId)
    onTableSelect?.(tableId)
  }

  if (tables.length === 1) {
    return (
      <Card className="border shadow-sm">
        <CardHeader className="py-3 px-4 border-b bg-muted/30">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Table2 className="h-4 w-4" />
              {title}
            </CardTitle>
            {allowExpand && (
              <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-hidden">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <span>{getTableIcon(tables[0].table)}</span>
                      {tables[0].label}
                    </DialogTitle>
                  </DialogHeader>
                  <ScrollArea className="h-[calc(90vh-100px)]">
                    <SingleTableView 
                      table={tables[0]} 
                      compact={false} 
                      maxRows={500}
                    />
                  </ScrollArea>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <SingleTableView table={tables[0]} compact={compact} maxRows={maxRows} />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border shadow-sm">
      <CardHeader className="py-3 px-4 border-b bg-muted/30">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Table2 className="h-4 w-4" />
            {title}
            <Badge variant="secondary" className="ml-2">
              {tables.length} tables
            </Badge>
          </CardTitle>
          {allowExpand && (
            <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Maximize2 className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-[95vw] max-h-[90vh] overflow-hidden">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Table2 className="h-5 w-5" />
                    {title}
                  </DialogTitle>
                </DialogHeader>
                <Tabs value={activeTable} onValueChange={handleTableChange} className="h-full">
                  <TabsList className="w-full justify-start overflow-x-auto">
                    {tables.map((table) => (
                      <TabsTrigger 
                        key={table.id} 
                        value={table.id}
                        className="flex items-center gap-2"
                      >
                        <span>{getTableIcon(table.table)}</span>
                        {table.label}
                        <Badge variant="outline" className="text-xs ml-1">
                          {table.data.length}
                        </Badge>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  <ScrollArea className="h-[calc(90vh-160px)] mt-4">
                    {tables.map((table) => (
                      <TabsContent key={table.id} value={table.id} className="mt-0">
                        <SingleTableView 
                          table={table} 
                          compact={false} 
                          maxRows={500}
                        />
                      </TabsContent>
                    ))}
                  </ScrollArea>
                </Tabs>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </CardHeader>
      
      <CardContent className="p-0">
        <Tabs value={activeTable} onValueChange={handleTableChange}>
          <div className="border-b bg-muted/20">
            <TabsList className="w-full justify-start rounded-none border-b-0 h-auto p-1 bg-transparent">
              {tables.map((table) => (
                <TabsTrigger 
                  key={table.id} 
                  value={table.id}
                  className="rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm px-3 py-1.5 text-xs"
                >
                  <span className="mr-1.5">{getTableIcon(table.table)}</span>
                  {table.label}
                  <Badge variant="outline" className="text-[10px] ml-1.5 px-1">
                    {table.data.length}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          
          <div className="p-4">
            {tables.map((table) => (
              <TabsContent key={table.id} value={table.id} className="mt-0">
                <SingleTableView table={table} compact={compact} maxRows={maxRows} />
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </CardContent>
    </Card>
  )
}

export function InlineEvidenceTable({ 
  data, 
  columns,
  label,
  tableName = 'evidence',
  maxRows = 25 
}: {
  data: Record<string, any>[]
  columns?: string[]
  label?: string
  tableName?: string
  maxRows?: number
}) {
  const tableResult: TableResult = {
    id: 'inline',
    label: label || 'Evidence',
    table: tableName,
    data,
    columns
  }

  return (
    <SingleTableView 
      table={tableResult} 
      compact 
      maxRows={maxRows}
      showPagination={false}
    />
  )
}
