'use client'

import { useState } from 'react'
import { Sidebar } from '@/components/ui/sidebar'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CategoryBadge } from '@/components/insights/CategoryBadge'
import { AlertCircle, XCircle } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'

interface RejectedInsight {
  id: string
  title: string
  category: string
  rejection_reason?: string
  rejected_at?: string
  review_status?: string
  governance_status?: string
  updated_at?: string
}

interface RejectedInsightsClientProps {
  initialInsights: any[]
}

export function RejectedInsightsClient({ initialInsights }: RejectedInsightsClientProps) {
  const [insights, setInsights] = useState<RejectedInsight[]>(initialInsights)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-'
    try {
      return format(new Date(dateString), 'MMM dd, yyyy')
    } catch {
      return '-'
    }
  }

  return (
    <Sidebar>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-[1800px] mx-auto px-6 py-8">
          <div className="mb-6">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-gray-900">Rejected Insights</h1>
              <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 px-3 py-1">
                {insights.length} {insights.length === 1 ? 'Insight' : 'Insights'}
              </Badge>
            </div>
            <p className="text-sm text-gray-600 mt-1">
              View insights that have been rejected during the review process
            </p>
          </div>

          <Card className="shadow-sm">
            <CardContent className="p-0">
              {loading ? (
                <div className="p-12 text-center">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-600 border-r-transparent"></div>
                  <p className="mt-4 text-sm text-gray-600">Loading rejected insights...</p>
                </div>
              ) : error ? (
                <div className="p-12 text-center">
                  <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Error Loading Insights</h3>
                  <p className="text-sm text-gray-600">{error}</p>
                </div>
              ) : insights.length === 0 ? (
                <div className="p-12 text-center">
                  <XCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Rejected Insights</h3>
                  <p className="text-sm text-gray-600">
                    There are currently no rejected insights to display.
                  </p>
                </div>
              ) : (
                <div className="overflow-auto max-h-[800px]">
                  <Table>
                    <TableHeader className="bg-gray-50 sticky top-0 z-10">
                      <TableRow className="border-b">
                        <TableHead className="h-12 px-4 text-left font-semibold text-gray-700 w-[50px]">
                          ID
                        </TableHead>
                        <TableHead className="h-12 px-4 text-left font-semibold text-gray-700">
                          Title
                        </TableHead>
                        <TableHead className="h-12 px-4 text-left font-semibold text-gray-700 w-[140px]">
                          Category
                        </TableHead>
                        <TableHead className="h-12 px-4 text-left font-semibold text-gray-700">
                          Rejection Reason
                        </TableHead>
                        <TableHead className="h-12 px-4 text-left font-semibold text-gray-700 w-[140px]">
                          Rejected At
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {insights.map((insight, index) => (
                        <TableRow
                          key={insight.id}
                          className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'}
                        >
                          <TableCell className="px-4 py-3">
                            <span className="font-mono text-xs text-gray-600">{insight.id}</span>
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <p className="font-medium text-sm text-gray-900 max-w-md">
                              {insight.title}
                            </p>
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <CategoryBadge category={insight.category} />
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <p className="text-sm text-gray-700 max-w-md">
                              {insight.rejection_reason || '-'}
                            </p>
                          </TableCell>
                          <TableCell className="px-4 py-3">
                            <span className="text-sm text-gray-600">
                              {formatDate(insight.rejected_at || insight.updated_at)}
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Sidebar>
  )
}
