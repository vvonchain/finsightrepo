'use client'

export const dynamic = 'force-dynamic'

import React, { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Database,
  RefreshCw,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  BarChart3
} from 'lucide-react'

interface CacheStatus {
  query: string
  persona: string
  category: string
  cached: boolean
  cacheKey: string
  cachedAt: string | null
  expiresAt: string | null
}

export default function CacheReviewPage() {
  const [status, setStatus] = useState<CacheStatus[]>([])
  const [summary, setSummary] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [clearing, setClearing] = useState(false)

  const fetchStatus = async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/admin/sample-query-cache')
      const data = await response.json()
      setStatus(data.status)
      setSummary(data.summary)
    } catch (error) {
      console.error('Error fetching cache status:', error)
    } finally {
      setLoading(false)
    }
  }

  const generateCache = async () => {
    setGenerating(true)
    try {
      const response = await fetch('/api/admin/sample-query-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate' })
      })
      const data = await response.json()
      alert(data.message)
      await fetchStatus()
    } catch (error) {
      console.error('Error generating cache:', error)
      alert('Cache generation failed')
    } finally {
      setGenerating(false)
    }
  }

  const clearCache = async () => {
    if (!confirm('Are you sure you want to clear all cached sample queries?')) return
    
    setClearing(true)
    try {
      const response = await fetch('/api/admin/sample-query-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' })
      })
      const data = await response.json()
      alert(data.message)
      await fetchStatus()
    } catch (error) {
      console.error('Error clearing cache:', error)
      alert('Cache clearing failed')
    } finally {
      setClearing(false)
    }
  }

  useEffect(() => {
    fetchStatus()
  }, [])

  const getCachedByCategory = () => {
    const categories: Record<string, { total: number; cached: number }> = {}
    status.forEach(item => {
      if (!categories[item.category]) {
        categories[item.category] = { total: 0, cached: 0 }
      }
      categories[item.category].total++
      if (item.cached) {
        categories[item.category].cached++
      }
    })
    return categories
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleString()
  }

  const categoryStats = getCachedByCategory()

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Cache Review Dashboard</h1>
            <p className="text-gray-600 mt-1">Monitor and manage browse query cache status</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={fetchStatus}
              disabled={loading}
              variant="outline"
              className="gap-2"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </Button>
            <Button
              onClick={generateCache}
              disabled={generating}
              className="gap-2 bg-blue-600 hover:bg-blue-700"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Database className="h-4 w-4" />}
              Generate Cache
            </Button>
            <Button
              onClick={clearCache}
              disabled={clearing}
              variant="destructive"
              className="gap-2"
            >
              {clearing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Clear All
            </Button>
          </div>
        </div>

        {/* Summary Cards */}
        {summary && (
          <div className="grid grid-cols-4 gap-4">
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Database className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Combinations</p>
                  <p className="text-2xl font-bold text-gray-900">{summary.total}</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Cached</p>
                  <p className="text-2xl font-bold text-green-700">{summary.cached}</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 rounded-lg">
                  <XCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Uncached</p>
                  <p className="text-2xl font-bold text-red-700">{summary.uncached}</p>
                </div>
              </div>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <BarChart3 className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Cache Rate</p>
                  <p className="text-2xl font-bold text-purple-700">{summary.cachePercentage}%</p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Category Stats */}
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Cache by Category</h2>
          <div className="grid grid-cols-4 gap-4">
            {Object.entries(categoryStats).map(([category, stats]) => (
              <div key={category} className="border rounded-lg p-3">
                <p className="text-sm font-medium text-gray-700">{category}</p>
                <div className="flex items-center gap-2 mt-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full"
                      style={{ width: `${(stats.cached / stats.total) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-600">
                    {stats.cached}/{stats.total}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Status Table */}
        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Detailed Cache Status</h2>
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Query</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Persona</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Cached At</TableHead>
                  <TableHead>Expires At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {status.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium max-w-md truncate">{item.query}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {item.category}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={item.persona === 'quick' ? 'default' : 'secondary'}
                        className="text-xs"
                      >
                        {item.persona}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {item.cached ? (
                        <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Cached
                        </Badge>
                      ) : (
                        <Badge className="bg-gray-100 text-gray-700 hover:bg-gray-100">
                          <XCircle className="h-3 w-3 mr-1" />
                          Not Cached
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {formatDate(item.cachedAt)}
                    </TableCell>
                    <TableCell className="text-sm text-gray-600">
                      {formatDate(item.expiresAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      </div>
    </div>
  )
}
