'use client'

import React from 'react'
import { Badge } from '@/components/ui/badge'
import { LucideIcon } from 'lucide-react'

interface ExampleQueryPillProps {
  query: string
  icon?: LucideIcon
  onClick: () => void
}

export function ExampleQueryPill({ query, icon: Icon, onClick }: ExampleQueryPillProps) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-3 px-5 py-3 rounded-full border-2 border-gray-200 bg-white hover:border-blue-400 hover:shadow-lg transition-all duration-200 text-base text-gray-700 hover:text-gray-900 font-medium group"
    >
      {Icon && <Icon className="h-5 w-5 text-gray-500 group-hover:text-blue-600" />}
      <span className="text-lg">{query}</span>
    </button>
  )
}
