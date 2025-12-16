import React from 'react'
import { Badge } from '@/components/ui/badge'
import { Check, Minus, HelpCircle } from 'lucide-react'
import { ConfidenceLevel } from '@/lib/types/insights'
import { cn } from '@/lib/utils'

interface ConfidenceBadgeProps {
  confidence: ConfidenceLevel
  className?: string
}

export function ConfidenceBadge({ confidence, className }: ConfidenceBadgeProps) {
  const getConfidenceConfig = () => {
    switch (confidence) {
      case 'high':
        return {
          label: 'High Confidence',
          icon: Check,
          className: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800'
        }
      case 'medium':
        return {
          label: 'Medium Confidence',
          icon: Minus,
          className: 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400 dark:border-yellow-800'
        }
      case 'low':
        return {
          label: 'Low Confidence',
          icon: HelpCircle,
          className: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-900/20 dark:text-gray-400 dark:border-gray-800'
        }
    }
  }

  const config = getConfidenceConfig()
  const Icon = config.icon

  return (
    <Badge variant="outline" className={cn(config.className, className)}>
      <Icon className="w-3 h-3" />
      {config.label}
    </Badge>
  )
}
