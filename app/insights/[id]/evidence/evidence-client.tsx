'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { DataTable } from '@/components/ui/data-table'
import { 
  ArrowLeft, 
  Database,
  Share2,
  BarChart3,
  Code,
  Loader2,
  Copy,
  Check
} from 'lucide-react'
import Link from 'next/link'
import { Insight } from '@/lib/types/insights'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

interface EvidenceClientProps {
  insight: Insight
  initialData: any[]
  initialPagination: {
    currentPage: number
    totalPages: number
    totalRecords: number
  }
}

export default function EvidenceClient({ insight, initialData, initialPagination }: EvidenceClientProps) {
  const params = useParams()
  const router = useRouter()
  const [showChart, setShowChart] = useState(false)
  const [showSQL, setShowSQL] = useState(false)
  const [copied, setCopied] = useState(false)
  const [generatingChart, setGeneratingChart] = useState(false)
  const [rawData, setRawData] = useState<any[]>(initialData)
  const [rawDataLoading, setRawDataLoading] = useState(false)
  const [pagination, setPagination] = useState(initialPagination)

  // Fetch raw transaction records for pagination (server-side data fetching)
  const fetchRawData = async (page: number = 1) => {
    if (!insight?.evidence_sql) return
    
    setRawDataLoading(true)
    try {
      const offset = (page - 1) * 100
      const response = await fetch(`/api/insights/${params.id}/raw-data?limit=100&offset=${offset}`)
      if (response.ok) {
        const result = await response.json()
        setRawData(result.data)
        setPagination({
          currentPage: result.pagination.currentPage,
          totalPages: result.pagination.totalPages,
          totalRecords: result.pagination.totalRecords
        })
      }
    } catch (error) {
      console.error('Failed to fetch raw data:', error)
      toast.error('Failed to load page data')
    } finally {
      setRawDataLoading(false)
    }
  }

  // Generate dynamic columns from raw data (actual baanspending records)
  const dataColumns: ColumnDef<any>[] = rawData.length > 0
    ? Object.keys(rawData[0]).map(key => ({
        accessorKey: key,
        header: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        cell: ({ row }: any) => {
          const value = row.getValue(key)
          // Format dollar amounts (NO decimals)
          if (typeof value === 'number' && (key.toLowerCase().includes('amount') || key.toLowerCase().includes('total') || key.toLowerCase().includes('spend'))) {
            return `$${Math.round(value).toLocaleString()}`
          }
          // Format dates
          if (key.toLowerCase().includes('date') && value) {
            return new Date(value).toLocaleDateString()
          }
          return value?.toString() || '-'
        }
      }))
    : []

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Link copied to clipboard!')
    } catch (error) {
      toast.error('Failed to copy link')
    }
  }

  const handleCopySQL = async () => {
    const sql = insight.evidence?.sql || insight.evidence_sql
    if (!sql) {
      toast.error('No SQL query available for this insight')
      return
    }
    try {
      await navigator.clipboard.writeText(sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      toast.success('SQL copied to clipboard!')
    } catch (error) {
      toast.error('Failed to copy SQL')
    }
  }

  const generateChart = () => {
    setGeneratingChart(true)
    setTimeout(() => {
      setShowChart(true)
      setGeneratingChart(false)
      toast.success('Chart generated!')
    }, 500)
  }

  // Prepare chart data from raw data
  const chartData = rawData.slice(0, 10).map((point, idx) => {
    const keys = Object.keys(point)
    const numericKey = keys.find(k => typeof point[k] === 'number' && (k.toLowerCase().includes('amount') || k.toLowerCase().includes('total')))
    const labelKey = keys.find(k => typeof point[k] === 'string' && k !== 'id')
    
    return {
      name: point[labelKey || 'label'] || `Record ${idx + 1}`,
      value: point[numericKey || 'value'] || 0
    }
  })

  const sql = insight.evidence?.sql || insight.evidence_sql

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.back()}
                className="text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Insight
              </Button>
              <div className="h-6 w-px bg-slate-300" />
              <h1 className="text-xl font-bold text-slate-900">
                Evidence Data - Insight #{insight.id}
              </h1>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleShare}
              className="gap-2"
            >
              <Share2 className="w-4 h-4" />
              Share
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="space-y-6">
          {/* Insight Title */}
          <Card>
            <CardHeader>
              <CardTitle>{insight.title}</CardTitle>
              <CardDescription>{insight.summary}</CardDescription>
            </CardHeader>
          </Card>

          {/* Evidence Data - Actual Transaction Records */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="w-5 h-5" />
                Evidence Data
              </CardTitle>
              <CardDescription>
                {rawDataLoading ? 'Loading transaction data...' : (
                  rawData.length > 0 
                    ? `Page ${pagination.currentPage} of ${pagination.totalPages}`
                    : 'No SQL query available to fetch raw data'
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {rawDataLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                </div>
              ) : rawData.length > 0 ? (
                <div className="space-y-4">
                  {/* Baseline Linkage Card */}
                  <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-lg p-4">
                    <h4 className="text-sm font-semibold text-emerald-900 mb-2">📊 Baseline Connection</h4>
                    <p className="text-sm text-emerald-800">
                      These <span className="font-bold">{pagination.totalRecords.toLocaleString()}</span> transactions represent the evidence supporting this insight's baseline of{' '}
                      <span className="font-bold">${Math.round(insight.annualized_baseline).toLocaleString()}</span>. 
                      The transactions shown below are filtered by the insight criteria and aggregated to calculate savings of{' '}
                      <span className="font-bold text-green-700">${Math.round(insight.savings_amount).toLocaleString()}</span>.
                    </p>
                  </div>

                  {/* Executive Summary Context */}
                  {insight.evidence_summary && (
                    <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                      <h4 className="text-sm font-semibold text-blue-900 mb-2">Executive Summary</h4>
                      <p className="text-sm text-blue-800">{insight.evidence_summary}</p>
                    </div>
                  )}

                  {/* Transaction Summary Stats */}
                  {(() => {
                    const spendKey = Object.keys(rawData[0] || {}).find(k => 
                      k.toLowerCase().includes('spend') || 
                      k.toLowerCase().includes('amount') || 
                      k.toLowerCase().includes('total')
                    );
                    const totalSpend = spendKey ? rawData.reduce((sum, row) => {
                      const value = typeof row[spendKey] === 'number' ? row[spendKey] : parseFloat(String(row[spendKey]).replace(/[^0-9.-]/g, '')) || 0;
                      return sum + value;
                    }, 0) : 0;
                    
                    if (totalSpend > 0) {
                      return (
                        <div className="bg-blue-600 text-white rounded-lg p-4">
                          <div className="grid grid-cols-3 gap-4">
                            <div>
                              <div className="text-sm opacity-90">Transactions Shown</div>
                              <div className="text-2xl font-bold">{rawData.length}</div>
                            </div>
                            <div>
                              <div className="text-sm opacity-90">Total on This Page</div>
                              <div className="text-2xl font-bold">${Math.round(totalSpend).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-sm opacity-90">Full Dataset</div>
                              <div className="text-2xl font-bold">{pagination.totalRecords.toLocaleString()} txns</div>
                            </div>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Raw Data Table */}
                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
                    <DataTable columns={dataColumns} data={rawData} />
                  </div>

                  {/* Pagination Controls */}
                  {pagination.totalPages > 1 && (
                    <div className="flex items-center justify-center border-t border-slate-200 pt-4">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => fetchRawData(pagination.currentPage - 1)}
                          disabled={pagination.currentPage === 1}
                        >
                          Previous
                        </Button>
                        <span className="text-sm text-slate-600">
                          Page {pagination.currentPage} of {pagination.totalPages}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => fetchRawData(pagination.currentPage + 1)}
                          disabled={pagination.currentPage === pagination.totalPages}
                        >
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-6">
                  <div className="flex items-start gap-3">
                    <Database className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-semibold text-amber-900 mb-1">
                        No SQL Query Available
                      </h4>
                      <p className="text-sm text-amber-800">
                        This insight doesn't have an SQL query to fetch raw transaction records. 
                        Run a fresh batch analysis or use the AI chat to generate insights with full data support.
                      </p>
                      <Link 
                        href="/chat"
                        className="inline-flex items-center gap-1 mt-3 text-sm font-medium text-amber-900 hover:text-amber-950 underline"
                      >
                        Run Fresh Analysis →
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* On-Demand Artifacts */}
          {rawData.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Generate Artifacts</CardTitle>
                <CardDescription>Create charts and view SQL queries on-demand</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Generate Chart Button */}
                {!showChart ? (
                  <Button
                    onClick={generateChart}
                    disabled={generatingChart}
                    className="gap-2"
                  >
                    {generatingChart ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <BarChart3 className="w-4 h-4" />
                    )}
                    Generate Chart
                  </Button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-slate-900">Generated Chart</h4>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowChart(false)}
                      >
                        Hide
                      </Button>
                    </div>
                    <div className="bg-white rounded-lg border border-slate-200 p-6">
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" />
                          <YAxis />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="value" fill="#3b82f6" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Generate SQL Button */}
                {sql && (
                  !showSQL ? (
                    <Button
                      onClick={() => setShowSQL(true)}
                      variant="outline"
                      className="gap-2"
                    >
                      <Code className="w-4 h-4" />
                      Show SQL Query
                    </Button>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-slate-900">SQL Query</h4>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleCopySQL}
                            className="gap-2"
                          >
                            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            {copied ? 'Copied!' : 'Copy'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowSQL(false)}
                          >
                            Hide
                          </Button>
                        </div>
                      </div>
                      <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
                        <pre className="text-sm text-slate-100">
                          <code>{sql}</code>
                        </pre>
                      </div>
                    </div>
                  )
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
