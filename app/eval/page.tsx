'use client'

import { useState, useEffect, Fragment } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Loader2, Play, RefreshCw, ChevronDown, ChevronRight } from 'lucide-react'
import { Progress } from '@/components/ui/progress'

interface EvalResult {
  id: number
  batch_id: string
  query_id: number
  query: string
  category: string
  mode: string
  response: string
  response_time_ms: number
  sql_query: string
  sql_table: string
  gemini_score: number
  gemini_analysis: {
    accuracy: number
    dataCompleteness: number
    sqlCorrectness: number
    responseQuality: number
    criticalIssues: string[]
    recommendations: string[]
    overallVerdict: string
  }
  executed_at: string
}

interface BatchInfo {
  availableQueries: number
  categories: string[]
}

export default function EvalDashboard() {
  const [batchInfo, setBatchInfo] = useState<BatchInfo | null>(null)
  const [results, setResults] = useState<EvalResult[]>([])
  const [isRunning, setIsRunning] = useState(false)
  const [progress, setProgress] = useState({ completed: 0, total: 0 })
  const [expandedRow, setExpandedRow] = useState<number | null>(null)
  const [filterCategory, setFilterCategory] = useState<string>('all')
  const [filterVerdict, setFilterVerdict] = useState<string>('all')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function loadData() {
      setIsLoading(true)
      await Promise.all([fetchBatchInfo(), fetchResults()])
      setIsLoading(false)
    }
    loadData()
  }, [])

  async function fetchBatchInfo() {
    try {
      const res = await fetch('/api/eval/batch', { cache: 'no-store' })
      const data = await res.json()
      setBatchInfo(data)
    } catch (e) {
      console.error('Failed to fetch batch info:', e)
    }
  }

  async function fetchResults() {
    try {
      const res = await fetch('/api/eval/results', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setResults(data.results || [])
      }
    } catch (e) {
      console.error('Failed to fetch results:', e)
    }
  }

  async function runBatchEval(queryIds?: number[]) {
    setIsRunning(true)
    setProgress({ completed: 0, total: queryIds?.length || batchInfo?.availableQueries || 96 })
    
    try {
      const res = await fetch('/api/eval/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          queryIds,
          includeGeminiScoring: true 
        })
      })
      
      if (res.ok) {
        const data = await res.json()
        setProgress({ completed: data.batchRun?.results?.length || 0, total: data.summary?.totalQueries || 0 })
        await fetchResults()
      }
    } catch (e) {
      console.error('Batch eval failed:', e)
    } finally {
      setIsRunning(false)
    }
  }

  const filteredResults = results.filter(r => {
    if (filterCategory !== 'all' && r.category !== filterCategory) return false
    if (filterVerdict !== 'all' && r.gemini_analysis?.overallVerdict !== filterVerdict) return false
    return true
  })

  const stats = {
    total: results.length,
    passed: results.filter(r => r.gemini_analysis?.overallVerdict === 'PASS').length,
    failed: results.filter(r => r.gemini_analysis?.overallVerdict === 'FAIL').length,
    review: results.filter(r => r.gemini_analysis?.overallVerdict === 'NEEDS_REVIEW').length,
    avgScore: results.length > 0 ? (results.reduce((sum, r) => sum + (r.gemini_score || 0), 0) / results.length).toFixed(1) : '0'
  }

  function getVerdictBadge(verdict: string) {
    switch (verdict) {
      case 'PASS': return <Badge className="bg-green-600">PASS</Badge>
      case 'FAIL': return <Badge className="bg-red-600">FAIL</Badge>
      case 'NEEDS_REVIEW': return <Badge className="bg-yellow-600">REVIEW</Badge>
      default: return <Badge>{verdict}</Badge>
    }
  }

  function getScoreColor(score: number | string | null) {
    const numScore = Number(score) || 0
    if (numScore >= 8) return 'text-green-600'
    if (numScore >= 6) return 'text-yellow-600'
    return 'text-red-600'
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Evaluation Dashboard</h1>
            <p className="text-gray-500 mt-1">
              {batchInfo?.availableQueries || 0} queries available across {batchInfo?.categories?.length || 0} categories
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={fetchResults} disabled={isRunning}>
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Button onClick={() => runBatchEval()} disabled={isRunning}>
              {isRunning ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Running {progress.completed}/{progress.total}
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 mr-2" />
                  Run All Queries
                </>
              )}
            </Button>
          </div>
        </div>

        {isLoading && (
          <Card>
            <CardContent className="pt-6 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              <span>Loading evaluation results...</span>
            </CardContent>
          </Card>
        )}

        {isRunning && (
          <Card>
            <CardContent className="pt-6">
              <Progress value={(progress.completed / progress.total) * 100} className="h-2" />
              <p className="text-center text-sm text-gray-500 mt-2">
                Evaluating query {progress.completed} of {progress.total}
              </p>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Total</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.total}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Passed</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-green-600">{stats.passed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Failed</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-red-600">{stats.failed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Needs Review</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-yellow-600">{stats.review}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-gray-500">Avg Score</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{stats.avgScore}/10</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Evaluation Results</CardTitle>
            <CardDescription>
              <div className="flex gap-4 mt-2">
                <select 
                  className="border rounded px-2 py-1 text-sm"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                >
                  <option value="all">All Categories</option>
                  {batchInfo?.categories?.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <select 
                  className="border rounded px-2 py-1 text-sm"
                  value={filterVerdict}
                  onChange={(e) => setFilterVerdict(e.target.value)}
                >
                  <option value="all">All Verdicts</option>
                  <option value="PASS">Pass</option>
                  <option value="FAIL">Fail</option>
                  <option value="NEEDS_REVIEW">Needs Review</option>
                </select>
              </div>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8"></TableHead>
                  <TableHead className="w-16">ID</TableHead>
                  <TableHead>Query</TableHead>
                  <TableHead className="w-32">Category</TableHead>
                  <TableHead className="w-20">Score</TableHead>
                  <TableHead className="w-24">Verdict</TableHead>
                  <TableHead className="w-20">Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredResults.map(result => (
                  <Fragment key={result.id}>
                    <TableRow 
                      className="cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800"
                      onClick={() => setExpandedRow(expandedRow === result.id ? null : result.id)}
                    >
                      <TableCell>
                        {expandedRow === result.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </TableCell>
                      <TableCell className="font-mono">{result.query_id}</TableCell>
                      <TableCell className="max-w-md truncate">{result.query}</TableCell>
                      <TableCell><Badge variant="outline">{result.category}</Badge></TableCell>
                      <TableCell className={`font-bold ${getScoreColor(result.gemini_score)}`}>
                        {result.gemini_score != null ? Number(result.gemini_score).toFixed(1) : '-'}
                      </TableCell>
                      <TableCell>{getVerdictBadge(result.gemini_analysis?.overallVerdict || 'UNKNOWN')}</TableCell>
                      <TableCell className="text-gray-500">{result.response_time_ms}ms</TableCell>
                    </TableRow>
                    {expandedRow === result.id && (
                      <TableRow key={`${result.id}-expanded`}>
                        <TableCell colSpan={7} className="bg-gray-50 dark:bg-gray-800">
                          <div className="p-4 space-y-4">
                            <div className="grid grid-cols-4 gap-4">
                              <div>
                                <p className="text-sm text-gray-500">Accuracy</p>
                                <p className="font-bold">{result.gemini_analysis?.accuracy}/10</p>
                              </div>
                              <div>
                                <p className="text-sm text-gray-500">Data Completeness</p>
                                <p className="font-bold">{result.gemini_analysis?.dataCompleteness}/10</p>
                              </div>
                              <div>
                                <p className="text-sm text-gray-500">SQL Correctness</p>
                                <p className="font-bold">{result.gemini_analysis?.sqlCorrectness}/10</p>
                              </div>
                              <div>
                                <p className="text-sm text-gray-500">Response Quality</p>
                                <p className="font-bold">{result.gemini_analysis?.responseQuality}/10</p>
                              </div>
                            </div>
                            {result.sql_query && (
                              <div>
                                <p className="text-sm text-gray-500 mb-1">SQL Query ({result.sql_table})</p>
                                <pre className="bg-gray-100 dark:bg-gray-900 p-2 rounded text-xs overflow-x-auto">
                                  {result.sql_query}
                                </pre>
                              </div>
                            )}
                            {result.gemini_analysis?.criticalIssues?.length > 0 && (
                              <div>
                                <p className="text-sm text-red-500 mb-1">Critical Issues</p>
                                <ul className="list-disc list-inside text-sm">
                                  {result.gemini_analysis.criticalIssues.map((issue, i) => (
                                    <li key={i}>{issue}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {result.gemini_analysis?.recommendations?.length > 0 && (
                              <div>
                                <p className="text-sm text-blue-500 mb-1">Recommendations</p>
                                <ul className="list-disc list-inside text-sm">
                                  {result.gemini_analysis.recommendations.map((rec, i) => (
                                    <li key={i}>{rec}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <div>
                              <p className="text-sm text-gray-500 mb-1">Response Preview</p>
                              <p className="text-sm bg-gray-100 dark:bg-gray-900 p-2 rounded max-h-32 overflow-y-auto">
                                {result.response?.substring(0, 500)}...
                              </p>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
            {filteredResults.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                No evaluation results yet. Click "Run All Queries" to start.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
