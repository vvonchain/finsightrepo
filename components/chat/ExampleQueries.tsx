'use client'

import React from 'react'
import { cn } from '@/lib/utils'
import { SAMPLE_QUERIES } from '@/lib/config/sample-queries'
import { Badge } from '@/components/ui/badge'

interface ExampleQueriesProps {
  onQueryClick: (query: string) => void
  className?: string
}

const categoryColors: Record<string, { bg: string; text: string; border: string }> = {
  'Entity Analysis': { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  'Commodity Analysis': { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  'Supplier Analysis': { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  'Manufacturing Overhead': { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  'Service Overhead': { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  'Cost Group Analysis': { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  'FIM Account Analysis': { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  'Temporal Analysis': { bg: 'bg-cyan-50', text: 'text-cyan-700', border: 'border-cyan-200' },
  'Quarterly Trends': { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' },
  'Insight Exploration': { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200' },
  'Cost Savings': { bg: 'bg-green-50', text: 'text-green-700', border: 'border-green-200' },
}

const defaultColors = { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200' }

export function ExampleQueries({ onQueryClick, className }: ExampleQueriesProps) {
  return (
    <div className={cn('w-full max-w-5xl mx-auto px-4 py-6', className)}>
      <div className="text-center mb-5">
        <h2 className="text-lg font-medium text-gray-800">Try a sample query</h2>
      </div>

      <div className="flex flex-wrap justify-center gap-2.5">
        {SAMPLE_QUERIES.map((item, index) => {
          const colors = categoryColors[item.category] || defaultColors
          
          return (
            <button
              key={index}
              onClick={() => onQueryClick(item.query)}
              className={cn(
                'group inline-flex items-center gap-2 px-3 py-2 rounded-full',
                'bg-white border border-gray-200 shadow-sm',
                'hover:border-gray-300 hover:shadow-md hover:bg-gray-50',
                'transition-all duration-150 ease-out',
                'focus:outline-none focus:ring-2 focus:ring-purple-400 focus:ring-offset-1',
                'active:scale-[0.98]'
              )}
            >
              <Badge 
                variant="secondary" 
                className={cn(
                  'text-[10px] font-medium px-2 py-0.5 rounded-full border',
                  colors.bg, colors.text, colors.border,
                  'transition-colors'
                )}
              >
                {item.category.replace(' Analysis', '').replace(' Overhead', '')}
              </Badge>
              <span className="text-base text-gray-700 group-hover:text-gray-900 whitespace-nowrap font-medium">
                {item.query}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
