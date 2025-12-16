'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Loader2, Play, Download } from 'lucide-react'

const QUERY_CATEGORIES = {
  'Suppliers': [
    'Which suppliers have the highest concentration risk?',
    'Show me all spending with ILENSYS in 2024',
    'Find supplier consolidation opportunities for Professional Services',
    'Analyze FASTENAL payment reliability and spend trends'
  ],
  'Spending': [
    'What is our total spend on IT Services at Asheville?',
    'Show monthly spending trends for Professional Services in 2024',
    'Compare Q3 vs Q4 2024 spending patterns',
    'What was our total Industrial Gases spend in 2024?'
  ],
  'Efficiency': [
    'Analyze cost center efficiency for LEAsheville facility',
    'Which cost centers have the highest spending variance?',
    'Show overhead allocation by cost group',
    'Compare Production vs Maintenance cost center efficiency'
  ],
  'Risk': [
    'Identify single-source supplier dependencies',
    'Show data quality issues in our spending records',
    'Find spending anomalies in the last quarter'
  ]
}

const PERSONAS = ['quick', 'detailed', 'executive']

interface TestResult {
  query: string
  category: string
  persona: string
  response: any
  duration: number
  error?: string
}

export default function TestResponsesPage() {
  const [testing, setTesting] = useState(false)
  const [results, setResults] = useState<TestResult[]>([])
  const [progress, setProgress] = useState({ current: 0, total: 0 })

  const runTests = async () => {
    setTesting(true)
    setResults([])
    
    const allQueries: { query: string; category: string }[] = []
    Object.entries(QUERY_CATEGORIES).forEach(([category, queries]) => {
      queries.forEach(query => {
        allQueries.push({ query, category })
      })
    })

    const totalTests = allQueries.length * PERSONAS.length
    setProgress({ current: 0, total: totalTests })
    
    const testResults: TestResult[] = []

    for (const { query, category } of allQueries) {
      for (const persona of PERSONAS) {
        const startTime = Date.now()
        
        try {
          const response = await fetch('/api/chat/analyst', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: [{ role: 'user', content: query }],
              persona,
              userId: 'test-user'
            })
          })

          const data = await response.json()
          const duration = Date.now() - startTime

          testResults.push({
            query,
            category,
            persona,
            response: data,
            duration
          })
        } catch (error) {
          testResults.push({
            query,
            category,
            persona,
            response: null,
            duration: Date.now() - startTime,
            error: error instanceof Error ? error.message : 'Unknown error'
          })
        }

        setProgress(prev => ({ ...prev, current: prev.current + 1 }))
        setResults([...testResults])
      }
    }

    setTesting(false)
  }

  const downloadJSON = () => {
    const dataStr = JSON.stringify(results, null, 2)
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr)
    const exportFileDefaultName = `test-results-${Date.now()}.json`
    
    const linkElement = document.createElement('a')
    linkElement.setAttribute('href', dataUri)
    linkElement.setAttribute('download', exportFileDefaultName)
    linkElement.click()
  }

  const getPersonaColor = (persona: string) => {
    switch(persona) {
      case 'quick': return 'bg-blue-100 text-blue-800'
      case 'detailed': return 'bg-purple-100 text-purple-800'
      case 'executive': return 'bg-green-100 text-green-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getCategoryColor = (category: string) => {
    switch(category) {
      case 'Suppliers': return 'bg-cyan-100 text-cyan-800'
      case 'Spending': return 'bg-amber-100 text-amber-800'
      case 'Efficiency': return 'bg-green-100 text-green-800'
      case 'Risk': return 'bg-red-100 text-red-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Query Response Testing</h1>
            <p className="text-gray-600 mt-2">
              Test all {Object.values(QUERY_CATEGORIES).flat().length} queries across {PERSONAS.length} personas (Quick, Analyst, Executive)
            </p>
          </div>
          <div className="flex gap-3">
            {results.length > 0 && (
              <Button onClick={downloadJSON} variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Download JSON
              </Button>
            )}
            <Button 
              onClick={runTests} 
              disabled={testing}
              size="lg"
            >
              {testing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Testing... ({progress.current}/{progress.total})
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Run All Tests
                </>
              )}
            </Button>
          </div>
        </div>

        {results.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Test Results ({results.length} tests completed)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {results.map((result, idx) => (
                  <div key={idx} className="border rounded-lg p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className={getCategoryColor(result.category)}>
                            {result.category}
                          </Badge>
                          <Badge className={getPersonaColor(result.persona)}>
                            {result.persona === 'detailed' ? 'Analyst' : result.persona}
                          </Badge>
                          <span className="text-xs text-gray-500">
                            {result.duration}ms
                          </span>
                        </div>
                        <p className="font-medium text-gray-900">{result.query}</p>
                      </div>
                    </div>
                    
                    {result.error ? (
                      <div className="bg-red-50 border border-red-200 rounded p-3">
                        <p className="text-sm text-red-800 font-mono">{result.error}</p>
                      </div>
                    ) : (
                      <details className="bg-gray-50 rounded p-3">
                        <summary className="cursor-pointer text-sm font-medium text-gray-700">
                          View Response JSON
                        </summary>
                        <pre className="mt-2 text-xs overflow-auto max-h-96 bg-white p-3 rounded border">
                          {JSON.stringify(result.response, null, 2)}
                        </pre>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {testing && (
          <div className="fixed bottom-8 right-8 bg-white rounded-lg shadow-lg p-4 border">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              <div>
                <p className="font-medium text-sm">Running Tests</p>
                <p className="text-xs text-gray-600">
                  {progress.current} of {progress.total} completed
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
