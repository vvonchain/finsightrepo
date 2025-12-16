'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Download, BarChart3 } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/number-format'

interface StrategicPivotTableProps {
  headers: string[]
  rows: any[]
  totalRow: any
  totalLabel?: string
  title: string
  rationale?: string
  insightId: number
  pivotType: string
}

export function StrategicPivotTable({
  headers,
  rows,
  totalRow,
  totalLabel = 'Total',
  title,
  rationale,
  insightId,
  pivotType
}: StrategicPivotTableProps) {
  const handleDownload = () => {
    // Convert to CSV
    const csvHeaders = headers.join(',')
    const csvRows = rows.map(row => 
      Object.values(row).map(value => {
        if (value === null || value === undefined) return ''
        if (typeof value === 'string' && value.includes(',')) return `"${value}"`
        return value
      }).join(',')
    )
    const csvTotal = Object.values(totalRow).map(value => {
      if (value === null || value === undefined) return ''
      if (typeof value === 'string' && value.includes(',')) return `"${value}"`
      return value
    }).join(',')
    
    const csv = [csvHeaders, ...csvRows, csvTotal].join('\n')
    
    // Download
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `insight_${insightId}_pivot_${pivotType}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const formatValue = (value: any, header: string) => {
    if (value === null || value === undefined) return '-'
    
    // Format based on column type
    if (typeof value === 'number') {
      if (header.toLowerCase().includes('spend') || header.toLowerCase().includes('discount') || header.toLowerCase().includes('amount')) {
        return formatCurrency(value)
      }
      if (header.toLowerCase().includes('pct') || header.toLowerCase().includes('%') || header.toLowerCase().includes('percent')) {
        return `${value.toFixed(1)}%`
      }
      if (header.toLowerCase().includes('count')) {
        return value.toLocaleString()
      }
      return value.toFixed(2)
    }
    
    return value
  }

  return (
    <Card className="border-purple-200">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-purple-600" />
              {title}
            </CardTitle>
            {rationale && (
              <p className="text-xs text-gray-600 mt-1 italic">{rationale}</p>
            )}
          </div>
          <Button onClick={handleDownload} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Download CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto border rounded-lg">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-purple-50">
              <tr>
                {headers.map((header, idx) => (
                  <th
                    key={idx}
                    className="px-4 py-3 text-left text-xs font-semibold text-purple-900 uppercase tracking-wider"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-gray-50">
                  {Object.keys(row).map((key, colIdx) => {
                    const value = row[key]
                    const isNumeric = typeof value === 'number'
                    
                    return (
                      <td
                        key={colIdx}
                        className={`px-4 py-3 text-sm ${
                          isNumeric ? 'text-right font-mono' : 'text-left'
                        }`}
                      >
                        {formatValue(value, headers[colIdx])}
                      </td>
                    )
                  })}
                </tr>
              ))}
              
              {/* Total Row (Bold) */}
              <tr className="bg-purple-100 font-bold border-t-2 border-purple-300">
                {Object.keys(totalRow).map((key, colIdx) => {
                  const value = totalRow[key]
                  const isNumeric = typeof value === 'number'
                  
                  return (
                    <td
                      key={colIdx}
                      className={`px-4 py-3 text-sm font-bold ${
                        isNumeric ? 'text-right font-mono' : 'text-left'
                      }`}
                    >
                      {formatValue(value, headers[colIdx])}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Info Footer */}
        <div className="mt-3 text-xs text-gray-600">
          <p>
            <strong>Strategic Purpose:</strong> {rationale || 'Aggregated view of evidence transactions for analysis'}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
