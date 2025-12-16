'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SuggestionPillsProps {
  suggestions: string[]
  onSelect: (suggestion: string) => void
  className?: string
}

export function SuggestionPills({
  suggestions,
  onSelect,
  className
}: SuggestionPillsProps) {
  if (!suggestions || suggestions.length === 0) {
    return null
  }

  const displayedSuggestions = suggestions.slice(0, 5)

  return (
    <div className={cn('mt-4 mb-2', className)}>
      <div className="flex items-center gap-2 mb-3">
        <Lightbulb className="h-3.5 w-3.5 text-gray-600" />
        <span className="text-xs font-medium text-gray-700">
          Suggested follow-ups
        </span>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent">
        {displayedSuggestions.map((suggestion, index) => (
          <Button
            key={index}
            variant="outline"
            size="sm"
            onClick={() => onSelect(suggestion)}
            className={cn(
              'text-xs h-auto py-2 px-3 rounded-full',
              'border border-gray-300 bg-white text-gray-700',
              'hover:bg-gray-50 hover:border-gray-400 hover:shadow-sm',
              'transition-all duration-150',
              'whitespace-nowrap flex-shrink-0'
            )}
          >
            {suggestion}
          </Button>
        ))}
      </div>
    </div>
  )
}
