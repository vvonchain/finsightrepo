'use client'

import { useState, useEffect } from 'react'
import { 
  Lightbulb, 
  ChevronDown,
  Loader2,
  ExternalLink,
  Table2
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { cleanInsightTitle } from '@/lib/utils'
import Link from 'next/link'

interface InsightContext {
  id: number
  title: string
  category: string
  executive_summary: string
  savings_amount?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  review_status?: string
  structured_summary?: any
}

interface InsightsDropdownProps {
  onInsightSelected?: (contextPrompt: string, insightData: any) => void
}

export function InsightsDropdown({ onInsightSelected }: InsightsDropdownProps) {
  const [insights, setInsights] = useState<InsightContext[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadInsights()
  }, [])

  const loadInsights = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/insights')
      if (!response.ok) throw new Error('Failed to fetch insights')
      const result = await response.json()
      const insightsList = result.data || result.insights || (Array.isArray(result) ? result : [])
      setInsights(insightsList.slice(0, 10))
    } catch (error) {
      console.error('Failed to load insights:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleInsightClick = async (insight: InsightContext) => {
    if (!onInsightSelected) return

    const savingsText = insight.savings_lower_bound && insight.savings_upper_bound
      ? `$${(insight.savings_lower_bound / 1000).toFixed(0)}K - $${(insight.savings_upper_bound / 1000).toFixed(0)}K`
      : insight.savings_amount
      ? `$${(insight.savings_amount / 1000).toFixed(0)}K`
      : 'TBD'

    try {
      const summaryRes = await fetch(`/api/insights/${insight.id}/structured-summary`)
      
      let structuredSummary = null
      
      if (summaryRes.ok) {
        const summaryData = await summaryRes.json()
        structuredSummary = summaryData.success ? summaryData.summary : null
      }
      
      let prefillPrompt = `## Deep Dive: Insight #${insight.id}

**${cleanInsightTitle(insight.title)}**

**Category**: ${insight.category}
**Estimated Savings**: ${savingsText}

### Executive Summary
${insight.executive_summary}
`

      if (structuredSummary?.keyFindings && structuredSummary.keyFindings.length > 0) {
        prefillPrompt += `\n### Key Findings\n`
        structuredSummary.keyFindings.slice(0, 4).forEach((finding: string, idx: number) => {
          prefillPrompt += `${idx + 1}. ${finding}\n`
        })
      }

      if (structuredSummary?.strategicRecommendations && structuredSummary.strategicRecommendations.length > 0) {
        prefillPrompt += `\n### Strategic Recommendations\n`
        structuredSummary.strategicRecommendations.slice(0, 3).forEach((rec: any, idx: number) => {
          const recText = typeof rec === 'string' ? rec : rec.recommendation || rec.title || String(rec)
          prefillPrompt += `${idx + 1}. ${recText}\n`
        })
      }

      if (structuredSummary?.exploratoryQuestions && structuredSummary.exploratoryQuestions.length > 0) {
        prefillPrompt += `\n### Suggested Deep Dive Questions\n`
        structuredSummary.exploratoryQuestions.slice(0, 3).forEach((q: string) => {
          prefillPrompt += `- ${q}\n`
        })
      }

      prefillPrompt += `\n---\n*Ready for deep dive. Ask any question about this insight.*`
      
      const enrichedInsight = {
        ...insight,
        structured_summary: structuredSummary,
        isStructuredSummary: !!structuredSummary
      }

      onInsightSelected(prefillPrompt, enrichedInsight)
    } catch (error) {
      console.error('Failed to fetch insight details:', error)
      const fallbackPrompt = `Insight #${insight.id}: ${cleanInsightTitle(insight.title)}

**Category**: ${insight.category}
**Estimated Savings**: ${savingsText}

${insight.executive_summary}

I'd like to explore this insight further.`

      onInsightSelected(fallbackPrompt, insight)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 h-9">
          <Lightbulb className="w-4 h-4 text-amber-500" />
          Explore Insights
          <ChevronDown className="w-3 h-3" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80 max-h-[400px] overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : insights.length === 0 ? (
          <div className="text-center py-6 text-sm text-gray-500">
            No insights available
          </div>
        ) : (
          <>
            {insights.map((insight) => (
              <DropdownMenuItem 
                key={insight.id}
                onClick={() => handleInsightClick(insight)}
                className="flex flex-col items-start gap-1.5 py-3 cursor-pointer hover:bg-blue-50"
              >
                <div className="flex items-center gap-2 w-full">
                  <Lightbulb className="h-4 w-4 text-amber-500 flex-shrink-0" />
                  <span className="font-medium text-sm text-gray-900 line-clamp-1 flex-1">
                    #{insight.id} {cleanInsightTitle(insight.title)}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="text-xs px-1.5 py-0 h-5 bg-blue-50 text-blue-700 border-blue-200">
                    {insight.category}
                  </Badge>
                  {insight.review_status === 'approved' && (
                    <Badge variant="outline" className="text-xs px-1.5 py-0 h-5 bg-green-50 text-green-700 border-green-200">
                      Approved
                    </Badge>
                  )}
                  <span className="text-xs text-gray-400 flex items-center gap-1">
                    <Table2 className="h-3 w-3" />
                    Deep dive available
                  </span>
                </div>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/insights" className="flex items-center gap-2 text-blue-600">
                <ExternalLink className="w-4 h-4" />
                View All Insights
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
