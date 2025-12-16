'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Download,
  Copy,
  CheckCircle2,
  TrendingUp,
  Database,
  Building2,
  Lightbulb,
  Target,
  FileText,
  Loader2,
  X,
  BarChart3
} from 'lucide-react'
import { toast } from 'sonner'
import { ComprehensiveDeepDive, DeepDiveSection } from '@/lib/services/deep-dive-comprehensive-generator'
import { PivotValidationCard } from '@/components/insights/PivotValidationCard'
import ReactMarkdown from 'react-markdown'

interface DeepDiveModalProps {
  open: boolean
  onClose: () => void
  insightId: number
  insightTitle: string
  baselineAmount: number
}

export function DeepDiveModal({ open, onClose, insightId, insightTitle, baselineAmount }: DeepDiveModalProps) {
  const [deepDiveData, setDeepDiveData] = useState<ComprehensiveDeepDive | null>(null)
  const [validationPivots, setValidationPivots] = useState<any[] | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Load deep dive data and validation pivots when modal opens
  const loadDeepDive = async () => {
    if (deepDiveData) return // Already loaded

    setIsLoading(true)
    setError(null)

    try {
      // Load deep dive (which now includes validation pivots from database)
      const deepDiveResponse = await fetch(`/api/insights/${insightId}/generate-deep-dive`)
      
      if (!deepDiveResponse.ok) {
        throw new Error('Failed to generate deep dive content')
      }

      const responseData = await deepDiveResponse.json()
      
      // Extract validation pivots from response (if included)
      if (responseData.validationPivots) {
        setValidationPivots(responseData.validationPivots)
      }
      
      // Set deep dive data (without validationPivots field to avoid duplication)
      const { validationPivots: _, ...deepDive } = responseData
      setDeepDiveData(deepDive)
    } catch (err: any) {
      console.error('[DeepDiveModal] Error loading deep dive:', err)
      setError(err.message || 'Failed to load deep dive content')
      toast.error('Failed to load deep dive content')
    } finally {
      setIsLoading(false)
    }
  }

  // Load data when modal opens
  if (open && !deepDiveData && !isLoading && !error) {
    loadDeepDive()
  }

  // Copy section to clipboard
  const copySection = (section: DeepDiveSection) => {
    const content = Array.isArray(section.content)
      ? section.content.join('\n')
      : section.content

    const text = `## ${section.heading}\n\n${content}`
    navigator.clipboard.writeText(text)
    toast.success(`Copied "${section.heading}" to clipboard`)
  }

  // Copy entire deep dive to clipboard
  const copyAll = () => {
    if (!deepDiveData) return

    const sections = Object.values(deepDiveData.sections)
    const text = sections.map(section => {
      const content = Array.isArray(section.content)
        ? section.content.join('\n')
        : section.content
      return `## ${section.heading}\n\n${content}\n\n`
    }).join('')

    const fullText = `# ${deepDiveData.title}\n\n${text}`
    navigator.clipboard.writeText(fullText)
    toast.success('Copied entire deep dive to clipboard')
  }

  // Download as PDF
  const downloadPDF = () => {
    window.open(`/api/insights/${insightId}/download-pdf`, '_blank')
    toast.success('PDF download started')
  }

  // Render section content
  const renderSectionContent = (section: DeepDiveSection) => {
    if (section.type === 'bullets' && Array.isArray(section.content)) {
      return (
        <ul className="space-y-2">
          {section.content.map((bullet, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-emerald-500 mt-1">•</span>
              <span className="flex-1">
                <ReactMarkdown
                  components={{
                    strong: ({ children }) => <strong className="font-semibold text-gray-900">{children}</strong>,
                    p: ({ children }) => <span>{children}</span>
                  }}
                >
                  {bullet}
                </ReactMarkdown>
              </span>
            </li>
          ))}
        </ul>
      )
    }

    return (
      <div className="prose prose-sm max-w-none">
        <ReactMarkdown
          components={{
            strong: ({ children }) => <strong className="font-semibold text-gray-900">{children}</strong>,
            p: ({ children }) => <p className="text-gray-700 leading-relaxed">{children}</p>
          }}
        >
          {String(section.content)}
        </ReactMarkdown>
      </div>
    )
  }

  // Section icons
  const sectionIcons: Record<string, any> = {
    'Executive Summary': Target,
    'Business Context': FileText,
    'Financial Impact': TrendingUp,
    'Data Foundation': Database,
    'HFM Hierarchy Context': Building2,
    'Baseline Methodology': FileText,
    'Key Findings': CheckCircle2,
    'Recommended Actions': Lightbulb,
    'Evidence & Traceability': FileText
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-w-5xl max-h-[90vh] p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <DialogTitle className="text-2xl font-semibold text-gray-900 mb-2">
                Deep Dive Analysis
              </DialogTitle>
              <DialogDescription className="text-base text-gray-600">
                {insightTitle}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              {deepDiveData && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={copyAll}
                    className="gap-2"
                  >
                    <Copy className="h-4 w-4" />
                    Copy All
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadPDF}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" />
                    PDF Report
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-8 w-8 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 px-6 py-6 max-h-[calc(90vh-140px)]">
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mb-4" />
              <p className="text-gray-600">Generating comprehensive deep dive analysis...</p>
              <p className="text-sm text-gray-500 mt-2">This may take a few moments</p>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="text-red-600 mb-4">Failed to load deep dive content</div>
              <p className="text-sm text-gray-600 mb-4">{error}</p>
              <Button onClick={loadDeepDive} variant="outline">
                Try Again
              </Button>
            </div>
          )}

          {deepDiveData && (
            <div className="space-y-6">
              {Object.entries(deepDiveData.sections).map(([key, section]) => {
                const Icon = sectionIcons[section.heading] || FileText
                
                return (
                  <Card key={key} className="border-gray-200">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3 flex-1">
                          <div className="p-2 rounded-lg bg-emerald-50">
                            <Icon className="h-5 w-5 text-emerald-600" />
                          </div>
                          <CardTitle className="text-lg font-semibold text-gray-900">
                            {section.heading}
                          </CardTitle>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copySection(section)}
                          className="gap-2 text-gray-600 hover:text-gray-900"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      {renderSectionContent(section)}
                    </CardContent>
                  </Card>
                )
              })}

              {/* Validation Pivots Section */}
              {validationPivots && validationPivots.length > 0 && (
                <Card className="border-gray-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-emerald-50">
                        <BarChart3 className="h-5 w-5 text-emerald-600" />
                      </div>
                      <CardTitle className="text-lg font-semibold text-gray-900">
                        Baseline Validation Pivots
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-sm text-gray-600 mb-4">
                      CFO-grade validation: Two independent pivot analyses that cross-validate the baseline calculation from filtered evidence transactions
                    </p>
                    <div className="grid grid-cols-1 gap-4">
                      {validationPivots.map((pivot, idx) => (
                        <PivotValidationCard
                          key={idx}
                          title={pivot.title}
                          purpose={pivot.purpose}
                          data={pivot.data}
                          chartType={pivot.chartType}
                          baselineAmount={baselineAmount}
                        />
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              <div className="flex items-center justify-between pt-4 border-t">
                <div className="text-sm text-gray-500">
                  Generated: {new Date(deepDiveData.generatedAt).toLocaleString()}
                </div>
                <div className="flex gap-2">
                  <Button onClick={copyAll} variant="outline" className="gap-2">
                    <Copy className="h-4 w-4" />
                    Copy All Sections
                  </Button>
                  <Button onClick={downloadPDF} className="gap-2">
                    <Download className="h-4 w-4" />
                    Download PDF Report
                  </Button>
                </div>
              </div>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
