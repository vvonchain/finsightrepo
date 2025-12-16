'use client'

import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { FileText, Database, Link as LinkIcon, TrendingUp } from 'lucide-react'
import { CitationEvent } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'

interface CitationListProps {
  citations: CitationEvent[]
  className?: string
}

export function CitationList({ citations, className }: CitationListProps) {
  if (citations.length === 0) return null

  const getConfidenceBadgeColor = (score: number) => {
    if (score >= 0.8) return 'bg-green-100 text-green-800 border-green-300'
    if (score >= 0.6) return 'bg-yellow-100 text-yellow-800 border-yellow-300'
    return 'bg-orange-100 text-orange-800 border-orange-300'
  }

  return (
    <Card className={cn('border-gray-200 bg-white', className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-gray-600" />
          <CardTitle className="text-xs font-semibold">Data Citations</CardTitle>
          <Badge variant="outline" className="bg-white text-[11px]">
            {citations.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {citations.map((citation, index) => (
            <TooltipProvider key={index}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-start gap-3 p-3 bg-white rounded-lg border border-gray-200 hover:border-gray-300 transition-colors cursor-default">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Database className="h-3.5 w-3.5 text-gray-600 flex-shrink-0" />
                        <span className="text-[11px] font-medium text-gray-900 truncate">
                          {citation.source}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-600 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">Record ID:</span>
                          <span className="font-mono">{citation.recordId}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">Field:</span>
                          <span className="italic">{citation.field}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1 items-end flex-shrink-0">
                      {citation.confidenceScore !== undefined && (
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[11px]',
                            getConfidenceBadgeColor(citation.confidenceScore)
                          )}
                        >
                          {Math.round(citation.confidenceScore * 100)}%
                        </Badge>
                      )}
                      <div className="flex items-center gap-1 text-[11px] text-gray-500">
                        <TrendingUp className="h-3 w-3" />
                        {Math.round(citation.relevanceScore * 100)}% relevance
                      </div>
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-sm">
                  <div className="space-y-2">
                    <div>
                      <p className="text-[11px] font-semibold mb-1">Value</p>
                      <p className="text-[11px] font-mono bg-gray-100 p-1 rounded">
                        {typeof citation.value === 'object'
                          ? JSON.stringify(citation.value)
                          : String(citation.value)}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <p className="font-semibold">Relevance</p>
                        <p>{Math.round(citation.relevanceScore * 100)}%</p>
                      </div>
                      {citation.confidenceScore !== undefined && (
                        <div>
                          <p className="font-semibold">Confidence</p>
                          <p>{Math.round(citation.confidenceScore * 100)}%</p>
                        </div>
                      )}
                    </div>
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
