'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Sparkles, Target, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SuggestedQuestionsArtifactProps {
  questions: string[]
  title?: string
  category?: 'strategic' | 'analytical'
  onQuestionClick: (question: string) => void
}

export function SuggestedQuestionsArtifact({
  questions,
  title,
  category,
  onQuestionClick
}: SuggestedQuestionsArtifactProps) {
  if (!questions || questions.length === 0) {
    return null
  }

  const getIcon = () => {
    switch (category) {
      case 'strategic':
        return Target
      case 'analytical':
        return Sparkles
      default:
        return Lightbulb
    }
  }

  const getTheme = () => {
    switch (category) {
      case 'strategic':
        return {
          containerBg: 'bg-orange-50 dark:bg-orange-950/20',
          borderColor: 'border-orange-200 dark:border-orange-800',
          iconColor: 'text-orange-600 dark:text-orange-400',
          titleColor: 'text-orange-900 dark:text-orange-200',
          buttonBase: 'border-orange-300 dark:border-orange-700 bg-white dark:bg-orange-900/20 text-orange-800 dark:text-orange-200',
          buttonHover: 'hover:bg-orange-100 dark:hover:bg-orange-900/40 hover:border-orange-400 dark:hover:border-orange-600 hover:shadow-sm hover:scale-[1.02]'
        }
      case 'analytical':
        return {
          containerBg: 'bg-blue-50 dark:bg-blue-950/20',
          borderColor: 'border-blue-200 dark:border-blue-800',
          iconColor: 'text-blue-600 dark:text-blue-400',
          titleColor: 'text-blue-900 dark:text-blue-200',
          buttonBase: 'border-blue-300 dark:border-blue-700 bg-white dark:bg-blue-900/20 text-blue-800 dark:text-blue-200',
          buttonHover: 'hover:bg-blue-100 dark:hover:bg-blue-900/40 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-sm hover:scale-[1.02]'
        }
      default:
        return {
          containerBg: 'bg-gray-50 dark:bg-gray-900/20',
          borderColor: 'border-gray-200 dark:border-gray-700',
          iconColor: 'text-gray-600 dark:text-gray-400',
          titleColor: 'text-gray-900 dark:text-gray-200',
          buttonBase: 'border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800/20 text-gray-800 dark:text-gray-200',
          buttonHover: 'hover:bg-gray-100 dark:hover:bg-gray-800/40 hover:border-gray-400 dark:hover:border-gray-500 hover:shadow-sm hover:scale-[1.02]'
        }
    }
  }

  const Icon = getIcon()
  const theme = getTheme()
  const displayTitle = title || 'Suggested Questions'

  return (
    <div className={cn('my-4 p-4 rounded-lg border', theme.containerBg, theme.borderColor)}>
      <div className="flex items-center gap-2 mb-3">
        <Icon className={cn('w-4 h-4', theme.iconColor)} />
        <h4 className={cn('font-medium text-sm', theme.titleColor)}>
          {displayTitle}
        </h4>
      </div>
      <div className="flex flex-wrap gap-2">
        {questions.map((question, index) => (
          <Button
            key={index}
            variant="outline"
            size="sm"
            onClick={() => onQuestionClick(question)}
            className={cn(
              'text-xs h-auto py-2 px-3 rounded-full',
              theme.buttonBase,
              theme.buttonHover,
              'transition-all duration-200',
              'focus-visible:ring-2 focus-visible:ring-offset-2',
              category === 'strategic' && 'focus-visible:ring-orange-500',
              category === 'analytical' && 'focus-visible:ring-blue-500',
              !category && 'focus-visible:ring-gray-500',
              'active:scale-[0.98]'
            )}
            aria-label={`Ask: ${question}`}
          >
            {question}
          </Button>
        ))}
      </div>
    </div>
  )
}
