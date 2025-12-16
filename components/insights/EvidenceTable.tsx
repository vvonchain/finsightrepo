'use client'

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Download, Database } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/number-format'
import { formatFiscalYear, isYearColumn } from '@/lib/utils/format'

interface EvidenceTableProps {
  data: any[]
  title?: string
  insightId: number
}

export function EvidenceTable({ data, title = 'Evidence Transactions', insightId }: EvidenceTableProps) {
  const [showAll, setShowAll] = useState(false)
  
  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500">No evidence transactions available</p>
        </CardContent>
      </Card>
    )
  }

  const displayData = showAll ? data : data.slice(0, 100)
  const headers = Object.keys(data[0])

  const handleDownload = () => {
    // Convert to CSV
    const csvHeaders = headers.join(',')
    const csvRows = data.map(row => 
      headers.map(header => {
        const value = row[header]
        if (value === null || value === undefined) return ''
        if (typeof value === 'string' && value.includes(',')) return `"${value}"`
        return value
      }).join(',')
    )
    const csv = [csvHeaders, ...csvRows].join('\n')
    
    // Download
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `insight_${insightId}_evidence_transactions.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5 text-blue-600" />
            {title}
            <span className="text-sm font-normal text-gray-500">
              ({data.length.toLocaleString()} transactions)
            </span>
          </CardTitle>
          <Button onClick={handleDownload} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Download CSV
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {/* Horizontal Scroll Container */}
        <div className="overflow-x-auto border rounded-lg">
          <table className="min-w-full divide-y divide-gray-200">
            {/* Sticky Header */}
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                {headers.map((header, idx) => (
                  <th
                    key={idx}
                    className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider whitespace-nowrap"
                  >
                    {header.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {displayData.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-gray-50">
                  {headers.map((header, colIdx) => {
                    const value = row[header]
                    const isAmount = header.includes('amount') || header.includes('spend') || header.includes('total')
                    const isYear = isYearColumn(header)
                    const isDate = header.includes('date')
                    
                    return (
                      <td
                        key={colIdx}
                        className={`px-4 py-3 text-sm whitespace-nowrap ${
                          isAmount ? 'text-right font-mono' : 'text-left'
                        }`}
                      >
                        {value === null || value === undefined ? (
                          <span className="text-gray-400">-</span>
                        ) : isYear ? (
                          formatFiscalYear(value)
                        ) : isAmount && typeof value === 'number' ? (
                          formatCurrency(value)
                        ) : (
                          value
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Show More/Less */}
        {data.length > 100 && (
          <div className="mt-4 text-center">
            <Button
              onClick={() => setShowAll(!showAll)}
              variant="outline"
              size="sm"
            >
              {showAll ? 'Show Less' : `Show All ${data.length.toLocaleString()} Transactions`}
            </Button>
          </div>
        )}

        {/* Info Footer */}
        <div className="mt-4 p-3 bg-blue-50 rounded-lg text-xs text-gray-600">
          <p>
            <strong>Note:</strong> This table shows all procurement transactions that match the insight filter criteria. 
            Scroll horizontally to view all columns. Total spend is calculated from the <code className="bg-blue-100 px-1 py-0.5 rounded">amount_yearly</code> column.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
