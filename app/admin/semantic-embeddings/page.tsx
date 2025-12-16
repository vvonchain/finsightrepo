'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Loader2, CheckCircle2, AlertCircle, Database, Sparkles } from 'lucide-react'

interface EmbeddingStats {
  dimension_embeddings: Array<{ dimension_type: string; count: string; embeddings_count: string }>
  accounting_terminology: Array<{ category: string; count: string; embeddings_count: string }>
  fact_tables: Array<{ embedding_type: string; count: string; embeddings_count: string }>
}

export default function SemanticEmbeddingsPage() {
  const [loading, setLoading] = useState(false)
  const [populating, setPopulating] = useState(false)
  const [stats, setStats] = useState<EmbeddingStats | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const loadStats = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const response = await fetch('/api/setup/populate-semantic-embeddings')
      const data = await response.json()
      
      if (data.success) {
        setStats(data.statistics)
      } else {
        setError(data.error || 'Failed to load statistics')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setLoading(false)
    }
  }

  const populateEmbeddings = async () => {
    if (!confirm('This will generate embeddings for all dimensions, terminology, and tables. This may take several minutes and will use API credits. Continue?')) {
      return
    }
    
    setPopulating(true)
    setError(null)
    setSuccessMessage(null)
    
    try {
      const response = await fetch('/api/setup/populate-semantic-embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun: false })
      })
      
      const data = await response.json()
      
      if (data.success) {
        setSuccessMessage(`Successfully populated ${data.statistics?.totalProcessed || 0} embeddings!`)
        await loadStats() // Reload stats after population
      } else {
        setError(data.error || 'Population failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setPopulating(false)
    }
  }

  useEffect(() => {
    loadStats()
  }, [])

  const getTotalCount = (items: Array<{ count: string }> | undefined) => {
    if (!items) return 0
    return items.reduce((sum, item) => sum + parseInt(item.count || '0'), 0)
  }

  return (
    <div className="container mx-auto p-8 max-w-7xl">
      <div className="mb-8">
        <h1 className="text-4xl font-bold mb-2 flex items-center gap-3">
          <Sparkles className="h-8 w-8 text-blue-600" />
          Semantic Embeddings
        </h1>
        <p className="text-gray-600">
          Generate and manage semantic embeddings for dimensional values, accounting terminology, and fact tables
        </p>
      </div>

      {error && (
        <Card className="mb-6 border-red-200 bg-red-50">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-red-700">
              <AlertCircle className="h-5 w-5" />
              <span className="font-semibold">Error:</span>
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {successMessage && (
        <Card className="mb-6 border-green-200 bg-green-50">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-green-700">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-semibold">Success:</span>
              <span>{successMessage}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 mb-6">
        <Card>
          <CardHeader>
            <CardTitle>Actions</CardTitle>
            <CardDescription>Manage semantic embedding population</CardDescription>
          </CardHeader>
          <CardContent className="flex gap-4">
            <Button
              onClick={populateEmbeddings}
              disabled={populating || loading}
              size="lg"
            >
              {populating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Populating Embeddings...
                </>
              ) : (
                <>
                  <Database className="mr-2 h-4 w-4" />
                  Populate All Embeddings
                </>
              )}
            </Button>
            <Button
              onClick={loadStats}
              variant="outline"
              disabled={loading || populating}
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Refresh Statistics
            </Button>
          </CardContent>
        </Card>

        {stats && (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Dimension Embeddings
                  <Badge variant="secondary">
                    {getTotalCount(stats.dimension_embeddings)} total
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Unique dimensional values from fact tables
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  {stats.dimension_embeddings.map((item) => (
                    <div key={item.dimension_type} className="p-4 border rounded-lg">
                      <div className="text-sm text-gray-500 mb-1 capitalize">
                        {item.dimension_type.replace(/_/g, ' ')}
                      </div>
                      <div className="text-2xl font-bold">{item.count}</div>
                      <div className="text-xs text-gray-400 mt-1">
                        {item.embeddings_count} with embeddings
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Accounting Terminology
                  <Badge variant="secondary">
                    {getTotalCount(stats.accounting_terminology)} total
                  </Badge>
                </CardTitle>
                <CardDescription>
                  GL accounts, cost centers, commodities, and procurement terms
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {stats.accounting_terminology.map((item) => (
                    <div key={item.category} className="p-4 border rounded-lg">
                      <div className="text-sm text-gray-500 mb-1 capitalize">
                        {item.category.replace(/_/g, ' ')}
                      </div>
                      <div className="text-2xl font-bold">{item.count}</div>
                      <div className="text-xs text-gray-400 mt-1">
                        {item.embeddings_count} with embeddings
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Fact Table Embeddings
                  <Badge variant="secondary">
                    {getTotalCount(stats.fact_tables)} total
                  </Badge>
                </CardTitle>
                <CardDescription>
                  Fact tables, views, and materialized views with semantic descriptions
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 md:grid-cols-4 gap-4">
                  {stats.fact_tables.map((item) => (
                    <div key={item.embedding_type} className="p-4 border rounded-lg">
                      <div className="text-sm text-gray-500 mb-1 capitalize">
                        {item.embedding_type.replace(/_/g, ' ')}
                      </div>
                      <div className="text-2xl font-bold">{item.count}</div>
                      <div className="text-xs text-gray-400 mt-1">
                        {item.embeddings_count} with embeddings
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </>
        )}

        {!stats && !loading && (
          <Card>
            <CardContent className="pt-6 text-center text-gray-500">
              <Database className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No embedding data available. Click "Populate All Embeddings" to get started.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>About Semantic Embeddings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="font-semibold mb-2">What are semantic embeddings?</h3>
            <p className="text-sm text-gray-600">
              Semantic embeddings convert text data into numerical vectors that capture meaning and context. 
              This enables intelligent search where "waste and recycling" can find "Waste Management Services" 
              even though the exact words don't match.
            </p>
          </div>
          <div>
            <h3 className="font-semibold mb-2">What gets embedded?</h3>
            <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside">
              <li><strong>Dimensions:</strong> HFM entities, HFM cost groups, FIM accounts, cost centers, GL accounts, commodities, and suppliers (7 dimension types)</li>
              <li><strong>Terminology:</strong> GL accounts, cost center descriptions, commodity synonyms, procurement terms</li>
              <li><strong>Tables:</strong> Fact tables, views, materialized views, and dimension tables with use cases and query patterns</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold mb-2">Benefits</h3>
            <ul className="text-sm text-gray-600 space-y-1 list-disc list-inside">
              <li>Natural language search across all dimensions</li>
              <li>Synonym matching (e.g., "vendor" finds "supplier" data)</li>
              <li>Contextual understanding of accounting terms</li>
              <li>Intelligent table routing for queries</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
