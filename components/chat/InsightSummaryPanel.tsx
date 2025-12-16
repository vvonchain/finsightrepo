'use client'

/**
 * Insight Summary Panel
 * Displays structured insight summary in side panel (no evidence or page links)
 * Includes personalized exploratory queries
 */

import { useChatStore } from '@/lib/stores/chat-store'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { X, TrendingUp, DollarSign, Calendar, Building2, Info } from 'lucide-react'

export function InsightSummaryPanel() {
  const insightSummary = useChatStore((state) => state.insightSummary)
  const personalizedFollowUps = useChatStore((state) => state.personalizedFollowUps)
  const setInsightSummary = useChatStore((state) => state.setInsightSummary)
  const setPersonalizedFollowUps = useChatStore((state) => state.setPersonalizedFollowUps)
  const setInput = useChatStore((state) => state.setInput)
  const setPersona = useChatStore((state) => state.setPersona)
  const setActiveInsightId = useChatStore((state) => state.setActiveInsightId)
  
  if (!insightSummary) return null
  
  const handleClose = () => {
    setInsightSummary(null)
    setPersonalizedFollowUps([])
    setActiveInsightId(null)
    setPersona('pro')
  }
  
  const handleQueryClick = (query: string) => {
    setInput(query)
    // Focus will happen automatically when input is set
  }
  
  const formatCurrency = (value: number) => {
    if (value >= 1000000) {
      return `$${(value / 1000000).toFixed(1)}M`
    }
    return `$${Math.round(value / 1000)}K`
  }
  
  return (
    <div className="fixed right-0 top-0 h-full w-96 bg-background border-l shadow-lg z-50 overflow-y-auto">
      <div className="sticky top-0 bg-background border-b px-4 py-3 flex items-center justify-between">
        <h2 className="font-semibold text-lg">Insight Summary</h2>
        <Button variant="ghost" size="sm" onClick={handleClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      
      <div className="p-4 space-y-4">
        {/* Header */}
        <div>
          <Badge variant="outline" className="mb-2">
            {insightSummary.category}
          </Badge>
          <h3 className="text-xl font-bold mb-2">
            {insightSummary.title}
          </h3>
          <p className="text-sm text-muted-foreground">
            {insightSummary.description}
          </p>
        </div>
        
        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-3">
            <div className="flex items-start gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Baseline</p>
                <p className="text-lg font-semibold">
                  {formatCurrency(insightSummary.baseline)}
                </p>
              </div>
            </div>
          </Card>
          
          <Card className="p-3">
            <div className="flex items-start gap-2">
              <TrendingUp className="h-4 w-4 text-green-500 mt-0.5" />
              <div>
                <p className="text-xs text-muted-foreground">Annual Savings</p>
                <p className="text-lg font-semibold text-green-600">
                  {insightSummary.savingsRange?.annual || 'N/A'}
                </p>
              </div>
            </div>
          </Card>
        </div>
        
        {/* 3-Year Projection */}
        <Card className="p-3 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">3-Year Potential</span>
            <span className="text-lg font-bold text-green-700 dark:text-green-400">
              {insightSummary.savingsRange?.threeYear || 'N/A'}
            </span>
          </div>
        </Card>
        
        {/* Metadata */}
        <div className="space-y-2 text-sm">
          {insightSummary.timePeriodYears && insightSummary.timePeriodYears.length > 0 && (
            <div className="flex items-start gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">Fiscal Years</p>
                <p className="text-muted-foreground">
                  {insightSummary.timePeriodYears.join(', ')}
                </p>
              </div>
            </div>
          )}
          
          {insightSummary.hfmEntities && insightSummary.hfmEntities.length > 0 && (
            <div className="flex items-start gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">HFM Entities</p>
                <p className="text-muted-foreground">
                  {insightSummary.hfmEntities.join(', ')}
                </p>
              </div>
            </div>
          )}
          
          {insightSummary.confidence && (
            <div className="flex items-start gap-2">
              <Info className="h-4 w-4 text-muted-foreground mt-0.5" />
              <div>
                <p className="font-medium">Confidence</p>
                <p className="text-muted-foreground">{insightSummary.confidence}%</p>
              </div>
            </div>
          )}
        </div>
        
        <Separator />
        
        {/* Key Findings */}
        {insightSummary.keyFindings && insightSummary.keyFindings.length > 0 && (
          <div>
            <h4 className="font-semibold mb-2">Key Findings</h4>
            <ul className="space-y-1.5 text-sm">
              {insightSummary.keyFindings.map((finding: string, idx: number) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-muted-foreground mt-0.5">•</span>
                  <span>{finding}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        
        {/* Recommendations */}
        {insightSummary.recommendations && insightSummary.recommendations.length > 0 && (
          <div>
            <h4 className="font-semibold mb-2">Recommendations</h4>
            <ol className="space-y-2 text-sm">
              {insightSummary.recommendations.slice(0, 5).map((rec: string, idx: number) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-medium text-muted-foreground">{idx + 1}.</span>
                  <span>{rec}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        
        <Separator />
        
        {/* Personalized Exploratory Queries */}
        {personalizedFollowUps.length > 0 && (
          <div>
            <h4 className="font-semibold mb-3">Explore This Insight</h4>
            <div className="space-y-2">
              {personalizedFollowUps.map((query, idx) => (
                <Button
                  key={idx}
                  variant="outline"
                  size="sm"
                  className="w-full text-left justify-start h-auto py-2 px-3 whitespace-normal"
                  onClick={() => handleQueryClick(query)}
                >
                  <span className="text-xs">{query}</span>
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
