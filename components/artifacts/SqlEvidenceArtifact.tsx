'use client'

import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/cjs/styles/prism'
import { 
  Copy, 
  Check, 
  Database, 
  Clock, 
  ChevronDown, 
  ChevronUp, 
  X,
  Table as TableIcon,
  Rows,
  Download
} from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import type { SqlEvidence } from '@/lib/types/pipeline-types'
import { formatSQL, createSQLFileContent } from '@/lib/utils/sql-formatter'

interface SqlEvidenceArtifactProps {
  evidence: SqlEvidence
  className?: string
  defaultExpanded?: boolean
  onClose?: () => void
  filters?: {
    commodity?: string
    supplier?: string
    hfmEntity?: string
    costGroup?: string
    fiscalYears?: number[]
    location?: string
  }
}

export function SqlEvidenceArtifact({ 
  evidence, 
  className,
  defaultExpanded = false,
  onClose,
  filters
}: SqlEvidenceArtifactProps) {
  const [copied, setCopied] = useState(false)
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)

  // Use the professional SQL formatter with parameter interpolation
  const formattedDisplaySql = useMemo(() => {
    const sql = evidence.formattedSql || evidence.sql
    return formatSQL(sql, {
      addComments: false,
      addDocumentation: false,
      includeContext: filters
    })
  }, [evidence.formattedSql, evidence.sql, filters])

  // Generate downloadable SQL with full documentation
  const downloadableSql = useMemo(() => {
    const sql = evidence.formattedSql || evidence.sql
    return createSQLFileContent(sql, filters)
  }, [evidence.formattedSql, evidence.sql, filters])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(formattedDisplaySql)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleDownload = () => {
    const blob = new Blob([downloadableSql], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `finsight_evidence_${Date.now()}.sql`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
      <Card className={cn(
        'w-full border-slate-200/60 bg-gradient-to-r from-slate-50 to-slate-100/50 shadow-sm',
        className
      )}>
        <CollapsibleTrigger asChild>
          <CardHeader className="pb-2 cursor-pointer hover:bg-slate-100/50 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-blue-600" />
                <CardTitle className="text-sm font-medium">SQL Evidence</CardTitle>
                {evidence.executionTimeMs && (
                  <Badge variant="outline" className="text-xs bg-white/80 gap-1">
                    <Clock className="h-3 w-3" />
                    {evidence.executionTimeMs}ms
                  </Badge>
                )}
                {evidence.rowsReturned !== undefined && (
                  <Badge variant="outline" className="text-xs bg-white/80 gap-1">
                    <Rows className="h-3 w-3" />
                    {evidence.rowsReturned} rows
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1">
                {onClose && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      onClose()
                    }}
                    className="h-6 w-6 p-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4 text-gray-500" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-gray-500" />
                )}
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          <CardContent className="pt-0 space-y-3">
            {evidence.tablesTouched && evidence.tablesTouched.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-500">Tables:</span>
                {evidence.tablesTouched.map((table, i) => (
                  <Badge key={i} variant="secondary" className="text-xs gap-1">
                    <TableIcon className="h-3 w-3" />
                    {table}
                  </Badge>
                ))}
              </div>
            )}
            
            <div className="relative">
              <div className="absolute right-2 top-2 z-10 flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCopy}
                  className="h-7 px-2 bg-gray-700/80 hover:bg-gray-600 text-gray-200"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 mr-1" />
                      <span className="text-xs">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 mr-1" />
                      <span className="text-xs">Copy</span>
                    </>
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDownload}
                  className="h-7 px-2 bg-gray-700/80 hover:bg-gray-600 text-gray-200"
                >
                  <Download className="h-3 w-3 mr-1" />
                  <span className="text-xs">.sql</span>
                </Button>
              </div>
              
              <div className="rounded-md overflow-hidden border border-gray-200">
                <SyntaxHighlighter
                  language="sql"
                  style={oneDark}
                  customStyle={{
                    margin: 0,
                    borderRadius: 0,
                    fontSize: '0.75rem',
                    padding: '0.75rem',
                    maxHeight: '300px',
                    overflow: 'auto'
                  }}
                  wrapLines={true}
                  showLineNumbers={true}
                  lineNumberStyle={{
                    minWidth: '2em',
                    paddingRight: '1em',
                    color: '#64748b',
                    userSelect: 'none'
                  }}
                >
                  {formattedDisplaySql}
                </SyntaxHighlighter>
              </div>
            </div>
            
            {evidence.params && evidence.params.length > 0 && (
              <details className="text-xs">
                <summary className="cursor-pointer text-gray-500 hover:text-gray-700">
                  Parameters ({evidence.params.length})
                </summary>
                <pre className="mt-2 text-xs bg-gray-100 p-2 rounded-md overflow-x-auto">
                  {JSON.stringify(evidence.params, null, 2)}
                </pre>
              </details>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  )
}
