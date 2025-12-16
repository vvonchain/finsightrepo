'use client'

import React from 'react'
import { Brain, Database, Sparkles, CheckCircle, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type ProcessingStage = 'analyzing' | 'retrieving' | 'generating' | 'complete'

interface ProcessingStatusProps {
  stage: ProcessingStage
  message?: string
  className?: string
}

const STAGE_CONFIG = {
  analyzing: {
    icon: Brain,
    label: 'Analyzing',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    defaultMessage: 'Understanding your query...'
  },
  retrieving: {
    icon: Database,
    label: 'Retrieving Data',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    defaultMessage: 'Querying database...'
  },
  generating: {
    icon: Sparkles,
    label: 'Generating Response',
    color: 'text-amber-600',
    bgColor: 'bg-amber-50',
    defaultMessage: 'Creating insights...'
  },
  complete: {
    icon: CheckCircle,
    label: 'Complete',
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-50',
    defaultMessage: 'Analysis complete'
  }
} as const

export function ProcessingStatus({ stage, message, className }: ProcessingStatusProps) {
  const config = STAGE_CONFIG[stage]
  const Icon = config.icon
  const displayMessage = message || config.defaultMessage

  return (
    <div className={cn(
      'inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all',
      config.bgColor,
      config.color,
      className
    )}>
      {stage === 'complete' ? (
        <Icon className="h-4 w-4" />
      ) : (
        <Loader2 className="h-4 w-4 animate-spin" />
      )}
      <span>{config.label}</span>
      {message && (
        <span className="text-xs opacity-75">• {displayMessage}</span>
      )}
    </div>
  )
}
