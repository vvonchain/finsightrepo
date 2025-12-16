'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'

export default function AdminRegeneratePage() {
  const [summaryStatus, setSummaryStatus] = useState<Record<number, 'idle' | 'loading' | 'success' | 'error'>>({
    1: 'idle', 2: 'idle', 3: 'idle', 4: 'idle', 5: 'idle',
    6: 'idle', 7: 'idle', 8: 'idle', 9: 'idle', 10: 'idle'
  })
  const [cacheStatus, setCacheStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [cacheMessage, setCacheMessage] = useState('')
  const [summaryErrors, setSummaryErrors] = useState<Record<number, string>>({})

  const regenerateSummary = async (id: number) => {
    setSummaryStatus(prev => ({ ...prev, [id]: 'loading' }))
    
    try {
      const response = await fetch(`/api/insights/${id}/regenerate-summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      
      if (response.ok) {
        setSummaryStatus(prev => ({ ...prev, [id]: 'success' }))
        setSummaryErrors(prev => ({ ...prev, [id]: '' }))
      } else {
        const error = await response.json()
        setSummaryStatus(prev => ({ ...prev, [id]: 'error' }))
        setSummaryErrors(prev => ({ ...prev, [id]: error.error || 'Failed to regenerate' }))
      }
    } catch (error) {
      setSummaryStatus(prev => ({ ...prev, [id]: 'error' }))
      setSummaryErrors(prev => ({ ...prev, [id]: error instanceof Error ? error.message : 'Unknown error' }))
    }
  }

  const regenerateAllSummaries = async () => {
    for (let i = 1; i <= 10; i++) {
      await regenerateSummary(i)
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  }

  const regenerateCache = async () => {
    setCacheStatus('loading')
    setCacheMessage('')
    
    try {
      const response = await fetch('/api/admin/sample-query-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', clearCache: true })
      })
      
      if (response.ok) {
        const data = await response.json()
        setCacheStatus('success')
        setCacheMessage(`Generated ${data.stats?.totalGenerated || 0} responses`)
      } else {
        const error = await response.json()
        setCacheStatus('error')
        setCacheMessage(error.error || 'Failed to regenerate cache')
      }
    } catch (error) {
      setCacheStatus('error')
      setCacheMessage(error instanceof Error ? error.message : 'Unknown error')
    }
  }

  const clearCache = async () => {
    setCacheStatus('loading')
    setCacheMessage('')
    
    try {
      const response = await fetch('/api/admin/sample-query-cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' })
      })
      
      if (response.ok) {
        setCacheStatus('success')
        setCacheMessage('Cache cleared successfully')
      } else {
        const error = await response.json()
        setCacheStatus('error')
        setCacheMessage(error.error || 'Failed to clear cache')
      }
    } catch (error) {
      setCacheStatus('error')
      setCacheMessage(error instanceof Error ? error.message : 'Unknown error')
    }
  }

  const successCount = Object.values(summaryStatus).filter(s => s === 'success').length
  const loadingCount = Object.values(summaryStatus).filter(s => s === 'loading').length

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-4xl font-bold text-slate-900">Admin: Regenerate Data</h1>
          <p className="text-slate-600 mt-2">Update executive summaries and clear cache with corrected baseline values</p>
        </div>

        {/* Executive Summaries */}
        <Card>
          <CardHeader className="bg-gradient-to-r from-blue-50 to-blue-100">
            <div className="flex items-center justify-between">
              <CardTitle>Executive Summaries</CardTitle>
              <Badge variant={successCount === 10 ? 'default' : 'secondary'}>
                {successCount}/10 Complete
              </Badge>
            </div>
            <p className="text-sm text-slate-600 mt-2">Regenerate executive summaries to reflect corrected baselines and savings</p>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-4">
              {/* Insight Buttons Grid */}
              <div className="grid grid-cols-5 gap-3 mb-4">
                {Array.from({ length: 10 }, (_, i) => i + 1).map(id => (
                  <button
                    key={id}
                    onClick={() => regenerateSummary(id)}
                    disabled={summaryStatus[id] === 'loading'}
                    className={`py-3 px-2 rounded-lg font-medium text-sm transition-all ${
                      summaryStatus[id] === 'success'
                        ? 'bg-green-100 text-green-700 border border-green-300'
                        : summaryStatus[id] === 'error'
                        ? 'bg-red-100 text-red-700 border border-red-300'
                        : summaryStatus[id] === 'loading'
                        ? 'bg-blue-100 text-blue-700 border border-blue-300'
                        : 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {summaryStatus[id] === 'loading' ? (
                      <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                    ) : summaryStatus[id] === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 mx-auto" />
                    ) : summaryStatus[id] === 'error' ? (
                      <AlertCircle className="h-4 w-4 mx-auto" />
                    ) : (
                      `#${id}`
                    )}
                  </button>
                ))}
              </div>

              {/* Error Messages */}
              {Object.entries(summaryErrors).map(([id, error]) => 
                error ? (
                  <div key={id} className="bg-red-50 border border-red-200 rounded p-3">
                    <p className="text-sm text-red-700"><strong>Insight #{id}:</strong> {error}</p>
                  </div>
                ) : null
              )}

              {/* Action Buttons */}
              <div className="flex gap-3 pt-4 border-t">
                <Button 
                  onClick={regenerateAllSummaries}
                  disabled={loadingCount > 0}
                  size="lg"
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  {loadingCount > 0 ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Regenerating...
                    </>
                  ) : (
                    'Regenerate All 10 Insights'
                  )}
                </Button>
              </div>

              {/* Success Message */}
              {successCount === 10 && (
                <div className="bg-green-50 border border-green-200 rounded p-4">
                  <p className="text-sm text-green-700">
                    <CheckCircle2 className="h-4 w-4 inline mr-2" />
                    All executive summaries regenerated successfully! ✅
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Sample Query Cache */}
        <Card>
          <CardHeader className="bg-gradient-to-r from-purple-50 to-purple-100">
            <CardTitle>Sample Query Cache</CardTitle>
            <p className="text-sm text-slate-600 mt-2">Clear and regenerate pre-generated sample query responses</p>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-4">
              {cacheMessage && (
                <div className={`border rounded p-4 ${
                  cacheStatus === 'success' 
                    ? 'bg-green-50 border-green-200' 
                    : 'bg-red-50 border-red-200'
                }`}>
                  <p className={`text-sm ${cacheStatus === 'success' ? 'text-green-700' : 'text-red-700'}`}>
                    {cacheStatus === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 inline mr-2" />
                    ) : (
                      <AlertCircle className="h-4 w-4 inline mr-2" />
                    )}
                    {cacheMessage}
                  </p>
                </div>
              )}

              <div className="flex gap-3">
                <Button 
                  onClick={clearCache}
                  disabled={cacheStatus === 'loading'}
                  variant="outline"
                  size="lg"
                >
                  {cacheStatus === 'loading' ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Clearing...
                    </>
                  ) : (
                    'Clear Cache Only'
                  )}
                </Button>

                <Button 
                  onClick={regenerateCache}
                  disabled={cacheStatus === 'loading'}
                  size="lg"
                  className="bg-purple-600 hover:bg-purple-700"
                >
                  {cacheStatus === 'loading' ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Regenerating...
                    </>
                  ) : (
                    'Clear & Regenerate All'
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Information */}
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader>
            <CardTitle className="text-blue-900">What This Does</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-blue-900 space-y-2">
            <p>
              <strong>Executive Summaries:</strong> Regenerates all 10 insight summaries to pull the latest baseline ($30.1M total) and savings ($1.5M total) values from the database.
            </p>
            <p>
              <strong>Sample Query Cache:</strong> Pre-generated responses for common sample queries are updated to reflect corrected data, ensuring consistent information across the platform.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
