'use client'

import React from 'react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface InlineCitationProps {
  sourceId: string
  sourceTitle: string
  onClick?: () => void
  className?: string
}

export function InlineCitation({
  sourceId,
  sourceTitle,
  onClick,
  className
}: InlineCitationProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <sup
            onClick={onClick}
            className={cn(
              'inline-flex items-center justify-center min-w-[1.25rem] h-4 px-1',
              'text-[10px] font-semibold',
              'bg-blue-100 text-blue-700 border border-blue-300',
              'rounded',
              'cursor-pointer hover:bg-blue-200 hover:border-blue-400',
              'transition-colors duration-150',
              'ml-0.5',
              className
            )}
          >
            [{sourceId}]
          </sup>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <p className="text-xs font-medium">{sourceTitle}</p>
          {onClick && (
            <p className="text-[10px] text-gray-400 mt-1">Click to view source</p>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
