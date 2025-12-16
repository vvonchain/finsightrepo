'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, CheckCircle2, XCircle, AlertCircle } from 'lucide-react'

interface RegenerationResult {
  insightId: number
  title: string
  success: boolean
  isEmpty?: boolean
  recordCount?: number
  error?: string
}

export default function RegenerateEvidencePage() {
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [results, setResults] = useState<RegenerationResult[]>([])
  const [summary, setSummary] = useState<{ total: number; successful: number; empty: number; failed: number } | null>(null)

  const handleRegenerate = async () => {
    setIsRegenerating(true)
    setResults([])
    setSummary(null)

    try {
      // First, fetch all approved insights to get their IDs
      const insightsResponse = await fetch('/api/insights')
      if (!insightsResponse.ok) {
        throw new Error('Failed to fetch insights')
      }
      
      const insights = await insightsResponse.json()
      const insightIds = insights.map((i: any) => i.id)
      
      console.log(`Regenerating evidence for ${insightIds.length} insights:`, insightIds)

      // Now regenerate evidence for all insights
      const response = await fetch('/api/insights/regenerate-evidence', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          insightIds,
          threshold: 50
        })
      })

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`)
      }

      const data = await response.json()
      
      // Process results to identify empty evidence
      const processedResults: RegenerationResult[] = data.results.map((result: any) => {
        const insight = insights.find((i: any) => i.id === result.insightId)

        return {
          insightId: result.insightId,
          title: insight?.title || `Insight ${result.insightId}`,
          success: result.success,
          isEmpty: result.stats?.filteredRecordCount === 0,
          recordCount: result.stats?.filteredRecordCount || 0,
          error: result.error
        }
      })

      setResults(processedResults)
      
      const successful = processedResults.filter(r => r.success && !r.isEmpty).length
      const empty = processedResults.filter(r => r.success && r.isEmpty).length
      const failed = processedResults.filter(r => !r.success).length

      setSummary({
        total: processedResults.length,
        successful,
        empty,
        failed
      })

    } catch (error) {
      console.error('Regeneration failed:', error)
      alert(`Failed to regenerate evidence: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setIsRegenerating(false)
    }
  }

  return (
    <div className="container mx-auto p-6 max-w-6xl">
      <Card>
        <CardHeader>
          <CardTitle>Evidence Regeneration</CardTitle>
          <CardDescription>
            Regenerate evidence files for all insights using the new baseline-aligned filtering logic
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <Button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              size="lg"
            >
              {isRegenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isRegenerating ? 'Regenerating...' : 'Regenerate All Evidence'}
            </Button>
            
            {isRegenerating && (
              <p className="text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                This may take 2-3 minutes. Please wait...
              </p>
            )}
          </div>

          {summary && (
            <Card className="bg-muted">
              <CardHeader>
                <CardTitle className="text-lg">Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-muted-foreground">Total</div>
                    <div className="text-2xl font-bold">{summary.total}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Successful</div>
                    <div className="text-2xl font-bold text-green-600">{summary.successful}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Empty Evidence</div>
                    <div className="text-2xl font-bold text-yellow-600">{summary.empty}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Failed</div>
                    <div className="text-2xl font-bold text-red-600">{summary.failed}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {results.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold">Detailed Results</h3>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {results.map((result) => (
                  <Card key={result.insightId} className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        {result.success ? (
                          result.isEmpty ? (
                            <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                          )
                        ) : (
                          <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
                        )}
                        <div>
                          <div className="font-medium">
                            Insight #{result.insightId}: {result.title}
                          </div>
                          {result.success ? (
                            result.isEmpty ? (
                              <div className="text-sm text-yellow-600">
                                Empty evidence (no matching data after filters)
                              </div>
                            ) : (
                              <div className="text-sm text-muted-foreground">
                                {result.recordCount} records generated
                              </div>
                            )
                          ) : (
                            <div className="text-sm text-red-600">
                              {result.error || 'Unknown error'}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
