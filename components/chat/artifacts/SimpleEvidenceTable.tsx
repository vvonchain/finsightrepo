'use client';

import React, { useMemo } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Download, BarChart3 } from 'lucide-react';
import { formatTableNumber, shouldIncludeColumn } from '@/lib/utils/format-numbers';
import { downloadCSV } from '@/lib/services/csv-export-service';
import { QuickChartVisualization } from '@/components/ui/quick-chart-visualization';

interface SimpleEvidenceTableProps {
  data: any[];
  title?: string;
  showRecommendedQueries?: boolean;
  personaMode?: 'quick' | 'pro';
  rawTransactions?: any[];
  rawTransactionsSql?: string;
}

/**
 * Simple table display for LiveAgent chat responses
 * - No sorting controls
 * - No min/max stats
 * - Clean, formatted numbers
 * - Optional recommended queries (Pro mode only)
 */
export function SimpleEvidenceTable({ 
  data, 
  title,
  showRecommendedQueries = false,
  personaMode,
  rawTransactions,
  rawTransactionsSql 
}: SimpleEvidenceTableProps) {
  const [showChart, setShowChart] = React.useState(false)
  const [showRawTransactions, setShowRawTransactions] = React.useState(false)
  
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

  // Generate recommended queries based on the data
  const recommendedQueries = useMemo(() => {
    if (!showRecommendedQueries || personaMode !== 'pro' || !data || data.length === 0) {
      return [];
    }

    const queries: string[] = [];
    
    // Add queries based on columns present
    if (filteredColumns.includes('supplier') || filteredColumns.includes('supplier_name')) {
      queries.push('Which suppliers have the highest spend?');
      queries.push('Show me year-over-year trends by supplier');
    }
    
    if (filteredColumns.includes('commodity') || filteredColumns.includes('category')) {
      queries.push('Break down spending by commodity category');
      queries.push('What are the top 5 commodities by volume?');
    }
    
    if (filteredColumns.includes('year') || filteredColumns.includes('fiscal_year')) {
      queries.push('Compare this year vs last year');
      queries.push('Show monthly trends for this data');
    }
    
    if (numericColumns.size > 0) {
      const firstNumCol = Array.from(numericColumns)[0];
      queries.push(`What's driving the ${formatColumnName(firstNumCol).toLowerCase()} values?`);
    }
    
    // Always add generic insight query
    queries.push('What cost savings opportunities do you see in this data?');
    
    // Return max 4 queries
    return queries.slice(0, 4);
  }, [data, filteredColumns, numericColumns, showRecommendedQueries, personaMode]);

  const handleDownloadCSV = () => {
    if (!data || data.length === 0) return;

    const filename = `evidence-data-${new Date().toISOString().split('T')[0]}.csv`;
    
    downloadCSV(data, {
      filename,
      includeMetadata: true,
      metadata: {
        query: title || 'Evidence Data',
        timestamp: new Date().toISOString(),
        rowCount: data.length,
        personaMode: personaMode || 'quick'
      }
    });
  };

  if (!data || data.length === 0) {
    return (
      <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
        <p className="text-sm text-gray-600">No data available</p>
      </div>
    );
  }

  // Determine data type for explanation
  const hasAggregatedSpend = numericColumns.has('total_spend') || numericColumns.has('spend_amount')
  const hasRawInvoiceData = filteredColumns.some(col => col.toLowerCase().includes('invoice'))
  const dataExplanation = hasRawInvoiceData 
    ? 'Raw transaction-level data showing individual invoices and purchase orders.'
    : hasAggregatedSpend
    ? 'Aggregated spend data summarized by dimension (entity, commodity, supplier, etc.).'
    : 'Query results showing the requested data dimensions.'

  return (
    <div className="space-y-4">
      {/* Data Explanation */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
        <p className="text-sm text-blue-900">
          <span className="font-semibold">About this data:</span> {dataExplanation}
        </p>
      </div>

      {/* Simple Table */}
      <div className="rounded-lg border border-gray-200 overflow-hidden">
        {/* Action buttons for Pro mode */}
        {personaMode === 'pro' && (
          <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex justify-between items-center">
            <p className="text-sm font-medium text-gray-700">Evidence Data</p>
            <div className="flex gap-2">
              <Button
                onClick={() => setShowChart(!showChart)}
                size="sm"
                variant={showChart ? 'default' : 'outline'}
                className="gap-2"
              >
                <BarChart3 className="h-4 w-4" />
                {showChart ? 'Hide Chart' : 'Visualize'}
              </Button>
              <Button
                onClick={handleDownloadCSV}
                size="sm"
                variant="outline"
                className="gap-2"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </Button>
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50">
                {filteredColumns.map((column) => (
                  <TableHead 
                    key={column}
                    className="font-semibold text-gray-700 whitespace-nowrap"
                  >
                    {formatColumnName(column)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((row, rowIndex) => (
                <TableRow key={rowIndex} className="hover:bg-gray-50">
                  {filteredColumns.map((column) => (
                    <TableCell 
                      key={column}
                      className={numericColumns.has(column) ? 'text-right font-mono text-sm' : 'text-left'}
                    >
                      {formatCellValue(row[column], column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        
        {/* Row count footer with comprehensive context */}
        <div className="bg-gray-50 border-t border-gray-200 px-4 py-2">
          <p className="text-xs text-gray-600">
            Showing {data.length.toLocaleString()} {data.length === 1 ? 'row' : 'rows'}
            {data.length > 10 && ' of comprehensive results'}
            {data.length <= 3 && data.length > 0 && ' - limited dataset for this query'}
          </p>
        </div>
      </div>

      {/* Raw Transactions Section (supplier/commodity queries only) */}
      {rawTransactions && rawTransactions.length > 0 && (
        <div className="rounded-lg border border-amber-200 overflow-hidden bg-amber-50">
          <button
            onClick={() => setShowRawTransactions(!showRawTransactions)}
            className="w-full bg-amber-100 border-b border-amber-200 px-4 py-3 flex justify-between items-center hover:bg-amber-200 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="text-amber-800 font-semibold text-sm">
                📋 Individual Transaction Records
              </span>
              <span className="text-amber-600 text-xs">
                ({rawTransactions.length} records)
              </span>
            </div>
            <span className="text-amber-700 text-sm">
              {showRawTransactions ? '▼ Collapse' : '▶ Expand'}
            </span>
          </button>
          
          {showRawTransactions && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-amber-100/50">
                    {Object.keys(rawTransactions[0]).filter(shouldIncludeColumn).map((col) => (
                      <TableHead 
                        key={col}
                        className="font-semibold text-amber-900 whitespace-nowrap text-sm"
                      >
                        {col.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rawTransactions.map((row, rowIndex) => (
                    <TableRow key={rowIndex} className="hover:bg-amber-100/30 text-sm">
                      {Object.keys(rawTransactions[0]).filter(shouldIncludeColumn).map((col) => (
                        <TableCell 
                          key={col}
                          className={typeof row[col] === 'number' ? 'text-right font-mono' : 'text-left'}
                        >
                          {formatTableNumber(row[col], col, personaMode)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="bg-amber-100/50 border-t border-amber-200 px-4 py-2">
                <p className="text-xs text-amber-800">
                  Showing {rawTransactions.length} individual transaction records as evidence
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Chart Visualization */}
      {showChart && data.length > 0 && (
        <QuickChartVisualization 
          data={data} 
          onClose={() => setShowChart(false)}
        />
      )}

      {/* Recommended Queries (Pro mode only) */}
      {recommendedQueries.length > 0 && (
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-4">
          <h4 className="text-sm font-semibold text-blue-900 mb-3">
            💡 Recommended Follow-up Questions
          </h4>
          <div className="space-y-2">
            {recommendedQueries.map((query, idx) => (
              <button
                key={idx}
                className="w-full text-left px-3 py-2 text-sm text-blue-700 bg-white hover:bg-blue-100 rounded-md border border-blue-200 transition-colors"
                onClick={() => {
                  // This will be handled by parent component to insert query into chat
                  const event = new CustomEvent('insertChatQuery', { detail: { query } });
                  window.dispatchEvent(event);
                }}
              >
                {query}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
