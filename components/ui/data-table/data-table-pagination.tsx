"use client"

import * as React from "react"
import { Table } from "@tanstack/react-table"
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

interface DataTablePaginationProps<TData> {
  table: Table<TData>
  pageSizeOptions?: number[]
  showRowCount?: boolean
  showPageCount?: boolean
  showSelectedCount?: boolean
  className?: string
  totalCount?: number
  currentPage?: number
  totalPages?: number
  onPageChange?: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
}

export function DataTablePagination<TData>({
  table,
  pageSizeOptions = [10, 25, 50, 100],
  showRowCount = true,
  showPageCount = true,
  showSelectedCount = false,
  className,
  totalCount,
  currentPage,
  totalPages,
  onPageChange,
  onPageSizeChange,
}: DataTablePaginationProps<TData>) {
  const isServerSide = totalCount !== undefined && currentPage !== undefined && totalPages !== undefined
  
  const pageIndex = isServerSide ? currentPage - 1 : table.getState().pagination.pageIndex
  const pageSize = table.getState().pagination.pageSize
  const pageCount = isServerSide ? totalPages : table.getPageCount()
  const rowCount = isServerSide ? totalCount : table.getFilteredRowModel().rows.length
  const selectedCount = table.getFilteredSelectedRowModel().rows.length

  const handlePageChange = (newPage: number) => {
    if (isServerSide && onPageChange) {
      onPageChange(newPage + 1)
    } else {
      table.setPageIndex(newPage)
    }
  }

  const handlePageSizeChange = (newSize: number) => {
    if (onPageSizeChange) {
      onPageSizeChange(newSize)
    }
    table.setPageSize(newSize)
  }

  const canGoPrevious = isServerSide ? currentPage > 1 : table.getCanPreviousPage()
  const canGoNext = isServerSide ? currentPage < totalPages : table.getCanNextPage()

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-4 px-2", className)}>
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        {showSelectedCount && selectedCount > 0 && (
          <span>
            {selectedCount} of {rowCount} row(s) selected
          </span>
        )}
        {showRowCount && (
          <span>
            {rowCount.toLocaleString()} total rows
          </span>
        )}
      </div>
      
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Rows per page</span>
          <Select
            value={`${pageSize}`}
            onValueChange={(value) => handlePageSizeChange(Number(value))}
          >
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue placeholder={pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        {showPageCount && (
          <span className="text-sm text-muted-foreground">
            Page {pageIndex + 1} of {pageCount.toLocaleString()}
          </span>
        )}
        
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => handlePageChange(0)}
            disabled={!canGoPrevious}
          >
            <span className="sr-only">Go to first page</span>
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => handlePageChange(pageIndex - 1)}
            disabled={!canGoPrevious}
          >
            <span className="sr-only">Go to previous page</span>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => handlePageChange(pageIndex + 1)}
            disabled={!canGoNext}
          >
            <span className="sr-only">Go to next page</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => handlePageChange(pageCount - 1)}
            disabled={!canGoNext}
          >
            <span className="sr-only">Go to last page</span>
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
