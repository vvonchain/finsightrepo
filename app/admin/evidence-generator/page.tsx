'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, CheckCircle, Download, FileText, Play, X } from 'lucide-react'
import { INSIGHT_EVIDENCE_QUERIES } from '@/lib/evidence/sql-queries'

export const dynamic = 'force-dynamic'

interface GenerationResult {
  success: boolean
  insightId: number
  transactionCount: number
  baselineExpected: number
  baselineActual: number
  baselineMatch: boolean
  variance: number
  variancePercentage: number
  files: {
    transactions: string
    pivots: string[]
  }
  stagingPath?: string
  error?: string
}

export default function EvidenceGeneratorPage() {
  const [selectedInsights, setSelectedInsights] = useState<number[]>([])
  const [generating, setGenerating] = useState(false)
  const [results, setResults] = useState<GenerationResult[]>([])
  const [previewSQL, setPreviewSQL] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<number | null>(null)

  const allInsightIds = Object.keys(INSIGHT_EVIDENCE_QUERIES).map(Number).sort((a, b) => a - b)

  const handleSelectAll = () => {
    setSelectedInsights(allInsightIds)
  }

  const handleDeselectAll = () => {
    setSelectedInsights([])
  }

  const toggleInsight = (id: number) => {
    setSelectedInsights(prev =>
      prev.includes(id)
        ? prev.filter(x => x !== id)
        : [...prev, id]
    )
  }

  const handleGenerate = async (insightIds: number[]) => {
    setGenerating(true)
    setResults([])

    for (const id of insightIds) {
      try {
        const response = await fetch(`/api/insights/${id}/evidence/generate`, {
          method: 'POST'
        })

        const result = await response.json()
        setResults(prev => [...prev, result])
      } catch (error: any) {
        setResults(prev => [...prev, {
          success: false,
          insightId: id,
          transactionCount: 0,
          baselineExpected: 0,
          baselineActual: 0,
          baselineMatch: false,
          variance: 0,
          variancePercentage: 0,
          files: { transactions: '', pivots: [] },
          error: error.message
        }])
      }
    }

    setGenerating(false)
  }

  const showPreview = (id: number) => {
    const query = INSIGHT_EVIDENCE_QUERIES[id]
    setPreviewSQL(query.sqlQuery)
    setPreviewId(id)
  }

  const closePreview = () => {
    setPreviewSQL(null)
    setPreviewId(null)
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Evidence Generator</h1>
          <p className="text-gray-600 mt-2">
            Generate transaction evidence and strategic pivots for approved insights
          </p>
        </div>

        {/* Selection Card */}
        <Card>
          <CardHeader>
            <CardTitle>Select Insights</CardTitle>
            <CardDescription>
              Choose insights to generate evidence packages for
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button onClick={handleSelectAll} variant="outline" size="sm">
                Select All ({allInsightIds.length})
              </Button>
              <Button onClick={handleDeselectAll} variant="outline" size="sm">
                Deselect All
              </Button>
              <div className="flex-1" />
              <Button
                onClick={() => handleGenerate(selectedInsights)}
                disabled={selectedInsights.length === 0 || generating}
                className="gap-2"
              >
                <Play className="w-4 h-4" />
                Generate Selected ({selectedInsights.length})
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allInsightIds.map(id => {
                const query = INSIGHT_EVIDENCE_QUERIES[id]
                const isSelected = selectedInsights.includes(id)
                const result = results.find(r => r.insightId === id)

                return (
                  <div
                    key={id}
                    className={`border rounded-lg p-4 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                    onClick={() => !generating && toggleInsight(id)}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <Badge variant="secondary">#{id}</Badge>
                      {result && (
                        <div>
                          {result.success ? (
                            <CheckCircle className="w-5 h-5 text-green-600" />
                          ) : (
                            <AlertCircle className="w-5 h-5 text-red-600" />
                          )}
                        </div>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">
                      {query.title}
                    </h3>
                    <div className="text-xs text-gray-600 space-y-1">
                      <div>
                        <span className="font-medium">FY:</span> {query.filters.fiscal_years.join(', ')}
                      </div>
                      <div>
                        <span className="font-medium">Baseline:</span> {query.baselineMethod === '2-year-average' ? '2-Year Avg' : 'Single Year'}
                      </div>
                      <div>
                        <span className="font-medium">Pivots:</span> {query.strategicPivots.pivot1.type}{query.strategicPivots.pivot2 ? `, ${query.strategicPivots.pivot2.type}` : ''}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      onClick={(e) => {
                        e.stopPropagation()
                        showPreview(id)
                      }}
                    >
                      <FileText className="w-3 h-3 mr-1" />
                      View SQL
                    </Button>
                    
                    {result && result.success && (
                      <div className="mt-2 pt-2 border-t text-xs space-y-1">
                        <div className="font-medium text-green-700">
                          ✓ Generated {result.transactionCount.toLocaleString()} transactions
                        </div>
                        <div className={result.baselineMatch ? 'text-green-600' : 'text-yellow-600'}>
                          Baseline: {result.baselineMatch ? '✓ Match' : '⚠ ' + result.variancePercentage.toFixed(2) + '% variance'}
                        </div>
                      </div>
                    )}
                    
                    {result && !result.success && (
                      <div className="mt-2 pt-2 border-t text-xs text-red-600">
                        Error: {result.error}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Results Summary */}
        {results.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Generation Results</CardTitle>
              <CardDescription>
                {results.filter(r => r.success).length} of {results.length} insights generated successfully
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {results.map((result, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-lg border ${
                      result.success
                        ? 'border-green-200 bg-green-50'
                        : 'border-red-200 bg-red-50'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          {result.success ? (
                            <CheckCircle className="w-5 h-5 text-green-600" />
                          ) : (
                            <AlertCircle className="w-5 h-5 text-red-600" />
                          )}
                          <span className="font-semibold">Insight #{result.insightId}</span>
                        </div>
                        
                        {result.success ? (
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                              <span className="text-gray-600">Transactions:</span> {result.transactionCount.toLocaleString()}
                            </div>
                            <div>
                              <span className="text-gray-600">Baseline Expected:</span> ${result.baselineExpected.toLocaleString()}
                            </div>
                            <div>
                              <span className="text-gray-600">Baseline Actual:</span> ${result.baselineActual.toLocaleString()}
                            </div>
                            <div className={result.baselineMatch ? 'text-green-600 font-medium' : 'text-yellow-600 font-medium'}>
                              {result.baselineMatch ? '✓ Baseline Match' : `⚠ ${result.variancePercentage.toFixed(2)}% Variance`}
                            </div>
                            <div className="col-span-2 mt-2">
                              <span className="text-gray-600">Staging Location:</span>
                              <div className="ml-4 mt-1 text-xs font-mono text-blue-600">
                                {result.stagingPath}
                              </div>
                            </div>
                            <div className="col-span-2 mt-2">
                              <span className="text-gray-600">Files:</span>
                              <div className="ml-4 mt-1 text-xs">
                                <div>• {result.files.transactions}</div>
                                {result.files.pivots.map((pivot, i) => (
                                  <div key={i}>• {pivot}</div>
                                ))}
                                <div>• validation_report.json</div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="text-red-600 text-sm">
                            {result.error || 'Unknown error occurred'}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* SQL Preview Modal */}
        {previewSQL && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <Card className="max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>SQL Query - Insight #{previewId}</CardTitle>
                  <CardDescription>
                    {INSIGHT_EVIDENCE_QUERIES[previewId!].title}
                  </CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={closePreview}>
                  <X className="w-4 h-4" />
                </Button>
              </CardHeader>
              <CardContent className="flex-1 overflow-auto">
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold mb-2">Filters:</h3>
                    <div className="bg-gray-50 p-3 rounded text-sm space-y-1">
                      <div><span className="font-medium">Fiscal Years:</span> {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.fiscal_years.join(', ')}</div>
                      {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.commodities && (
                        <div><span className="font-medium">Commodities:</span> {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.commodities?.join(', ')}</div>
                      )}
                      {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.suppliers && (
                        <div><span className="font-medium">Suppliers:</span> {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.suppliers?.join(', ')}</div>
                      )}
                      {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.hfm_entities && (
                        <div><span className="font-medium">HFM Entities:</span> {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.hfm_entities?.join(', ')}</div>
                      )}
                      {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.hfm_cost_groups && (
                        <div><span className="font-medium">HFM Cost Groups:</span> {INSIGHT_EVIDENCE_QUERIES[previewId!].filters.hfm_cost_groups?.join(', ')}</div>
                      )}
                    </div>
                  </div>
                  
                  <div>
                    <h3 className="font-semibold mb-2">Strategic Pivots:</h3>
                    <div className="bg-gray-50 p-3 rounded text-sm space-y-2">
                      <div>
                        <div className="font-medium">Pivot 1: {INSIGHT_EVIDENCE_QUERIES[previewId!].strategicPivots.pivot1.type}</div>
                        <div className="text-gray-600 text-xs mt-1">{INSIGHT_EVIDENCE_QUERIES[previewId!].strategicPivots.pivot1.rationale}</div>
                      </div>
                      {INSIGHT_EVIDENCE_QUERIES[previewId!].strategicPivots.pivot2 && (
                        <div>
                          <div className="font-medium">Pivot 2: {INSIGHT_EVIDENCE_QUERIES[previewId!].strategicPivots.pivot2!.type}</div>
                          <div className="text-gray-600 text-xs mt-1">{INSIGHT_EVIDENCE_QUERIES[previewId!].strategicPivots.pivot2!.rationale}</div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div>
                    <h3 className="font-semibold mb-2">SQL Query:</h3>
                    <pre className="bg-gray-900 text-green-400 p-4 rounded text-xs overflow-x-auto">
                      {previewSQL}
                    </pre>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}
