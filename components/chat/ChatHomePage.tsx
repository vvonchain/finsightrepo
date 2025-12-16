'use client'

import React from 'react'
import { ExampleQueryPill } from './ExampleQueryPill'
import { 
  TrendingUp, 
  BarChart3, 
  Calendar,
  DollarSign,
  Sparkles,
  FileText,
  Users,
  Building2,
  Package,
  ArrowLeftRight
} from 'lucide-react'

interface ChatHomePageProps {
  onSelectQuery: (query: string) => void
}

const exampleQueries = [
  {
    query: 'What are the top cost savings opportunities?',
    icon: DollarSign
  },
  {
    query: 'Show top 10 suppliers by spend in 2024',
    icon: TrendingUp
  },
  {
    query: 'Show Professional Services spending by year',
    icon: BarChart3
  },
  {
    query: 'LEAsheville spending by cost group',
    icon: Building2
  },
  {
    query: 'Compare FY2023 vs FY2024 spending',
    icon: ArrowLeftRight
  },
  {
    query: 'Show quarterly spending trends',
    icon: Calendar
  },
  {
    query: 'How much did we spend in Manufacturing Overhead?',
    icon: Package
  },
  {
    query: 'Which suppliers serve LEAshevilleOther entity?',
    icon: Users
  },
  {
    query: 'Top 5 commodities by spend',
    icon: Sparkles
  },
  {
    query: 'Year over year spend comparison 2023 vs 2024',
    icon: FileText
  }
]

export function ChatHomePage({ onSelectQuery }: ChatHomePageProps) {
  return (
    <div className="flex-1 flex items-center justify-center bg-white">
      <div className="max-w-3xl mx-auto px-6 text-center space-y-8">
        {/* Hero Section */}
        <div className="space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gray-100 mb-2">
            <Sparkles className="h-7 w-7 text-gray-600" />
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900">
            Welcome to FinSight
          </h1>
          <p className="text-base text-gray-600 max-w-xl mx-auto">
            AI-Powered Manufacturing Overhead Analytics
          </p>
        </div>

        {/* Example Queries - Compact Pills */}
        <div className="space-y-3">
          <p className="text-sm text-gray-500 font-medium">Try an example</p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {exampleQueries.map((example, index) => (
              <ExampleQueryPill
                key={index}
                query={example.query}
                icon={example.icon}
                onClick={() => onSelectQuery(example.query)}
              />
            ))}
          </div>
        </div>

        {/* Help Text */}
        <p className="text-sm text-gray-500 pt-4">
          Or ask your own question below
        </p>
      </div>
    </div>
  )
}
