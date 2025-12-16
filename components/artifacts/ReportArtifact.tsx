'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  FileText,
  ChevronDown,
  ChevronUp,
  Download,
  Printer,
  Share2,
  TrendingUp,
  TrendingDown,
  Lightbulb,
  Target,
  AlertTriangle,
  CheckCircle,
  DollarSign,
  Clock,
} from 'lucide-react'
import { Separator } from '@/components/ui/separator'

interface ReportArtifactProps {
  artifact: {
    reportType: 'executive' | 'detailed' | 'debug'
    title: string
    content: string
    sections?: {
      id: string
      title: string
      content: string
      icon?: string
    }[]
    kpis?: {
      label: string
      value: string
      trend?: 'up' | 'down' | 'neutral'
      change?: string
    }[]
  }
  metadata?: {
    generated_at: string
    confidence?: number
    persona?: string
  }
}

const getSectionIcon = (iconName?: string) => {
  switch (iconName?.toLowerCase()) {
    case 'lightbulb':
    case 'insight':
      return <Lightbulb className="h-5 w-5 text-amber-600" />
    case 'target':
    case 'summary':
      return <Target className="h-5 w-5 text-blue-600" />
    case 'trending':
    case 'findings':
      return <TrendingUp className="h-5 w-5 text-green-600" />
    case 'alert':
    case 'risk':
      return <AlertTriangle className="h-5 w-5 text-orange-600" />
    case 'check':
    case 'recommendation':
      return <CheckCircle className="h-5 w-5 text-purple-600" />
    case 'dollar':
    case 'financial':
      return <DollarSign className="h-5 w-5 text-emerald-600" />
    default:
      return <FileText className="h-5 w-5 text-gray-600" />
  }
}

const getReportIcon = (reportType: string) => {
  switch (reportType) {
    case 'executive':
      return <Target className="h-5 w-5 text-blue-600" />
    case 'detailed':
      return <FileText className="h-5 w-5 text-green-600" />
    case 'debug':
      return <AlertTriangle className="h-5 w-5 text-orange-600" />
    default:
      return <FileText className="h-5 w-5 text-gray-600" />
  }
}

const getReportTitle = (reportType: string) => {
  switch (reportType) {
    case 'executive':
      return 'Executive Report'
    case 'detailed':
      return 'Detailed Analysis'
    case 'debug':
      return 'Debug Report'
    default:
      return 'Report'
  }
}

export function ReportArtifact({ artifact, metadata }: ReportArtifactProps) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set())

  const toggleSection = (sectionId: string) => {
    setExpandedSections(prev => {
      const next = new Set(prev)
      if (next.has(sectionId)) {
        next.delete(sectionId)
      } else {
        next.add(sectionId)
      }
      return next
    })
  }

  const handlePrint = () => {
    window.print()
  }

  const handleDownload = () => {
    const element = document.createElement('a')
    const file = new Blob([artifact.content], { type: 'text/markdown' })
    element.href = URL.createObjectURL(file)
    element.download = `${artifact.title.replace(/\s+/g, '_')}.md`
    document.body.appendChild(element)
    element.click()
    document.body.removeChild(element)
  }

  return (
    <Card className="w-full border-blue-200 bg-gradient-to-br from-blue-50/50 to-white print:shadow-none print:border-0">
      <CardHeader className="pb-3 print:pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {getReportIcon(artifact.reportType)}
            <div>
              <CardTitle className="text-lg font-semibold text-gray-900">
                {artifact.title || getReportTitle(artifact.reportType)}
              </CardTitle>
              {metadata?.generated_at && (
                <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(metadata.generated_at).toLocaleString()}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            {metadata?.confidence && (
              <Badge variant="outline" className="bg-white">
                {Math.round(metadata.confidence * 100)}% confidence
              </Badge>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={handlePrint}
              className="gap-2"
            >
              <Printer className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDownload}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCollapsed(!isCollapsed)}
            >
              {isCollapsed ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      {!isCollapsed && (
        <CardContent className="space-y-4 print:space-y-2">
          {/* KPI Cards */}
          {artifact.kpis && artifact.kpis.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 print:mb-2">
              {artifact.kpis.map((kpi, idx) => (
                <Card key={idx} className="border-gray-200 bg-white shadow-sm">
                  <CardContent className="p-3">
                    <p className="text-xs text-gray-500 mb-1">{kpi.label}</p>
                    <div className="flex items-baseline gap-2">
                      <p className="text-xl font-bold text-gray-900">{kpi.value}</p>
                      {kpi.trend && (
                        <span className={`flex items-center text-xs ${
                          kpi.trend === 'up' ? 'text-green-600' : 
                          kpi.trend === 'down' ? 'text-red-600' : 
                          'text-gray-500'
                        }`}>
                          {kpi.trend === 'up' && <TrendingUp className="h-3 w-3" />}
                          {kpi.trend === 'down' && <TrendingDown className="h-3 w-3" />}
                          {kpi.change}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Sections */}
          {artifact.sections && artifact.sections.length > 0 ? (
            <div className="space-y-3">
              {artifact.sections.map((section) => {
                const isExpanded = expandedSections.has(section.id)
                return (
                  <Card key={section.id} className="border-gray-200 bg-white shadow-sm">
                    <CardHeader 
                      className="pb-2 cursor-pointer hover:bg-gray-50 transition-colors print:cursor-default print:hover:bg-white"
                      onClick={() => toggleSection(section.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {getSectionIcon(section.icon)}
                          <h3 className="text-sm font-semibold text-gray-900">
                            {section.title}
                          </h3>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 print:hidden"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </CardHeader>
                    {(isExpanded || artifact.reportType === 'executive') && (
                      <CardContent className="pt-2">
                        <div className="prose prose-sm max-w-none">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed text-gray-700">{children}</p>,
                              ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>,
                              ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>,
                              li: ({ children }) => <li className="text-gray-700">{children}</li>,
                              strong: ({ children }) => <strong className="font-bold text-gray-900">{children}</strong>,
                              h3: ({ children }) => <h3 className="text-base font-semibold text-gray-900 mt-3 mb-2">{children}</h3>,
                              h4: ({ children }) => <h4 className="text-sm font-semibold text-gray-800 mt-2 mb-1">{children}</h4>,
                              blockquote: ({ children }) => (
                                <blockquote className="border-l-4 border-blue-400 pl-3 py-1 my-2 bg-blue-50 text-gray-700 italic">
                                  {children}
                                </blockquote>
                              ),
                              code: ({ inline, children }: any) => {
                                return inline ? (
                                  <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono text-gray-800">
                                    {children}
                                  </code>
                                ) : (
                                  <code className="block bg-gray-900 text-gray-100 p-3 rounded text-sm font-mono overflow-x-auto">
                                    {children}
                                  </code>
                                )
                              },
                            }}
                          >
                            {section.content}
                          </ReactMarkdown>
                        </div>
                      </CardContent>
                    )}
                  </Card>
                )
              })}
            </div>
          ) : (
            /* Full content without sections */
            <div className="prose prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => <p className="mb-3 last:mb-0 leading-relaxed text-gray-700">{children}</p>,
                  ul: ({ children }) => <ul className="list-disc list-inside mb-3 space-y-1">{children}</ul>,
                  ol: ({ children }) => <ol className="list-decimal list-inside mb-3 space-y-1">{children}</ol>,
                  li: ({ children }) => <li className="text-gray-700">{children}</li>,
                  strong: ({ children }) => <strong className="font-bold text-gray-900">{children}</strong>,
                  h1: ({ children }) => <h1 className="text-2xl font-bold text-gray-900 mt-4 mb-3">{children}</h1>,
                  h2: ({ children }) => <h2 className="text-xl font-semibold text-gray-900 mt-4 mb-2">{children}</h2>,
                  h3: ({ children }) => <h3 className="text-lg font-semibold text-gray-900 mt-3 mb-2">{children}</h3>,
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-4 border-blue-400 pl-4 py-2 my-3 bg-blue-50 text-gray-700 italic">
                      {children}
                    </blockquote>
                  ),
                  code: ({ inline, children }: any) => {
                    return inline ? (
                      <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono text-gray-800">
                        {children}
                      </code>
                    ) : (
                      <code className="block bg-gray-900 text-gray-100 p-4 rounded text-sm font-mono overflow-x-auto">
                        {children}
                      </code>
                    )
                  },
                  hr: () => (
                    <div className="my-6">
                      <div className="h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent"></div>
                    </div>
                  ),
                }}
              >
                {artifact.content}
              </ReactMarkdown>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
