'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, CheckCircle2, XCircle } from 'lucide-react'
import { regenerateMultiSourceEvidence, RegenerationResult } from './actions'

const INSIGHTS_TO_REGENERATE = [
  { id: 1, name: 'Factory Indirect Spend Optimization', filters: 'entities + costGroups' },
  { id: 2, name: 'Enterprise Software & IT Optimization', filters: 'hfm_entities + hfm_cost_groups' },
  { id: 4, name: 'Manufacturing Services Consolidation', filters: 'hfm_cost_groups' },
  { id: 5, name: 'Service Contract Efficiency', filters: 'hfm_cost_groups' },
  { id: 7, name: 'Manufacturing Equipment & Services', filters: 'hfm_entities + hfm_cost_groups' }
]

export default function RegenerateMultiSourcePage() {
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [results, setResults] = useState<RegenerationResult[]>([])

  const handleRegenerate = async () => {
    setIsRegenerating(true)
    setResults([])

    try {
      const insightIds = INSIGHTS_TO_REGENERATE.map(i => i.id)
      const regenerationResults = await regenerateMultiSourceEvidence(insightIds)
      setResults(regenerationResults)
    } catch (error) {
      console.error('Regeneration failed:', error)
      alert(`Failed: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      setIsRegenerating(false)
    }
  }

  const successCount = results.filter(r => r.success).length
  const multiSourceCount = results.filter(r => r.evidenceTypes.length > 1).length

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Multi-Source Evidence Regeneration</CardTitle>
          <CardDescription>
            Regenerate evidence for insights with HFM filters to generate both Baan and Coupa/P2P evidence files
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-lg border">
              <h3 className="font-semibold mb-3">Insights to Regenerate:</h3>
              <ul className="space-y-2 text-sm">
                {INSIGHTS_TO_REGENERATE.map(insight => (
                  <li key={insight.id} className="flex items-start gap-2">
                    <span className="font-mono text-slate-500">#{insight.id}</span>
                    <div className="flex-1">
                      <div className="font-medium">{insight.name}</div>
                      <div className="text-slate-500">Filters: {insight.filters}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <Button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              size="lg"
              className="w-full"
            >
              {isRegenerating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isRegenerating ? 'Regenerating...' : 'Regenerate Evidence Files'}
            </Button>
            
            {isRegenerating && (
              <p className="text-sm text-muted-foreground flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                This may take 1-2 minutes...
              </p>
            )}
          </div>

          {results.length > 0 && (
            <>
              <Card className="bg-slate-50">
                <CardHeader>
                  <CardTitle className="text-lg">Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <div className="text-2xl font-bold">{results.length}</div>
                      <div className="text-sm text-muted-foreground">Total Insights</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-green-600">{successCount}</div>
                      <div className="text-sm text-muted-foreground">Successful</div>
                    </div>
                    <div>
                      <div className="text-2xl font-bold text-blue-600">{multiSourceCount}</div>
                      <div className="text-sm text-muted-foreground">Multi-Source</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-3">
                <h3 className="font-semibold">Details:</h3>
                {results.map(result => (
                  <Card key={result.insightId} className={result.success ? 'border-green-200' : 'border-red-200'}>
                    <CardContent className="pt-4">
                      <div className="flex items-start gap-3">
                        {result.success ? (
                          <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                        ) : (
                          <XCircle className="h-5 w-5 text-red-600 mt-0.5" />
                        )}
                        <div className="flex-1">
                          <div className="font-semibold">#{result.insightId} {result.title}</div>
                          {result.success ? (
                            <div className="text-sm text-muted-foreground mt-1">
                              <div>Generated {result.filesGenerated} files</div>
                              <div className="flex gap-2 mt-1">
                                {result.evidenceTypes.map(type => (
                                  <span key={type} className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-medium">
                                    {type}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="text-sm text-red-600 mt-1">{result.error}</div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
