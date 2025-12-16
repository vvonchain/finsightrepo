'use client';

import React, { useState, useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ArrowUpDown, Download, Search, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatTableNumber, shouldIncludeColumn } from '@/lib/utils/format-numbers';
import { cn } from '@/lib/utils';

interface FilteredEvidenceTableProps {
  data: any[];
  title?: string;
  personaMode?: 'quick' | 'pro';
}

type SortDirection = 'asc' | 'desc' | null;

interface ColumnFilter {
  min: string;
  max: string;
}

export function FilteredEvidenceTable({ data, title, personaMode }: FilteredEvidenceTableProps) {
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [columnFilters, setColumnFilters] = useState<Record<string, ColumnFilter>>({});

  const filteredColumns = useMemo(() => {
    if (!data || data.length === 0) return [];
    
    const allColumns = Object.keys(data[0]);
    return allColumns.filter(shouldIncludeColumn);
  }, [data]);

  const isNumericColumn = (columnName: string, values: any[]): boolean => {
    const sample = values.find(v => v !== null && v !== undefined && v !== '');
    if (!sample) return false;
    
    const numValue = typeof sample === 'number' ? sample : parseFloat(sample);
    return !isNaN(numValue);
  };

  const numericColumns = useMemo(() => {
    if (!data || data.length === 0) return new Set<string>();
    
    const numeric = new Set<string>();
    filteredColumns.forEach(col => {
      const values = data.map(row => row[col]);
      if (isNumericColumn(col, values)) {
        numeric.add(col);
      }
    });
    return numeric;
  }, [data, filteredColumns]);

  const filteredAndSearchedData = useMemo(() => {
    let result = [...data];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(row =>
        filteredColumns.some(col => {
          const value = row[col];
          if (value === null || value === undefined) return false;
          return String(value).toLowerCase().includes(query);
        })
      );
    }

    Object.entries(columnFilters).forEach(([column, filter]) => {
      if (filter.min || filter.max) {
        result = result.filter(row => {
          const value = row[column];
          const numValue = typeof value === 'number' ? value : parseFloat(value);
          
          if (isNaN(numValue)) return true;
          
          if (filter.min && numValue < parseFloat(filter.min)) return false;
          if (filter.max && numValue > parseFloat(filter.max)) return false;
          
          return true;
        });
      }
    });

    return result;
  }, [data, searchQuery, columnFilters, filteredColumns]);

  const sortedData = useMemo(() => {
    if (!sortColumn || !sortDirection) return filteredAndSearchedData;

    return [...filteredAndSearchedData].sort((a, b) => {
      const aValue = a[sortColumn];
      const bValue = b[sortColumn];

      if (aValue === null || aValue === undefined) return 1;
      if (bValue === null || bValue === undefined) return -1;

      const aNum = typeof aValue === 'number' ? aValue : parseFloat(aValue);
      const bNum = typeof bValue === 'number' ? bValue : parseFloat(bValue);

      if (!isNaN(aNum) && !isNaN(bNum)) {
        return sortDirection === 'asc' ? aNum - bNum : bNum - aNum;
      }

      const aStr = String(aValue).toLowerCase();
      const bStr = String(bValue).toLowerCase();
      
      if (sortDirection === 'asc') {
        return aStr.localeCompare(bStr);
      } else {
        return bStr.localeCompare(aStr);
      }
    });
  }, [filteredAndSearchedData, sortColumn, sortDirection]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return sortedData.slice(startIndex, endIndex);
  }, [sortedData, currentPage, pageSize]);

  const totalPages = Math.ceil(sortedData.length / pageSize);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else if (sortDirection === 'desc') {
        setSortColumn(null);
        setSortDirection(null);
      }
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize: string) => {
    setPageSize(parseInt(newSize));
    setCurrentPage(1);
  };

  const handleFilterChange = (column: string, type: 'min' | 'max', value: string) => {
    setColumnFilters(prev => ({
      ...prev,
      [column]: {
        ...prev[column],
        [type]: value,
      },
    }));
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setColumnFilters({});
    setSearchQuery('');
    setCurrentPage(1);
  };

  const exportToCSV = () => {
    const headers = filteredColumns.join(',');
    const rows = sortedData.map(row =>
      filteredColumns.map(col => {
        const value = row[col];
        if (value === null || value === undefined) return '';
        
        const strValue = String(value);
        if (strValue.includes(',') || strValue.includes('"') || strValue.includes('\n')) {
          return `"${strValue.replace(/"/g, '""')}"`;
        }
        return strValue;
      }).join(',')
    );

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `${title || 'evidence-table'}-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatCellValue = (value: any, columnName: string): string => {
    if (numericColumns.has(columnName)) {
      return formatTableNumber(value, columnName, personaMode);
    }
    
    if (value === null || value === undefined || value === '') {
      return '-';
    }
    
    return String(value);
  };

  const formatColumnName = (name: string): string => {
    return name
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  if (!data || data.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center">
        <p className="text-muted-foreground">No data available</p>
      </div>
    );
  }

  const hasActiveFilters = searchQuery.trim() || Object.keys(columnFilters).length > 0;

  return (
    <div className="space-y-4">
      {title && (
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">{title}</h3>
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search across all columns..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="pl-9"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
            >
              <X className="size-4" />
              Clear Filters
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={exportToCSV}
          >
            <Download className="size-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-muted/50 z-10">
              <TableRow>
                {filteredColumns.map((column) => (
                  <TableHead key={column} className="whitespace-nowrap">
                    <div className="space-y-2">
                      <button
                        onClick={() => handleSort(column)}
                        className="flex items-center gap-1 font-medium hover:text-foreground transition-colors"
                      >
                        {formatColumnName(column)}
                        <ArrowUpDown 
                          className={cn(
                            "size-4 transition-all",
                            sortColumn === column 
                              ? "text-foreground opacity-100" 
                              : "text-muted-foreground opacity-50"
                          )}
                        />
                      </button>
                      
                      {numericColumns.has(column) && (
                        <div className="flex gap-1">
                          <Input
                            type="number"
                            placeholder="Min"
                            value={columnFilters[column]?.min || ''}
                            onChange={(e) => handleFilterChange(column, 'min', e.target.value)}
                            className="h-7 text-xs w-20"
                            onClick={(e) => e.stopPropagation()}
                          />
                          <Input
                            type="number"
                            placeholder="Max"
                            value={columnFilters[column]?.max || ''}
                            onChange={(e) => handleFilterChange(column, 'max', e.target.value)}
                            className="h-7 text-xs w-20"
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      )}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((row, rowIndex) => (
                <TableRow 
                  key={rowIndex}
                  className={cn(
                    "transition-colors",
                    rowIndex % 2 === 0 ? "bg-background" : "bg-muted/20"
                  )}
                >
                  {filteredColumns.map((column) => (
                    <TableCell key={column} className="whitespace-nowrap">
                      {formatCellValue(row[column], column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Rows per page:</span>
          <Select value={String(pageSize)} onValueChange={handlePageSizeChange}>
            <SelectTrigger className="w-20">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
              <SelectItem value="100">100</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">
            Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, sortedData.length)} of {sortedData.length} rows
            {sortedData.length !== data.length && ` (filtered from ${data.length})`}
          </span>
          
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="size-4" />
              Previous
            </Button>
            
            <span className="text-sm font-medium">
              Page {currentPage} of {totalPages || 1}
            </span>
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || totalPages === 0}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
