'use client'

import React from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { CategoryBadge, getCategoryIcon } from './CategoryBadge'
import { ConfidenceBadge } from './ConfidenceBadge'
import { Insight } from '@/lib/types/insights'
import { cn } from '@/lib/utils'

interface InsightCardProps {
  insight: Insight
  onClick: () => void
  className?: string
}

export function InsightCard({ insight, onClick, className }: InsightCardProps) {
  const CategoryIcon = getCategoryIcon(insight.category)

  const truncateSummary = (text: string, maxLength: number = 120) => {
    if (text.length <= maxLength) return text
    return text.slice(0, maxLength).trim() + '...'
  }

  return (
    <Card
      className={cn(
        'cursor-pointer transition-all hover:shadow-lg hover:border-primary/50 hover:-translate-y-1',
        className
      )}
      onClick={onClick}
    >
      <CardHeader>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-muted">
              <CategoryIcon className="w-5 h-5" />
            </div>
            <CategoryBadge category={insight.category} showIcon={false} />
          </div>
          <ConfidenceBadge confidence={insight.confidence} />
        </div>
        <CardTitle className="text-lg leading-tight">{insight.title}</CardTitle>
        <CardDescription className="text-sm mt-2">
          {truncateSummary(insight.summary || '')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div className="text-sm">
            <span className="text-muted-foreground">Impact: </span>
            <span className="font-medium">{insight.impact}</span>
          </div>
          <span className="text-xs text-muted-foreground">Click to view details →</span>
        </div>
      </CardContent>
    </Card>
  )
}
