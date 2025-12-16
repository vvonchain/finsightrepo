'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ArrowLeft, Download, Share2, Code, BarChart3, Table, Loader2 } from 'lucide-react'
import type { Artifact } from '@/lib/storage/artifact-storage'

type ViewMode = 'table' | 'sql' | 'chart'

export default function ArtifactPage() {
  const params = useParams()
  const router = useRouter()
  const artifactId = params.id as string

  const [artifact, setArtifact] = useState<Artifact | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('table')
  const [generatingSql, setGeneratingSql] = useState(false)
  const [generatingChart, setGeneratingChart] = useState(false)

  useEffect(() => {
    async function fetchArtifact() {
      try {
        const res = await fetch(`/api/artifacts/${artifactId}`)
        
        if (!res.ok) {
          if (res.status === 404) {
            setError('Artifact not found or expired')
          } else {
            setError('Failed to load artifact')
          }
          setLoading(false)
          return
        }

        const data = await res.json()
        setArtifact(data)
      } catch (err) {
        setError('Failed to load artifact')
        console.error('[Artifact Page] Fetch error:', err)
      } finally {
        setLoading(false)
      }
    }

    if (artifactId) {
      fetchArtifact()
    }
  }, [artifactId])

  const handleGenerateSql = async () => {
    setGeneratingSql(true)
    try {
      // TODO: Implement SQL generation API
      await new Promise(resolve => setTimeout(resolve, 1000))
      setViewMode('sql')
    } catch (err) {
      console.error('[Artifact Page] SQL generation error:', err)
    } finally {
      setGeneratingSql(false)
    }
  }

  const handleGenerateChart = async () => {
    setGeneratingChart(true)
    try {
      // TODO: Implement chart generation API
      await new Promise(resolve => setTimeout(resolve, 1000))
      setViewMode('chart')
    } catch (err) {
      console.error('[Artifact Page] Chart generation error:', err)
    } finally {
      setGeneratingChart(false)
    }
  }

  const handleDownload = () => {
    if (!artifact) return

    // Convert to CSV format
    const data = Array.isArray(artifact.data) ? artifact.data : [artifact.data]
    
    if (data.length === 0) {
      alert('No data to download')
      return
    }

    // Extract all unique keys from all objects
    const allKeys = new Set<string>()
    data.forEach(row => {
      Object.keys(row).forEach(key => allKeys.add(key))
    })
    const headers = Array.from(allKeys)

    // Build CSV content
    const csvRows = []
    
    // Add header row
    csvRows.push(headers.map(h => `"${h}"`).join(','))
    
    // Add data rows
    data.forEach(row => {
      const values = headers.map(header => {
        const value = row[header]
        if (value === null || value === undefined) return '""'
        return `"${String(value).replace(/"/g, '""')}"`
      })
      csvRows.push(values.join(','))
    })

    const csvContent = csvRows.join('\n')
    const dataBlob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${artifact.title.replace(/\s+/g, '_')}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleShare = async () => {
    const shareUrl = window.location.href
    await navigator.clipboard.writeText(shareUrl)
    alert('Share link copied to clipboard!')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    )
  }

  if (error || !artifact) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4">
        <p className="text-lg text-gray-600">{error || 'Artifact not found'}</p>
        <Button onClick={() => router.back()} variant="outline">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Go Back
        </Button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="space-y-2">
            <Button
              onClick={() => router.back()}
              variant="ghost"
              size="sm"
              className="mb-2"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <h1 className="text-3xl font-bold text-gray-900">{artifact.title}</h1>
            <div className="flex items-center gap-4 text-sm text-gray-600">
              <span className="capitalize bg-blue-100 text-blue-800 px-3 py-1 rounded-full">
                {artifact.metadata.persona}
              </span>
              <span>{new Date(artifact.createdAt).toLocaleDateString()}</span>
              {artifact.metadata.recordCount && (
                <span>{artifact.metadata.recordCount.toLocaleString()} records</span>
              )}
            </div>
          </div>
          
          <div className="flex gap-2">
            <Button onClick={handleShare} variant="outline" size="sm">
              <Share2 className="w-4 h-4 mr-2" />
              Share
            </Button>
            <Button onClick={handleDownload} variant="outline" size="sm">
              <Download className="w-4 h-4 mr-2" />
              Download
            </Button>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="flex gap-2 border-b border-gray-200">
          <button
            onClick={() => setViewMode('table')}
            className={`px-4 py-2 font-medium transition-colors ${
              viewMode === 'table'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Table className="w-4 h-4 inline mr-2" />
            Data Table
          </button>
          <button
            onClick={handleGenerateSql}
            disabled={generatingSql}
            className={`px-4 py-2 font-medium transition-colors ${
              viewMode === 'sql'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {generatingSql ? (
              <Loader2 className="w-4 h-4 inline mr-2 animate-spin" />
            ) : (
              <Code className="w-4 h-4 inline mr-2" />
            )}
            SQL Query
          </button>
          <button
            onClick={handleGenerateChart}
            disabled={generatingChart}
            className={`px-4 py-2 font-medium transition-colors ${
              viewMode === 'chart'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {generatingChart ? (
              <Loader2 className="w-4 h-4 inline mr-2 animate-spin" />
            ) : (
              <BarChart3 className="w-4 h-4 inline mr-2" />
            )}
            Chart
          </button>
        </div>

        {/* Content Area */}
        <Card className="p-6">
          {viewMode === 'table' && (
            <DataTableView data={artifact.data} />
          )}
          
          {viewMode === 'sql' && (
            <SqlView query={artifact.metadata.query} />
          )}
          
          {viewMode === 'chart' && (
            <ChartView data={artifact.data} />
          )}
        </Card>
      </div>
    </div>
  )
}

function DataTableView({ data }: { data: any }) {
  if (!Array.isArray(data) || data.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        No data available
      </div>
    )
  }

  const columns = Object.keys(data[0])

  return (
    <div className="overflow-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-gray-100">
            {columns.map((col) => (
              <th
                key={col}
                className="px-4 py-3 text-left text-sm font-semibold text-gray-700 border-b"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, idx) => (
            <tr
              key={idx}
              className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}
            >
              {columns.map((col) => (
                <td
                  key={col}
                  className="px-4 py-3 text-sm text-gray-900 border-b"
                >
                  {row[col] !== null && row[col] !== undefined
                    ? String(row[col])
                    : '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SqlView({ query }: { query: string }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Generated SQL Query</h3>
        <Button
          onClick={() => {
            navigator.clipboard.writeText(query)
            alert('SQL copied to clipboard!')
          }}
          variant="outline"
          size="sm"
        >
          <Code className="w-4 h-4 mr-2" />
          Copy SQL
        </Button>
      </div>
      <pre className="bg-gray-900 text-gray-100 p-4 rounded-lg overflow-x-auto">
        <code>{query}</code>
      </pre>
    </div>
  )
}

function ChartView({ data }: { data: any }) {
  return (
    <div className="text-center py-12 text-gray-500">
      <BarChart3 className="w-16 h-16 mx-auto mb-4 text-gray-400" />
      <p>Chart visualization coming soon</p>
      <p className="text-sm mt-2">Charts will be generated on-demand using Recharts</p>
    </div>
  )
}
