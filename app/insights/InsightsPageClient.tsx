'use client'

import { Sidebar } from '@/components/ui/sidebar'
import { Lightbulb, TrendingUp, MessageSquare } from 'lucide-react'
import { InsightsTable } from '@/components/insights/InsightsTable'
import { Insight } from '@/lib/types/insights'
import { useMemo } from 'react'
import Link from 'next/link'

interface InsightsPageClientProps {
  insights: Insight[]
}

export function InsightsPageClient({ insights }: InsightsPageClientProps) {
  // Calculate portfolio totals - 1-year and 3-year savings ranges
  const portfolioTotals = useMemo(() => {
    const oneYearLower = insights.reduce((sum, insight) => {
      return sum + (parseFloat(insight.savings_lower_bound?.toString() || '0'))
    }, 0)
    
    const oneYearUpper = insights.reduce((sum, insight) => {
      return sum + (parseFloat(insight.savings_upper_bound?.toString() || '0'))
    }, 0)
    
    const threeYearLower = oneYearLower * 3
    const threeYearUpper = oneYearUpper * 3
    
    const totalBaseline = insights.reduce((sum, insight) => {
      return sum + (parseFloat(insight.annualized_baseline?.toString() || '0'))
    }, 0)
    
    return { oneYearLower, oneYearUpper, threeYearLower, threeYearUpper, totalBaseline }
  }, [insights])

  const formatCurrency = (amount: number) => {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    }
    return `$${(amount / 1000).toFixed(0)}K`
  }

  return (
    <Sidebar>
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-[1800px] mx-auto px-6 py-3">
          {/* Page Header with Portfolio Totals */}
          <div className="mb-6 space-y-2">
            <div className="flex items-center gap-3">
              <Lightbulb className="w-8 h-8 text-purple-600" />
              <h1 className="text-4xl font-bold text-gray-900">Insights Center</h1>
            </div>
            
            {/* Portfolio Savings Identified */}
            <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4 mt-2">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-5 h-5 text-green-600" />
                <span className="text-sm font-semibold text-green-800">Portfolio Savings Identified</span>
                <span className="text-xs text-gray-500 ml-2">({insights.length} opportunities)</span>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">1-Year Savings</div>
                  <div className="text-2xl font-bold text-green-600">
                    {formatCurrency(portfolioTotals.oneYearLower)} – {formatCurrency(portfolioTotals.oneYearUpper)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">3-Year Savings</div>
                  <div className="text-2xl font-bold text-emerald-600">
                    {formatCurrency(portfolioTotals.threeYearLower)} – {formatCurrency(portfolioTotals.threeYearUpper)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <InsightsTable insights={insights} />
          
          {/* Feedback Link */}
          <div className="mt-6 pt-4 border-t border-gray-200">
            <Link 
              href="/feedback" 
              className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
            >
              <MessageSquare className="w-4 h-4" />
              Send Feedback
            </Link>
          </div>
        </div>
      </div>
    </Sidebar>
  )
}
