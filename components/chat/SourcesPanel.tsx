'use client'

import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Database, FileText, TrendingUp, ExternalLink, File } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface Source {
  id: string
  title: string
  type: 'table' | 'query' | 'insight' | 'document' | 'evidence'
  content?: string
  url?: string
}

interface SourcesPanelProps {
  sources: Source[]
  className?: string
}

export function SourcesPanel({ sources, className }: SourcesPanelProps) {
  if (!sources || sources.length === 0) {
    return null
  }

  const getSourceIcon = (type: Source['type']) => {
    switch (type) {
      case 'table':
        return <Database className="h-4 w-4 text-blue-600" />
      case 'query':
        return <FileText className="h-4 w-4 text-green-600" />
      case 'insight':
        return <TrendingUp className="h-4 w-4 text-purple-600" />
      case 'document':
        return <File className="h-4 w-4 text-orange-600" />
      case 'evidence':
        return <Database className="h-4 w-4 text-indigo-600" />
      default:
        return <FileText className="h-4 w-4 text-gray-600" />
    }
  }

  const getTypeBadgeColor = (type: Source['type']) => {
    switch (type) {
      case 'table':
        return 'bg-blue-100 text-blue-700 border-blue-300'
      case 'query':
        return 'bg-green-100 text-green-700 border-green-300'
      case 'insight':
        return 'bg-purple-100 text-purple-700 border-purple-300'
      case 'document':
        return 'bg-orange-100 text-orange-700 border-orange-300'
      case 'evidence':
        return 'bg-indigo-100 text-indigo-700 border-indigo-300'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-300'
    }
  }

  return (
    <Card className={cn('border-gray-200 bg-white', className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-gray-600" />
          <CardTitle className="text-sm font-semibold text-gray-900">
            Sources
          </CardTitle>
          <Badge variant="outline" className="bg-white text-xs">
            {sources.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Accordion type="single" collapsible className="w-full">
          {sources.map((source, index) => (
            <AccordionItem
              key={source.id}
              value={source.id}
              className="border-b border-gray-200 last:border-b-0"
            >
              <AccordionTrigger className="hover:no-underline py-3">
                <div className="flex items-center gap-3 w-full">
                  <span className="flex items-center justify-center min-w-[1.5rem] h-6 px-2 text-xs font-semibold bg-gray-100 text-gray-700 rounded border border-gray-300">
                    {index + 1}
                  </span>
                  {getSourceIcon(source.type)}
                  <div className="flex-1 text-left">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-900 truncate">
                        {source.title}
                      </span>
                      <Badge
                        variant="outline"
                        className={cn('text-xs', getTypeBadgeColor(source.type))}
                      >
                        {source.type}
                      </Badge>
                    </div>
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="pt-2 pb-3 px-1">
                  {source.content && (
                    <div className="mb-3">
                      <p className="text-xs text-gray-700 leading-relaxed bg-gray-50 p-3 rounded border border-gray-200">
                        {source.content.length > 200
                          ? `${source.content.substring(0, 200)}...`
                          : source.content}
                      </p>
                    </div>
                  )}
                  {source.url && (
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      View source
                    </a>
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  )
}
