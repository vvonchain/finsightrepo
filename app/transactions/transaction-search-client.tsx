"use client"

import * as React from "react"
import { useState, useCallback, useMemo, useEffect } from "react"
import { ColumnDef, SortingState } from "@tanstack/react-table"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { 
  Search, 
  Loader2, 
  AlertCircle, 
  Download,
  Database,
  FileSpreadsheet,
  X,
  ChevronDown,
  MessageSquare
} from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Checkbox } from "@/components/ui/checkbox"
import { DataTable } from "@/components/ui/data-table/data-table"
import { DataTablePagination } from "@/components/ui/data-table/data-table-pagination"
import { 
  formatCurrency,
  formatDate,
  exportToCSV,
  getColumnLabel
} from "@/components/ui/data-table/column-utils"

type TableName = 'baanspending' | 'coupaspending' | 'baan_coupa_matched' | 'coupa_directspend'

interface TableMetadata {
  table: TableName
  columns: string[]
  searchableColumns: string[]
  filterableColumns: string[]
  sortableColumns: string[]
  facets: Record<string, { value: string; count: number }[]>
}

interface SearchResponse {
  data: Record<string, any>[]
  pagination: {
    page: number
    pageSize: number
    totalCount: number
    totalPages: number
    hasNextPage: boolean
    hasPrevPage: boolean
  }
  meta: {
    table: TableName
    columns: string[]
  }
}

const TABLE_CONFIGS: Record<TableName, {
  label: string
  icon: string
  color: string
  primaryColumns: string[]
  searchableFields: string[]
}> = {
  baanspending: {
    label: 'Baan Spending',
    icon: '📦',
    color: 'blue',
    primaryColumns: ['invoice_number', 'supplier', 'commodity', 'description', 'reporting_total', 'year', 'quarter', 'location'],
    searchableFields: ['invoice_number', 'supplier', 'commodity', 'description', 'location']
  },
  coupaspending: {
    label: 'Coupa Spending',
    icon: '📊',
    color: 'purple',
    primaryColumns: ['reference', 'hfm_entity', 'hfm_cost_group', 'fim_account', 'amount', 'fiscal_year_number', 'fiscal_quarter_number'],
    searchableFields: ['reference', 'hfm_entity', 'hfm_cost_group', 'fim_account', 'account']
  },
  baan_coupa_matched: {
    label: 'Matched Records',
    icon: '🔗',
    color: 'green',
    primaryColumns: ['baan_invoice_number', 'baan_supplier', 'baan_commodity', 'coupa_hfm_entity', 'coupa_hfm_cost_group', 'baan_reporting_total', 'coupa_amount'],
    searchableFields: ['baan_invoice_number', 'baan_supplier', 'baan_commodity', 'coupa_hfm_entity']
  },
  coupa_directspend: {
    label: 'Direct Spend Orders',
    icon: '🛒',
    color: 'orange',
    primaryColumns: ['po_number', 'order_date', 'requested_by', 'supplier', 'item', 'qty', 'price', 'line_total', 'order_status'],
    searchableFields: ['po_number', 'requested_by', 'supplier', 'item', 'account']
  }
}

type SearchMode = 'all' | 'supplier' | 'commodity'

const SEARCH_MODES = [
  { id: 'all' as SearchMode, label: 'All Fields', icon: '🔍' },
  { id: 'supplier' as SearchMode, label: 'Supplier', icon: '🏢' },
  { id: 'commodity' as SearchMode, label: 'Commodity Code', icon: '📋' }
]

const AVAILABLE_YEARS = [2025, 2024, 2023, 2022, 2021, 2020]

interface FacetedFilterProps {
  column: string
  facets: { value: string; count: number }[]
  selectedValues: string[]
  onSelectionChange: (values: string[]) => void
}

function FacetedFilter({ column, facets, selectedValues, onSelectionChange }: FacetedFilterProps) {
  const [searchTerm, setSearchTerm] = useState('')
  
  const filteredFacets = facets.filter(f => 
    f.value.toLowerCase().includes(searchTerm.toLowerCase())
  )
  
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 border-dashed">
          {getColumnLabel(column)}
          {selectedValues.length > 0 && (
            <Badge variant="secondary" className="ml-2 px-1.5 font-normal">
              {selectedValues.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={`Search ${getColumnLabel(column)}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-8"
            />
          </div>
        </div>
        <ScrollArea className="h-64">
          <div className="p-2 space-y-1">
            {filteredFacets.map((facet) => {
              const isSelected = selectedValues.includes(facet.value)
              return (
                <div
                  key={facet.value}
                  className={`flex items-center space-x-2 py-1.5 px-2 rounded-md cursor-pointer transition-colors ${
                    isSelected ? 'bg-accent' : 'hover:bg-muted'
                  }`}
                  onClick={() => {
                    if (isSelected) {
                      onSelectionChange(selectedValues.filter(v => v !== facet.value))
                    } else {
                      onSelectionChange([...selectedValues, facet.value])
                    }
                  }}
                >
                  <Checkbox checked={isSelected} className="pointer-events-none" />
                  <span className="flex-1 text-sm truncate">{facet.value}</span>
                  <span className="text-xs text-muted-foreground font-mono">
                    {facet.count.toLocaleString()}
                  </span>
                </div>
              )
            })}
            {filteredFacets.length === 0 && (
              <div className="text-center text-muted-foreground py-6 text-sm">
                No results found
              </div>
            )}
          </div>
        </ScrollArea>
        {selectedValues.length > 0 && (
          <div className="p-2 border-t">
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full h-8"
              onClick={() => onSelectionChange([])}
            >
              Clear filters
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function TransactionSearchClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  
  const [selectedTable, setSelectedTable] = useState<TableName>(
    (searchParams.get('table') as TableName) || 'baanspending'
  )
  const [globalSearch, setGlobalSearch] = useState(searchParams.get('search') || '')
  const [debouncedSearch, setDebouncedSearch] = useState(globalSearch)
  const [filters, setFilters] = useState<Record<string, string[]>>({})
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({})
  const [page, setPage] = useState(parseInt(searchParams.get('page') || '1'))
  const [pageSize, setPageSize] = useState(parseInt(searchParams.get('pageSize') || '25'))
  
  const [searchMode, setSearchMode] = useState<SearchMode>('all')
  const [selectedYears, setSelectedYears] = useState<number[]>([])
  
  const [metadata, setMetadata] = useState<TableMetadata | null>(null)
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(globalSearch)
    }, 300)
    return () => clearTimeout(timer)
  }, [globalSearch])

  useEffect(() => {
    async function fetchMetadata() {
      setIsLoadingMetadata(true)
      try {
        const response = await fetch(`/api/transactions/search?table=${selectedTable}`)
        const data = await response.json()
        setMetadata(data)
        setFilters({})
        setPage(1)
      } catch (error) {
        console.error('Failed to fetch metadata:', error)
      } finally {
        setIsLoadingMetadata(false)
      }
    }
    fetchMetadata()
  }, [selectedTable])

  useEffect(() => {
    async function fetchData() {
      setIsLoading(true)
      try {
        const response = await fetch('/api/transactions/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            table: selectedTable,
            page,
            pageSize,
            globalSearch: debouncedSearch || undefined,
            searchMode,
            years: selectedYears.length > 0 ? selectedYears : undefined,
            sortColumn: sorting[0]?.id,
            sortDirection: sorting[0]?.desc ? 'desc' : 'asc',
            filters: Object.fromEntries(
              Object.entries(filters).filter(([, v]) => v.length > 0)
            )
          })
        })
        const data = await response.json()
        setSearchResponse(data)
      } catch (error) {
        console.error('Failed to fetch data:', error)
      } finally {
        setIsLoading(false)
      }
    }
    if (metadata) {
      fetchData()
    }
  }, [selectedTable, page, pageSize, debouncedSearch, searchMode, selectedYears, sorting, filters, metadata])

  useEffect(() => {
    const params = new URLSearchParams()
    params.set('table', selectedTable)
    if (page > 1) params.set('page', String(page))
    if (pageSize !== 25) params.set('pageSize', String(pageSize))
    if (debouncedSearch) params.set('search', debouncedSearch)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [selectedTable, page, pageSize, debouncedSearch, pathname, router])

  const columns = useMemo((): ColumnDef<Record<string, any>>[] => {
    if (!searchResponse?.meta?.columns) return []
    
    return searchResponse.meta.columns.map((col): ColumnDef<Record<string, any>> => ({
      accessorKey: col,
      header: getColumnLabel(col),
      cell: ({ row }) => {
        const value = row.getValue(col)
        if (value === null || value === undefined) {
          return <span className="text-muted-foreground">—</span>
        }

        const isAmount = col.includes('total') || col.includes('amount') || col === 'reporting_total'
        if (isAmount && typeof value === 'number') {
          return (
            <span className={value < 0 ? 'text-red-600 font-medium' : 'text-green-700 font-medium'}>
              {formatCurrency(value)}
            </span>
          )
        }

        if (col.includes('date') || col === 'fiscal_day' || col === 'finalization_date') {
          return formatDate(value)
        }

        if (col === 'is_matched') {
          return value ? (
            <Badge variant="default" className="bg-green-100 text-green-800">Matched</Badge>
          ) : (
            <Badge variant="secondary">Unmatched</Badge>
          )
        }

        if (typeof value === 'string' && value.length > 40) {
          return (
            <span title={value} className="cursor-help">
              {value.substring(0, 37)}...
            </span>
          )
        }

        return String(value)
      },
      enableSorting: true,
      enableHiding: true,
    }))
  }, [searchResponse?.meta?.columns])

  const handleExport = useCallback(() => {
    if (searchResponse?.data) {
      exportToCSV(searchResponse.data, `${selectedTable}_export`)
    }
  }, [searchResponse, selectedTable])

  const handleTableChange = (table: TableName) => {
    setSelectedTable(table)
    setFilters({})
    setPage(1)
    setColumnVisibility({})
  }

  const clearAllFilters = () => {
    setFilters({})
    setGlobalSearch('')
    setSelectedYears([])
    setSearchMode('all')
    setPage(1)
  }

  const hasActiveFilters = Object.values(filters).some(v => v.length > 0) || globalSearch.trim() !== '' || selectedYears.length > 0
  const tableConfig = TABLE_CONFIGS[selectedTable]

  return (
    <Card className="border-0 shadow-sm bg-white">
      <CardHeader className="border-b bg-gray-50/50 pb-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{tableConfig.icon}</span>
            <div>
              <CardTitle className="text-lg">Search {tableConfig.label}</CardTitle>
              <CardDescription className="text-sm">
                {searchResponse?.pagination && (
                  <span>{searchResponse.pagination.totalCount.toLocaleString()} total records</span>
                )}
              </CardDescription>
            </div>
          </div>
          <Tabs value={selectedTable} onValueChange={(v) => handleTableChange(v as TableName)}>
            <TabsList className="bg-blue-50 border border-blue-200">
              <TabsTrigger value="baanspending" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white text-blue-700">
                📦 Baan
              </TabsTrigger>
              <TabsTrigger value="coupaspending" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white text-blue-700">
                📊 Coupa
              </TabsTrigger>
              <TabsTrigger value="baan_coupa_matched" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white text-blue-700">
                🔗 Matched
              </TabsTrigger>
              <TabsTrigger value="coupa_directspend" className="data-[state=active]:bg-orange-600 data-[state=active]:text-white text-orange-700">
                🛒 Orders
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>
      
      <CardContent className="p-6">
        {/* Search and Filter Controls */}
        <div className="space-y-4 mb-6">
          {/* Search Mode and Year Filters - for Baan table */}
          {selectedTable === 'baanspending' && (
            <div className="flex flex-wrap gap-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-blue-800">Search by:</span>
                <Select value={searchMode} onValueChange={(v) => { setSearchMode(v as SearchMode); setPage(1) }}>
                  <SelectTrigger className="w-44 h-9 bg-white border-blue-300">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SEARCH_MODES.map((mode) => (
                      <SelectItem key={mode.id} value={mode.id}>
                        <span className="flex items-center gap-2">
                          <span>{mode.icon}</span>
                          <span>{mode.label}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-blue-800">Years:</span>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 bg-white border-blue-300 hover:bg-blue-50">
                      {selectedYears.length === 0 ? 'All Years' : `${selectedYears.length} selected`}
                      <ChevronDown className="ml-2 h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-48 p-2" align="start">
                    <div className="space-y-1">
                      {AVAILABLE_YEARS.map((year) => {
                        const isSelected = selectedYears.includes(year)
                        return (
                          <div
                            key={year}
                            className={`flex items-center space-x-2 py-1.5 px-2 rounded-md cursor-pointer transition-colors ${
                              isSelected ? 'bg-blue-100' : 'hover:bg-gray-100'
                            }`}
                            onClick={() => {
                              if (isSelected) {
                                setSelectedYears(selectedYears.filter(y => y !== year))
                              } else {
                                setSelectedYears([...selectedYears, year].sort((a, b) => b - a))
                              }
                              setPage(1)
                            }}
                          >
                            <Checkbox checked={isSelected} className="pointer-events-none" />
                            <span className="text-sm font-medium">{year}</span>
                          </div>
                        )
                      })}
                    </div>
                    {selectedYears.length > 0 && (
                      <div className="pt-2 mt-2 border-t">
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="w-full h-8"
                          onClick={() => { setSelectedYears([]); setPage(1) }}
                        >
                          Clear years
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>

              {(searchMode !== 'all' || selectedYears.length > 0) && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-9 text-blue-700 hover:text-blue-900 hover:bg-blue-100"
                  onClick={() => { setSearchMode('all'); setSelectedYears([]); setPage(1) }}
                >
                  <X className="mr-1 h-3 w-3" />
                  Reset
                </Button>
              )}
            </div>
          )}

          <div className="flex gap-3 items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />
              <Input
                placeholder={
                  searchMode === 'supplier' ? 'Enter supplier name...' :
                  searchMode === 'commodity' ? 'Enter commodity code (e.g., 52-40-27)...' :
                  `Search ${tableConfig.label.toLowerCase()} (invoice, supplier, commodity...)`
                }
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-10 h-11 border-blue-300 focus:border-blue-500 focus:ring-blue-500"
              />
              {globalSearch && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0"
                  onClick={() => setGlobalSearch('')}
                >
                  <X className="h-3 w-3" />
                </Button>
              )}
            </div>

            <Button variant="outline" size="sm" onClick={handleExport} disabled={!searchResponse?.data?.length}>
              <Download className="h-4 w-4 mr-2" />
              Export
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  Columns <ChevronDown className="ml-2 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 max-h-80 overflow-auto">
                {columns.map((column) => {
                  const key = (column as any).accessorKey as string
                  return (
                    <DropdownMenuCheckboxItem
                      key={key}
                      checked={columnVisibility[key] !== false}
                      onCheckedChange={(value) => 
                        setColumnVisibility(prev => ({ ...prev, [key]: !!value }))
                      }
                    >
                      {getColumnLabel(key)}
                    </DropdownMenuCheckboxItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Faceted Filters */}
          {isLoadingMetadata ? (
            <div className="flex gap-2">
              {[1, 2, 3, 4].map(i => (
                <Skeleton key={i} className="h-9 w-32" />
              ))}
            </div>
          ) : metadata?.facets && (
            <div className="flex flex-wrap gap-2">
              {Object.entries(metadata.facets).map(([column, facets]) => (
                <FacetedFilter
                  key={column}
                  column={column}
                  facets={facets}
                  selectedValues={filters[column] || []}
                  onSelectionChange={(values) => {
                    setFilters(prev => ({ ...prev, [column]: values }))
                    setPage(1)
                  }}
                />
              ))}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" className="h-9" onClick={clearAllFilters}>
                  <X className="mr-2 h-4 w-4" />
                  Clear all
                </Button>
              )}
            </div>
          )}

          {/* Active Filter Badges */}
          {hasActiveFilters && (
            <div className="flex flex-wrap gap-2">
              {globalSearch && (
                <Badge variant="secondary" className="gap-1">
                  Search: "{globalSearch}"
                  <button onClick={() => setGlobalSearch('')} className="ml-1 hover:text-foreground">
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              )}
              {Object.entries(filters).map(([col, values]) => 
                values.map(val => (
                  <Badge key={`${col}-${val}`} variant="secondary" className="gap-1">
                    {getColumnLabel(col)}: {val}
                    <button 
                      onClick={() => setFilters(prev => ({
                        ...prev,
                        [col]: prev[col].filter(v => v !== val)
                      }))} 
                      className="ml-1 hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))
              )}
            </div>
          )}
        </div>

        {/* Results */}
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : searchResponse?.data && searchResponse.data.length > 0 ? (
          <DataTable
            columns={columns.filter(col => columnVisibility[(col as any).accessorKey] !== false)}
            data={searchResponse.data}
            manualPagination
            pageCount={searchResponse.pagination.totalPages}
            compact
            striped
            stickyHeader
            onSortingChange={(newSorting) => {
              setSorting(newSorting)
              setPage(1)
            }}
            initialSorting={sorting}
            emptyMessage="No transactions found matching your criteria"
            pagination={
              <DataTablePagination
                table={{
                  getState: () => ({ pagination: { pageIndex: page - 1, pageSize } }),
                  setPageSize: (size: number) => { setPageSize(size); setPage(1) },
                  getCanPreviousPage: () => searchResponse.pagination.hasPrevPage,
                  getCanNextPage: () => searchResponse.pagination.hasNextPage,
                  getPageCount: () => searchResponse.pagination.totalPages,
                  setPageIndex: () => {},
                  getFilteredRowModel: () => ({ rows: [] }),
                  getFilteredSelectedRowModel: () => ({ rows: [] }),
                } as any}
                totalCount={searchResponse.pagination.totalCount}
                currentPage={page}
                totalPages={searchResponse.pagination.totalPages}
                onPageChange={setPage}
                onPageSizeChange={(size) => { setPageSize(size); setPage(1) }}
                showRowCount
                showPageCount
              />
            }
          />
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="p-4 rounded-full bg-gray-100 mb-4">
              {hasActiveFilters ? (
                <FileSpreadsheet className="h-8 w-8 text-gray-400" />
              ) : (
                <Database className="h-8 w-8 text-gray-400" />
              )}
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-1">
              {hasActiveFilters ? 'No Results Found' : 'Transaction Search'}
            </h3>
            <p className="text-gray-500 max-w-md">
              {hasActiveFilters 
                ? 'Try adjusting your search terms or filters to find matching transactions'
                : `Browse ${tableConfig.label.toLowerCase()} transactions using the search and filters above`
              }
            </p>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" className="mt-4" onClick={clearAllFilters}>
                Clear all filters
              </Button>
            )}
          </div>
        )}
      </CardContent>

      {/* Feedback Link */}
      <div className="mt-6 pt-4 border-t border-gray-200">
        <Link 
          href="/feedback" 
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
        >
          <MessageSquare className="w-4 h-4" />
          Send Feedback
        </Link>
      </div>
    </Card>
  )
}
