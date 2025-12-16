'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, CheckCircle2, XCircle, AlertCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

interface RegenerationResult {
  insightId: number
  success: boolean
  stats?: {
    filesGenerated: number
    totalRecords: number
  }
  error?: string
}

const INSIGHTS_TO_REGENERATE = [
  { id: 1, title: 'Professional Services Rationalization', change: 'baanspending - commodity column visible in transactions' },
  { id: 2, title: 'Enterprise Software & IT Optimization', change: 'baanspending - commodity column for Software/IT services' },
  { id: 3, title: 'Asset Management: Equipment Maintenance', change: 'coupaspending - account/cost_center columns' },
  { id: 4, title: 'Equipment Rental & Surcharge Optimization', change: 'coupaspending - account/cost_center columns' },
  { id: 5, title: 'Utilities & Energy Management', change: 'baanspending - commodity column visible in transactions' },
  { id: 6, title: 'R&D Process Streamlining', change: 'coupaspending - R&D cost center analysis' },
  { id: 7, title: 'Facilities Management: Construction & Janitorial', change: 'coupaspending - account/cost_center columns' },
  { id: 8, title: 'MRO & Factory Services Consolidation', change: 'baanspending - commodity column (MRO/Production Equipment/Factory)' },
  { id: 9, title: 'Industrial Gas Procurement', change: 'baanspending - commodity column for Industrial Gas' },
  { id: 10, title: 'Packaging & Raw Materials', change: 'coupaspending - packaging materials analysis' }
]

export default function RegenerateSQLUpdatesPage() {
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [results, setResults] = useState<RegenerationResult[]>([])
  const [summary, setSummary] = useState<{ total: number; successful: number; failed: number } | null>(null)

  const handleRegenerate = async () => {
    setIsRegenerating(true)
    setResults([])
    setSummary(null)

    try {
      const insightIds = INSIGHTS_TO_REGENERATE.map(i => i.id)
      
      console.log(`🔄 Regenerating evidence for ${insightIds.length} insights:`, insightIds)

      const response = await fetch('/api/insights/regenerate-evidence', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          insightIds
        })
      })

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`)
      }

      const data = await response.json()
      
      setResults(data.results || [])
      setSummary(data.summary || null)

    } catch (error) {
      console.error('❌ Regeneration failed:', error)
      alert(`Failed to regenerate evidence: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setIsRegenerating(false)
    }
  }

  return (
    <div className="container mx-auto p-6 max-w-6xl">
      <Card>
        <CardHeader>
          <CardTitle>Regenerate Evidence for SQL Query Updates</CardTitle>
          <CardDescription>
            Regenerate evidence files for ALL 10 insights with updated SQL queries and correct data sources
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Changes Summary */}
          <div className="space-y-3">
            <h3 className="font-semibold text-sm text-muted-foreground">Changes to Apply:</h3>
            <div className="space-y-2">
              {INSIGHTS_TO_REGENERATE.map((insight) => (
                <Card key={insight.id} className="p-3 bg-muted/50">
                  <div className="flex items-start gap-3">
                    <Badge variant="outline" className="mt-0.5">#{insight.id}</Badge>
                    <div className="flex-1">
                      <div className="font-medium text-sm">{insight.title}</div>
                      <div className="text-xs text-muted-foreground mt-1">{insight.change}</div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>

          {/* Regenerate Button */}
          <div className="space-y-4 pt-4 border-t">
            <Button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              size="lg"
              className="w-full"
            >
              {isRegenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isRegenerating ? 'Regenerating Evidence...' : 'Regenerate Evidence for All 10 Insights'}
            </Button>
            
            {isRegenerating && (
              <p className="text-sm text-muted-foreground flex items-center gap-2 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                This may take 1-2 minutes. Please wait...
              </p>
            )}
          </div>

          {/* Summary */}
          {summary && (
            <Card className="bg-muted">
              <CardHeader>
                <CardTitle className="text-lg">Regeneration Complete</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <div className="text-muted-foreground">Total</div>
                    <div className="text-2xl font-bold">{summary.total}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Successful</div>
                    <div className="text-2xl font-bold text-green-600">{summary.successful}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Failed</div>
                    <div className="text-2xl font-bold text-red-600">{summary.failed}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Detailed Results */}
          {results.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold">Detailed Results</h3>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {results.map((result) => {
                  const insight = INSIGHTS_TO_REGENERATE.find(i => i.id === result.insightId)
                  
                  return (
                    <Card key={result.insightId} className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-3">
                          {result.success ? (
                            <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                          ) : (
                            <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
                          )}
                          <div>
                            <div className="font-medium">
                              Insight #{result.insightId}: {insight?.title}
                            </div>
                            {result.success ? (
                              <div className="text-sm text-muted-foreground">
                                Generated {result.stats?.filesGenerated} files with {result.stats?.totalRecords?.toLocaleString()} records
                              </div>
                            ) : (
                              <div className="text-sm text-red-600">
                                Error: {result.error}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
