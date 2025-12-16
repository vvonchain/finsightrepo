'use client'

import React, { useState, useMemo } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { InsightCard } from '@/components/insights/InsightCard'
import { InsightDetailModal } from '@/components/insights/InsightDetailModal'
import { Insight, InsightCategory, ConfidenceLevel } from '@/lib/types/insights'
import { Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'

interface InsightsClientProps {
  initialInsights: Insight[]
}

const categoryLabels: Record<InsightCategory, string> = {
  cost_optimization: 'Cost Optimization',
  risk_indicators: 'Risk Indicators',
  trend_anomaly: 'Trend Anomalies',
  efficiency_metrics: 'Efficiency Metrics',
  strategic_recommendations: 'Strategic Recommendations',
}

const categories: Array<'all' | InsightCategory> = [
  'all',
  'cost_optimization',
  'risk_indicators',
  'trend_anomaly',
  'efficiency_metrics',
  'strategic_recommendations',
]

const confidenceLevels: Array<'all' | ConfidenceLevel> = ['all', 'high', 'medium', 'low']

export function InsightsClient({ initialInsights }: InsightsClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | InsightCategory>('all')
  const [selectedConfidence, setSelectedConfidence] = useState<'all' | ConfidenceLevel>('all')
  const [selectedInsight, setSelectedInsight] = useState<Insight | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  const filteredInsights = useMemo(() => {
    return initialInsights.filter((insight) => {
      const matchesCategory = selectedCategory === 'all' || insight.category === selectedCategory
      const matchesConfidence = selectedConfidence === 'all' || insight.confidence === selectedConfidence
      return matchesCategory && matchesConfidence
    })
  }, [initialInsights, selectedCategory, selectedConfidence])

  const handleCardClick = (insight: Insight) => {
    setSelectedInsight(insight)
    setIsModalOpen(true)
  }

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setSelectedInsight(null)
  }

  return (
    <>
      <Card className="p-6 shadow-lg border-0">
        <div className="space-y-4">
          <div>
            <label className="text-sm font-semibold text-gray-700 mb-3 block">
              Filter by Category
            </label>
            <div className="flex flex-wrap gap-2 overflow-x-auto pb-2">
              {categories.map((category) => (
                <Button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  variant={selectedCategory === category ? 'default' : 'outline'}
                  size="sm"
                  className={cn(
                    'whitespace-nowrap transition-all',
                    selectedCategory === category &&
                      'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                  )}
                >
                  {category === 'all' ? 'All Categories' : categoryLabels[category]}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-sm font-semibold text-gray-700 mb-3 block">
              Filter by Confidence
            </label>
            <div className="flex gap-2">
              {confidenceLevels.map((confidence) => (
                <Button
                  key={confidence}
                  onClick={() => setSelectedConfidence(confidence)}
                  variant={selectedConfidence === confidence ? 'default' : 'outline'}
                  size="sm"
                  className={cn(
                    'capitalize transition-all',
                    selectedConfidence === confidence &&
                      'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                  )}
                >
                  {confidence === 'all' ? 'All Levels' : confidence}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {filteredInsights.length === 0 ? (
        <Card className="p-16 shadow-lg border-0">
          <div className="flex flex-col items-center justify-center text-center space-y-4">
            <div className="p-6 bg-gray-100 rounded-full">
              <Lightbulb className="w-16 h-16 text-gray-400" />
            </div>
            <h3 className="text-2xl font-semibold text-gray-900">No insights found</h3>
            <p className="text-gray-600 max-w-md">
              Try adjusting your filters to see more insights
            </p>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredInsights.map((insight) => (
            <InsightCard
              key={insight.id}
              insight={insight}
              onClick={() => handleCardClick(insight)}
            />
          ))}
        </div>
      )}

      <InsightDetailModal
        insight={selectedInsight}
        isOpen={isModalOpen}
        onClose={handleCloseModal}
      />
    </>
  )
}
