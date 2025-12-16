'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, Database, RefreshCw, CheckCircle2, XCircle } from 'lucide-react'
import { toast } from 'sonner'

interface RegenerationResult {
  total: number
  success: number
  errors: number
  details: Array<{
    id: number
    title: string
    focusType: string
    status: string
    message?: string
  }>
}

export default function AdminUtilitiesPage() {
  const [isRegenerating, setIsRegenerating] = useState(false)
  const [results, setResults] = useState<RegenerationResult | null>(null)

  const handleRegenerateEvidenceColumns = async () => {
    setIsRegenerating(true)
    setResults(null)

    try {
      const response = await fetch('/api/admin/regenerate-evidence-columns', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      const data = await response.json()

      if (data.success) {
        setResults(data.results)
        toast.success(`Evidence SQL regenerated for ${data.results.success} insights`)
      } else {
        toast.error(data.error || 'Failed to regenerate evidence SQL')
      }
    } catch (error) {
      console.error('Error regenerating evidence SQL:', error)
      toast.error('Failed to regenerate evidence SQL')
    } finally {
      setIsRegenerating(false)
    }
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-6">Admin Utilities</h1>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="w-5 h-5" />
              Evidence SQL Regeneration
            </CardTitle>
            <CardDescription>
              Regenerate evidence SQL for all insights with complete dimensional columns
              (commodity, cost_center, hfm_entity, supplier, spend_amount, transaction_date)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={handleRegenerateEvidenceColumns}
              disabled={isRegenerating}
              className="w-full"
            >
              {isRegenerating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Regenerating Evidence SQL...
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Regenerate All Evidence SQL
                </>
              )}
            </Button>

            {results && (
              <div className="mt-6 space-y-4">
                <div className="grid grid-cols-3 gap-4">
                  <Card>
                    <CardContent className="pt-6">
                      <div className="text-center">
                        <div className="text-2xl font-bold">{results.total}</div>
                        <div className="text-sm text-muted-foreground">Total</div>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6">
                      <div className="text-center">
                        <div className="text-2xl font-bold text-green-600 flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-5 h-5" />
                          {results.success}
                        </div>
                        <div className="text-sm text-muted-foreground">Success</div>
                      </div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6">
                      <div className="text-center">
                        <div className="text-2xl font-bold text-red-600 flex items-center justify-center gap-1">
                          <XCircle className="w-5 h-5" />
                          {results.errors}
                        </div>
                        <div className="text-sm text-muted-foreground">Errors</div>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Details</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2 max-h-96 overflow-y-auto">
                      {results.details.map((detail) => (
                        <div
                          key={detail.id}
                          className={`p-3 rounded-lg border ${
                            detail.status === 'success'
                              ? 'bg-green-50 border-green-200'
                              : 'bg-red-50 border-red-200'
                          }`}
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="font-medium">
                                Insight #{detail.id}: {detail.title}
                              </div>
                              <div className="text-sm text-muted-foreground mt-1">
                                Focus Type: <span className="font-mono">{detail.focusType}</span>
                              </div>
                              {detail.message && (
                                <div className="text-sm text-red-600 mt-1">{detail.message}</div>
                              )}
                            </div>
                            <div>
                              {detail.status === 'success' ? (
                                <CheckCircle2 className="w-5 h-5 text-green-600" />
                              ) : (
                                <XCircle className="w-5 h-5 text-red-600" />
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
