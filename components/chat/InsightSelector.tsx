'use client'

import React, { useState, useEffect, startTransition } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Lightbulb, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn, cleanInsightTitle } from '@/lib/utils'

interface InsightContext {
  id: number
  title: string
  category: string
  executive_summary: string
  chat_summary?: string
  savings_amount?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
}

interface InsightSelectorProps {
  onInsightSelected: (contextPrompt: string, insightData: InsightContext) => void
  className?: string
}

export function InsightSelector({ onInsightSelected, className }: InsightSelectorProps) {
  const [insights, setInsights] = useState<InsightContext[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedInsightId, setSelectedInsightId] = useState<string>('')
  const { toast } = useToast()

  useEffect(() => {
    loadInsights()
  }, [])

  const loadInsights = async () => {
    try {
      setLoading(true)
      // Fetch all non-archived insights (approved, under_review, draft)
      const response = await fetch('/api/insights')
      if (!response.ok) {
        throw new Error('Failed to fetch insights')
      }
      const data = await response.json()
      setInsights(Array.isArray(data) ? data : [])
    } catch (error) {
      console.error('[InsightSelector] Failed to load insights:', error)
      toast({
        title: 'Error',
        description: 'Failed to load insights',
        variant: 'destructive'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInsightChange = (value: string) => {
    // Immediately update the selection to show visual feedback
    setSelectedInsightId(value)
    
    if (!value) return

    const insightId = parseInt(value)
    const insight = insights.find(i => i.id === insightId)
    
    if (!insight) {
      toast({
        title: 'Error',
        description: 'Insight not found',
        variant: 'destructive'
      })
      return
    }

    // Use startTransition to defer non-urgent updates and keep UI responsive
    startTransition(() => {
      try {
        // Create prefill prompt with LaTeX-safe dollar signs (deferred to not block UI)
        const savingsText = insight.savings_lower_bound && insight.savings_upper_bound
          ? `\\$${(insight.savings_lower_bound / 1000).toFixed(0)}K - \\$${(insight.savings_upper_bound / 1000).toFixed(0)}K`
          : insight.savings_amount
          ? `\\$${(insight.savings_amount / 1000).toFixed(0)}K`
          : 'TBD'

        // Use chat_summary if available (LaTeX-safe), fallback to executive_summary
        const summaryText = insight.chat_summary || insight.executive_summary
        
        const prefillPrompt = `Insight #${insight.id}: ${cleanInsightTitle(insight.title)}

**Category**: ${insight.category}
**Estimated Savings**: ${savingsText}

${summaryText}

I'd like to explore: `

        console.log(`[InsightSelector] Selected insight #${insight.id}: "${cleanInsightTitle(insight.title)}"`)
        
        // Call the callback with BOTH the prefill prompt AND the insight data
        onInsightSelected(prefillPrompt, insight)
        
        toast({
          title: 'Insight loaded',
          description: `Prefilled chat with context for "${cleanInsightTitle(insight.title)}"`,
        })
        
        // Reset selection for next use
        setTimeout(() => setSelectedInsightId(''), 100)
      } catch (error) {
        console.error('[InsightSelector] Failed to load insight context:', error)
        toast({
          title: 'Error',
          description: 'Failed to load insight context',
          variant: 'destructive'
        })
      }
    })
  }

  if (loading) {
    return (
      <div className={cn('space-y-2', className)}>
        <Label className="text-sm font-medium text-gray-700 flex items-center gap-2">
          <Lightbulb className="h-4 w-4" />
          Explore Insight
        </Label>
        <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading insights...
        </div>
      </div>
    )
  }

  if (insights.length === 0) {
    return null
  }

  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor="insight-selector" className="text-sm font-medium text-gray-700 flex items-center gap-2">
        <Lightbulb className="h-4 w-4 text-amber-600" />
        Explore Insight
      </Label>
      <Select value={selectedInsightId} onValueChange={handleInsightChange}>
        <SelectTrigger 
          id="insight-selector" 
          className="w-full bg-white border-gray-200 hover:border-gray-300 transition-colors"
        >
          <SelectValue placeholder="Select an insight to explore..." />
        </SelectTrigger>
        <SelectContent className="max-h-[400px]">
          {insights.map((insight) => (
            <SelectItem 
              key={insight.id} 
              value={insight.id.toString()}
              className="cursor-pointer"
            >
              <div className="flex flex-col">
                <span className="font-medium">#{insight.id} - {cleanInsightTitle(insight.title)}</span>
                <span className="text-xs text-gray-500">{insight.category}</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-gray-500">
        Select an insight to prefill the chat with its context
      </p>
    </div>
  )
}
