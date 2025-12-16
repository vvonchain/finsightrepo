'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism'
import { Copy, Check, Database, Clock } from 'lucide-react'
import { SqlArtifact as SqlArtifactType } from '@/lib/types/streaming-events'

interface SQLArtifactProps {
  artifact: SqlArtifactType
  metadata?: {
    generated_at: string
    confidence?: number
  }
}

export function SQLArtifact({ artifact, metadata }: SQLArtifactProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.query)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <Card className="w-full border-blue-200 bg-blue-50/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-blue-600" />
            <CardTitle className="text-lg">SQL Query</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {metadata?.confidence && (
              <Badge variant="outline" className="bg-white">
                {Math.round(metadata.confidence * 100)}% confidence
              </Badge>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="gap-2"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy
                </>
              )}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md overflow-hidden border border-gray-200">
          <SyntaxHighlighter
            language="sql"
            style={oneDark}
            customStyle={{
              margin: 0,
              borderRadius: 0,
              fontSize: '0.875rem',
            }}
          >
            {artifact.query}
          </SyntaxHighlighter>
        </div>
        
        <div className="flex items-center gap-4 text-sm text-gray-600 flex-wrap">
          {artifact.database && (
            <div className="flex items-center gap-1">
              <Database className="h-4 w-4" />
              <span>Database: {artifact.database}</span>
            </div>
          )}
          {artifact.recordCount !== undefined && (
            <Badge variant="secondary" className="text-xs">
              {artifact.recordCount} rows
            </Badge>
          )}
          {artifact.executedAt && (
            <div className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              <span>Executed: {new Date(artifact.executedAt).toLocaleTimeString()}</span>
            </div>
          )}
          {metadata?.generated_at && !artifact.executedAt && (
            <div className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              <span>Generated: {new Date(metadata.generated_at).toLocaleTimeString()}</span>
            </div>
          )}
        </div>

        {artifact.executionPlan && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-gray-700 hover:text-gray-900">
              Execution Plan
            </summary>
            <pre className="mt-2 text-xs bg-gray-100 p-3 rounded-md overflow-x-auto">
              {artifact.executionPlan}
            </pre>
          </details>
        )}
      </CardContent>
    </Card>
  )
}
