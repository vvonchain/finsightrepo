'use client'

/**
 * Agent Network Test Page
 * Quick UI to test the new /api/chat/network endpoint with proper authentication
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'

const SAMPLE_QUERIES = [
  // Temporal Analysis (3 queries)
  { text: "Show monthly spending for 2024", category: "Temporal Analysis", color: "blue" },
  { text: "Compare Q1 2024 vs Q1 2023 spending", category: "Temporal Analysis", color: "blue" },
  { text: "What is the year-over-year spending trend?", category: "Temporal Analysis", color: "blue" },
  
  // Supplier Intelligence (3 queries)
  { text: "Who are our top 10 suppliers?", category: "Supplier Intelligence", color: "green" },
  { text: "Show supplier spending concentration", category: "Supplier Intelligence", color: "green" },
  { text: "Which suppliers had the most transactions in 2024?", category: "Supplier Intelligence", color: "green" },
  
  // Cost Center Analysis (3 queries)
  { text: "Break down spending by HFM entity", category: "Cost Center Analysis", color: "purple" },
  { text: "What are the top cost centers by spend?", category: "Cost Center Analysis", color: "purple" },
  { text: "Compare spending across all cost groups", category: "Cost Center Analysis", color: "purple" },
  
  // Commodity Analysis (3 queries)
  { text: "Show spending breakdown by commodity", category: "Commodity Analysis", color: "orange" },
  { text: "What are the top 5 commodities?", category: "Commodity Analysis", color: "orange" },
  { text: "Analyze Direct vs Indirect material spending", category: "Commodity Analysis", color: "orange" },
]

export default function TestNetworkPage() {
  const [query, setQuery] = useState('')
  const [response, setResponse] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [metadata, setMetadata] = useState<any>(null)

  const testQuery = async (queryText: string) => {
    setQuery(queryText)
    setResponse('')
    setMetadata(null)
    setIsLoading(true)

    const startTime = Date.now()

    try {
      const res = await fetch('/api/chat/network', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: queryText,
          persona: 'pro'
        })
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`)
      }

      // Parse streaming response
      const reader = res.body?.getReader()
      const decoder = new TextDecoder()
      let fullResponse = ''
      let toolCalls: any[] = []
      let thinking: any[] = []
      let finalData: any = null

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value)
          const lines = chunk.split('\n')

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6))

                if (data.type === 'text') {
                  fullResponse += data.content
                  setResponse(prev => prev + data.content)
                }
                if (data.type === 'thinking') {
                  thinking.push(data)
                }
                if (data.type === 'tool_call') {
                  toolCalls.push(data)
                }
                if (data.type === 'final') {
                  finalData = data
                }
              } catch (e) {
                // Skip unparseable lines
              }
            }
          }
        }
      }

      const duration = Date.now() - startTime

      setMetadata({
        duration,
        responseLength: fullResponse.length,
        toolCalls,
        thinking,
        finalData,
        isGeneric: fullResponse.includes('Found') && fullResponse.includes('records'),
        hasData: fullResponse.length > 100
      })

    } catch (error: any) {
      setResponse(`❌ Error: ${error.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">🧪 Agent Network Test Lab</CardTitle>
            <CardDescription>
              Test the new Mastra Agent Network endpoint with temporal routing and type-safe query builders
            </CardDescription>
          </CardHeader>
        </Card>

        {/* Sample Queries */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Test Queries</CardTitle>
            <CardDescription>Click to test temporal (blue) and analytical (green) queries</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {SAMPLE_QUERIES.map((sq, idx) => (
              <Button
                key={idx}
                variant="outline"
                className="justify-start text-left h-auto py-3"
                onClick={() => testQuery(sq.text)}
                disabled={isLoading}
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant={sq.color === 'blue' ? 'default' : 'secondary'} className="text-xs">
                      {sq.category}
                    </Badge>
                  </div>
                  <div className="text-sm">{sq.text}</div>
                </div>
              </Button>
            ))}
          </CardContent>
        </Card>

        {/* Custom Query */}
        <Card>
          <CardHeader>
            <CardTitle>Custom Query</CardTitle>
            <CardDescription>Type your own query to test the Agent Network</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              placeholder="Enter your query here..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              rows={3}
            />
            <Button
              onClick={() => testQuery(query)}
              disabled={isLoading || !query.trim()}
              className="w-full"
            >
              {isLoading ? 'Processing...' : 'Test Query'}
            </Button>
          </CardContent>
        </Card>

        {/* Response */}
        {(response || isLoading) && (
          <Card>
            <CardHeader>
              <CardTitle>Response</CardTitle>
              {metadata && (
                <div className="flex gap-2 mt-2">
                  <Badge variant={metadata.hasData ? 'default' : 'destructive'}>
                    {metadata.hasData ? '✅ Data-Rich' : '❌ Weak'}
                  </Badge>
                  <Badge variant="outline">{metadata.responseLength} chars</Badge>
                  <Badge variant="outline">{metadata.duration}ms</Badge>
                  {metadata.isGeneric && <Badge variant="destructive">Generic</Badge>}
                </div>
              )}
            </CardHeader>
            <CardContent>
              {isLoading && (
                <div className="text-gray-500 animate-pulse">
                  🤖 Agent Network is processing your query...
                </div>
              )}
              <div className="bg-gray-50 p-4 rounded-lg whitespace-pre-wrap font-mono text-sm">
                {response || 'Waiting for response...'}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Metadata */}
        {metadata && (
          <Card>
            <CardHeader>
              <CardTitle>Debug Info</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-gray-50 p-4 rounded-lg overflow-auto text-xs">
                {JSON.stringify(metadata, null, 2)}
              </pre>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
