'use client'

import React, { useState, useMemo } from 'react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism'
import { Copy, Check, Database, Clock, X, Download } from 'lucide-react'
import { SqlArtifact as SqlArtifactType } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'
import { formatSQL, createSQLFileContent, interpolateSQLParameters } from '@/lib/utils/sql-formatter'

interface InlineSQLArtifactProps {
  artifact: SqlArtifactType
  metadata?: {
    generated_at?: string
    confidence?: number
    persona?: string
    filters?: {
      commodity?: string
      supplier?: string
      hfmEntity?: string
      costGroup?: string
      fiscalYears?: number[]
      location?: string
    }
  }
  defaultOpen?: boolean
  onDismiss?: () => void
}

export function InlineSQLArtifact({ artifact, metadata, defaultOpen = false, onDismiss }: InlineSQLArtifactProps) {
  const [copied, setCopied] = useState(false)

  // Format SQL with interpolated parameters and professional formatting
  const formattedSQL = useMemo(() => {
    const context = metadata?.filters || {}
    return formatSQL(artifact.query, {
      addComments: false,
      addDocumentation: false,
      includeContext: context
    })
  }, [artifact.query, metadata?.filters])

  // Generate downloadable SQL file content with full documentation
  const downloadableSQL = useMemo(() => {
    const context = metadata?.filters || {}
    return createSQLFileContent(artifact.query, context)
  }, [artifact.query, metadata?.filters])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formattedSQL)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownload = () => {
    const blob = new Blob([downloadableSQL], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `finsight_query_${Date.now()}.sql`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="my-4 relative group">
      <Accordion type="single" collapsible defaultValue={defaultOpen ? "sql-query" : undefined} className="w-full">
        <AccordionItem value="sql-query" className="border rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <div className="flex items-center justify-between pr-2">
            <AccordionTrigger className="flex-1 px-4 py-3 hover:no-underline">
              <div className="flex items-center gap-3 text-left">
                <div className="p-2 rounded-lg bg-blue-100">
                  <Database className="h-4 w-4 text-blue-600" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-gray-900">SQL Query</div>
                  <div className="text-xs text-gray-600 mt-0.5">
                    {artifact.database || 'PostgreSQL'} • Click to {defaultOpen ? 'collapse' : 'expand'}
                  </div>
                </div>
              </div>
            </AccordionTrigger>
            
            <div className="flex items-center gap-2 pr-2">
              {metadata?.confidence && (
                <Badge variant="outline" className="bg-white text-xs">
                  {Math.round(metadata.confidence * 100)}%
                </Badge>
              )}
              {onDismiss && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDismiss()
                  }}
                  className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          
          <AccordionContent className="px-4 pb-4">
            <div className="space-y-3">
              <div className="rounded-md overflow-hidden border border-gray-200 shadow-sm">
                <SyntaxHighlighter
                  language="sql"
                  style={oneDark}
                  customStyle={{
                    margin: 0,
                    borderRadius: 0,
                    fontSize: '0.813rem',
                    lineHeight: '1.5'
                  }}
                  showLineNumbers={true}
                  lineNumberStyle={{
                    minWidth: '2em',
                    paddingRight: '1em',
                    color: '#64748b',
                    userSelect: 'none'
                  }}
                >
                  {formattedSQL}
                </SyntaxHighlighter>
              </div>
              
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-3 text-xs text-gray-600">
                  {artifact.recordCount !== undefined && (
                    <Badge variant="secondary" className="text-xs">
                      {artifact.recordCount.toLocaleString()} rows
                    </Badge>
                  )}
                  {artifact.executedAt && (
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(artifact.executedAt).toLocaleString()}</span>
                    </div>
                  )}
                  {metadata?.generated_at && !artifact.executedAt && (
                    <div className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      <span>{new Date(metadata.generated_at).toLocaleString()}</span>
                    </div>
                  )}
                </div>
                
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    className="gap-2 h-8 text-xs"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy SQL
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDownload}
                    className="gap-2 h-8 text-xs"
                  >
                    <Download className="h-3 w-3" />
                    Download .sql
                  </Button>
                </div>
              </div>

              {artifact.executionPlan && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-medium text-gray-700 hover:text-gray-900 flex items-center gap-1">
                    <span>📊 View Execution Plan</span>
                  </summary>
                  <pre className="mt-2 text-xs bg-gray-900 text-gray-100 p-3 rounded-md overflow-x-auto">
                    {artifact.executionPlan}
                  </pre>
                </details>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
