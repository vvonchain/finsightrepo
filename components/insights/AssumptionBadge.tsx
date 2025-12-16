'use client'

import React from 'react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { AlertCircle, Calculator, Calendar, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AssumptionType } from '@/lib/types/assumptions'

interface AssumptionBadgeProps {
  text: string
  type?: AssumptionType
  onClick?: () => void
  className?: string
  showTooltip?: boolean
}

const ASSUMPTION_CONFIG = {
  baseline: {
    icon: AlertCircle,
    color: 'bg-blue-100 text-blue-800 hover:bg-blue-200',
    label: 'Baseline',
    iconColor: 'text-blue-600'
  },
  calculation: {
    icon: Calculator,
    color: 'bg-purple-100 text-purple-800 hover:bg-purple-200',
    label: 'Calculation',
    iconColor: 'text-purple-600'
  },
  temporal: {
    icon: Calendar,
    color: 'bg-orange-100 text-orange-800 hover:bg-orange-200',
    label: 'Temporal',
    iconColor: 'text-orange-600'
  },
  general: {
    icon: Lightbulb,
    color: 'bg-gray-100 text-gray-800 hover:bg-gray-200',
    label: 'General',
    iconColor: 'text-gray-600'
  }
}

export function AssumptionBadge({ 
  text, 
  type = 'general', 
  onClick, 
  className,
  showTooltip = true 
}: AssumptionBadgeProps) {
  const config = ASSUMPTION_CONFIG[type]
  const Icon = config.icon

  const badge = (
    <Badge
      variant="secondary"
      className={cn(
        'flex items-center gap-1.5 px-2 py-1 text-xs font-medium transition-colors',
        config.color,
        onClick && 'cursor-pointer',
        className
      )}
      onClick={onClick}
    >
      <Icon className={cn('h-3 w-3', config.iconColor)} />
      <span>{config.label}</span>
    </Badge>
  )

  if (!showTooltip || !text) {
    return badge
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          {badge}
        </TooltipTrigger>
        <TooltipContent 
          className="max-w-sm p-3"
          side="bottom"
        >
          <p className="text-xs leading-relaxed">{text}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

export function getAssumptionTypeIcon(type: AssumptionType) {
  return ASSUMPTION_CONFIG[type].icon
}

export function getAssumptionTypeColor(type: AssumptionType) {
  return ASSUMPTION_CONFIG[type].color
}
