'use client'

import React, { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Badge } from '@/components/ui/badge'
import { 
  Plus, 
  ChevronLeft,
  ChevronRight, 
  Lightbulb,
  Loader2,
  Sparkles
} from 'lucide-react'
import { cn, cleanInsightTitle } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

interface InsightContext {
  id: number
  title: string
  category: string
  executive_summary: string
  savings_amount?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  review_status?: string
  annualized_baseline?: number
  transaction_count?: number
  time_period_years?: number[] | string  // API may return as JSON string
  baseline_time_period?: string
}

interface ChatHistorySidebarProps {
  isCollapsed: boolean
  onToggle: () => void
  onNewChat: () => void
  onExampleClick: (query: string) => void
  onInsightSelected?: (contextPrompt: string, insightData: InsightContext) => void
  currentConversationId?: string
}

export function ChatHistorySidebar({
  isCollapsed,
  onToggle,
  onNewChat,
  onExampleClick,
  onInsightSelected,
  currentConversationId
}: ChatHistorySidebarProps) {
  const [insights, setInsights] = useState<InsightContext[]>([])
  const [loading, setLoading] = useState(true)
  const { toast } = useToast()

  useEffect(() => {
    loadInsights()
  }, [])

  const loadInsights = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/insights')
      if (!response.ok) {
        throw new Error('Failed to fetch insights')
      }
      const data = await response.json()
      setInsights(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('Failed to load insights:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleInsightClick = async (insight: InsightContext) => {
    if (!onInsightSelected) return

    // Fetch pre-generated structured summary for instant display
    try {
      const response = await fetch(`/api/insights/${insight.id}/structured-summary`)
      if (!response.ok) {
        throw new Error('Failed to fetch structured summary')
      }
      
      const result = await response.json()
      
      if (result.success && result.summary) {
        const summary = result.summary
        
        // Build formatted response from structured summary
        const formattedResponse = `## ${summary.title}

**Category:** ${summary.category?.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) || 'Cost Optimization'}
**Savings Opportunity:** ${summary.businessContext?.savingsRange || 'N/A'}
**Baseline Spend:** ${summary.businessContext?.baseline || 'N/A'}
**Confidence:** ${summary.businessContext?.confidence || 85}%

### Business Context
${summary.businessContext?.description || ''}

### Key Findings
${(summary.keyFindings || []).map((f: string, i: number) => `${i + 1}. ${f}`).join('\n')}

### Strategic Recommendations
${(summary.recommendations || []).map((r: string, i: number) => `${i + 1}. ${r}`).join('\n')}

---

**Explore further:**
${(summary.exploratoryQuestions || []).map((q: string) => `• ${q}`).join('\n')}`
        
        // Update chat store
        const { useChatStore } = await import('@/lib/stores/chat-store')
        const store = useChatStore.getState()
        
        store.setActiveInsightId(insight.id)
        store.setPersona('pro') // Always use unified Explore mode
        
        console.log(`[ChatHistorySidebar] Loaded structured summary for insight #${insight.id}`)
        
        // Pass the formatted response to the chat
        onInsightSelected(formattedResponse, {
          ...insight,
          isStructuredSummary: true
        } as InsightContext & { isStructuredSummary: boolean })
        
        toast({
          title: 'Insight Loaded',
          description: `Displaying pre-generated summary for "${cleanInsightTitle(insight.title)}"`,
        })
      }
    } catch (error) {
      console.error('[ChatHistorySidebar] Failed to load structured summary:', error)
      
      toast({
        title: 'Loading Failed',
        description: 'Unable to load insight summary. Please try again.',
        variant: 'destructive'
      })
    }
  }

  if (isCollapsed) {
    return (
      <div className="w-12 border-r bg-gray-50 flex flex-col items-center py-4 gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className="h-8 w-8 p-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onNewChat}
          className="h-8 w-8 p-0"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="w-64 border-r bg-gray-50 flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b bg-white flex items-center justify-between">
        <h2 className="text-sm font-semibold">Insights Center</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className="h-6 w-6 p-0"
        >
          <ChevronLeft className="h-3 w-3" />
        </Button>
      </div>

      {/* New Chat Button */}
      <div className="p-3 border-b bg-white">
        <Button
          onClick={onNewChat}
          className="w-full gap-2 h-9 bg-blue-600 hover:bg-blue-700 text-white"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {/* Insights Center */}
        <div className="p-3">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            <h3 className="text-xs font-semibold text-gray-700">Explore Insights</h3>
          </div>
          
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-gray-500 py-4 justify-center">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-xs">Loading insights...</span>
            </div>
          ) : insights.length === 0 ? (
            <div className="text-xs text-gray-500 text-center py-4">
              No insights available
            </div>
          ) : (
            <div className="space-y-1.5">
              {insights.map((insight) => (
                <button
                  key={insight.id}
                  onClick={() => handleInsightClick(insight)}
                  className="w-full flex flex-col gap-1 px-3 py-2.5 rounded-lg text-left hover:bg-emerald-50 hover:shadow-sm transition-all group border border-transparent hover:border-emerald-200"
                >
                  <div className="flex items-center gap-2">
                    <Lightbulb className="h-3.5 w-3.5 text-gray-400 group-hover:text-emerald-600 flex-shrink-0 transition-colors" />
                    <span className="text-xs font-semibold text-gray-900 group-hover:text-emerald-900 transition-colors line-clamp-2">
                      #{insight.id} {cleanInsightTitle(insight.title)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 ml-5">
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200">
                      {insight.category}
                    </Badge>
                    {insight.review_status === 'approved' && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-emerald-50 text-emerald-700 border-emerald-200">
                        Approved
                      </Badge>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
