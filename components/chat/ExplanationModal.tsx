'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Loader2, Copy, Database, Calculator, X } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { toast } from 'sonner'

interface ExplanationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  type: 'data' | 'math'
  messageContent: string
  messageId: string
}

export function ExplanationModal({ 
  open, 
  onOpenChange, 
  type, 
  messageContent, 
  messageId 
}: ExplanationModalProps) {
  const [explanation, setExplanation] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  // UX FIX: Clear previous state immediately when modal opens and load new explanation
  useEffect(() => {
    if (open) {
      // Clear previous state immediately when modal opens
      setExplanation('')
      setError(null)
      setIsLoading(true)  // Show loading immediately
      
      // Then load new explanation
      loadExplanation()
    }
  }, [messageId, type, open])
  
  const loadExplanation = async () => {
    setIsLoading(true)
    setError(null)
    
    try {
      const endpoint = type === 'data' 
        ? '/api/chat/explain-data' 
        : '/api/chat/explain-math'
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messageId  // Only send messageId - API will fetch content server-side
        })
      })
      
      if (!response.ok) {
        throw new Error('Failed to generate explanation')
      }
      
      const data = await response.json()
      setExplanation(data.explanation || '')
    } catch (err) {
      console.error('[ExplanationModal] Error loading explanation:', err)
      setError('Failed to generate explanation. Please try again.')
      toast.error('Failed to generate explanation')
    } finally {
      setIsLoading(false)
    }
  }
  
  const copyToClipboard = () => {
    navigator.clipboard.writeText(explanation)
    toast.success('Explanation copied to clipboard')
  }
  
  const title = type === 'data' ? 'Data Sources Explained' : 'Math Breakdown'
  const description = type === 'data' 
    ? 'Understanding the data sources, schema, and assumptions behind this analysis'
    : 'Step-by-step breakdown of the calculations in simple terms'
  const Icon = type === 'data' ? Database : Calculator
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 flex-1">
              <div className="p-2 bg-emerald-50 rounded-lg">
                <Icon className="h-5 w-5 text-emerald-600" />
              </div>
              <div className="flex-1">
                <DialogTitle className="text-xl font-semibold text-gray-900 mb-1">
                  {title}
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600">
                  {description}
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {explanation && !isLoading && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={copyToClipboard}
                  className="gap-2"
                >
                  <Copy className="h-4 w-4" />
                  Copy
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="h-8 w-8 p-0"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogHeader>

        <ScrollArea className="flex-1 px-6 py-6 max-h-[calc(85vh-140px)]">
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mb-4" />
              <p className="text-gray-600 font-medium">Generating explanation...</p>
              <p className="text-sm text-gray-500 mt-2">This may take a few moments</p>
            </div>
          )}

          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="p-3 bg-red-50 rounded-full mb-4">
                <X className="h-6 w-6 text-red-600" />
              </div>
              <p className="text-gray-900 font-medium mb-2">Error Loading Explanation</p>
              <p className="text-sm text-gray-600 mb-4">{error}</p>
              <Button onClick={loadExplanation} variant="outline" size="sm">
                Try Again
              </Button>
            </div>
          )}

          {explanation && !isLoading && !error && (
            <div className="prose prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  p: ({ children }) => (
                    <p className="mb-3 last:mb-0 leading-relaxed text-[15px] text-gray-700">
                      {children}
                    </p>
                  ),
                  ul: ({ children }) => (
                    <ul className="list-disc list-outside ml-5 mb-4 space-y-2">
                      {children}
                    </ul>
                  ),
                  ol: ({ children }) => (
                    <ol className="list-decimal list-outside ml-5 mb-4 space-y-2">
                      {children}
                    </ol>
                  ),
                  li: ({ children }) => (
                    <li className="text-[15px] text-gray-700 leading-relaxed pl-1">
                      {children}
                    </li>
                  ),
                  strong: ({ children }) => (
                    <strong className="font-semibold text-gray-900">
                      {children}
                    </strong>
                  ),
                  h1: ({ children }) => (
                    <h1 className="text-xl font-semibold text-gray-900 mb-3 mt-6 first:mt-0">
                      {children}
                    </h1>
                  ),
                  h2: ({ children }) => (
                    <h2 className="text-lg font-semibold text-gray-900 mb-3 mt-5 first:mt-0">
                      {children}
                    </h2>
                  ),
                  h3: ({ children }) => (
                    <h3 className="text-base font-semibold text-gray-900 mb-2 mt-4 first:mt-0">
                      {children}
                    </h3>
                  ),
                  code: ({ inline, className, children, ...props }: any) => {
                    if (inline) {
                      return (
                        <code 
                          className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono text-gray-800" 
                          {...props}
                        >
                          {children}
                        </code>
                      )
                    }
                    return (
                      <code 
                        className="block bg-gray-50 p-4 rounded-lg text-sm font-mono text-gray-800 overflow-x-auto my-3" 
                        {...props}
                      >
                        {children}
                      </code>
                    )
                  },
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-4 border-emerald-200 pl-4 py-2 my-4 bg-emerald-50/50 text-gray-700 italic">
                      {children}
                    </blockquote>
                  ),
                  table: ({ children }) => (
                    <div className="overflow-x-auto my-4">
                      <table className="min-w-full divide-y divide-gray-200 border border-gray-200 rounded-lg">
                        {children}
                      </table>
                    </div>
                  ),
                  thead: ({ children }) => (
                    <thead className="bg-gray-50">
                      {children}
                    </thead>
                  ),
                  th: ({ children }) => (
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {children}
                    </th>
                  ),
                  td: ({ children }) => (
                    <td className="px-4 py-3 text-sm text-gray-700 border-t border-gray-200">
                      {children}
                    </td>
                  ),
                }}
              >
                {explanation}
              </ReactMarkdown>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
