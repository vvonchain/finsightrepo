'use client'

import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Lightbulb, Sparkles, TrendingUp, X, LogOut } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/format'

export interface DeepDiveData {
  insightId: number
  title: string
  category: string
  savingsAmount: number
  summary: string
  questions: string[]
}

interface DeepDiveBannerProps {
  data: DeepDiveData
  onQuestionClick: (question: string) => void
  onDismiss: () => void
  onExitInsightMode?: () => void
  setPersona?: (persona: 'pro' | 'insight') => void
}

export function DeepDiveBanner({ data, onQuestionClick, onDismiss, onExitInsightMode, setPersona }: DeepDiveBannerProps) {
  
  const handleQuestionClick = (question: string) => {
    // Always use unified Explore mode (pro)
    if (setPersona) {
      setPersona('pro')
    }
    // Call the original handler
    onQuestionClick(question)
  }
  
  const handleExitInsightMode = () => {
    // Call the exit handler if provided
    if (onExitInsightMode) {
      onExitInsightMode()
    }
    // Also call dismiss to hide the banner
    onDismiss()
  }
  
  return (
    <Card className="bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 border-blue-200 shadow-lg mb-6 overflow-hidden">
      <div className="relative">
        {/* Dismiss button */}
        <button
          onClick={onDismiss}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/50 transition-colors z-10"
          aria-label="Dismiss banner (context remains active)"
          title="Hide banner (you'll stay in insight mode)"
        >
          <X className="h-4 w-4 text-gray-600" />
        </button>

        {/* Header */}
        <div className="p-5 pb-4 border-b border-blue-200/50">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-blue-600 rounded-lg">
              <Lightbulb className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <h3 className="text-lg font-semibold text-gray-900 line-clamp-1">
                  Deep Dive: {data.title}
                </h3>
                <Badge variant="secondary" className="bg-blue-600 text-white text-xs px-2 py-0.5">
                  Insight #{data.insightId}
                </Badge>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Badge variant="outline" className="bg-white/50 border-blue-300 text-blue-700">
                  {data.category}
                </Badge>
                <div className="flex items-center gap-1.5 text-green-700 font-medium">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{formatCurrency(data.savingsAmount)} opportunity</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="p-5 pb-4 bg-white/40">
          <div className="flex items-start gap-2 mb-3">
            <Sparkles className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm leading-relaxed text-gray-800">
              {data.summary}
            </p>
          </div>
        </div>

        {/* Follow-up Questions */}
        <div className="p-5 pt-4 bg-white/60">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
              Ask me about:
            </h4>
            {onExitInsightMode && (
              <Button
                onClick={handleExitInsightMode}
                variant="ghost"
                size="sm"
                className="h-7 text-xs text-gray-600 hover:text-red-600 hover:bg-red-50 gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                Exit Insight Mode
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {data.questions.map((question, index) => (
              <Button
                key={index}
                onClick={() => handleQuestionClick(question)}
                variant="outline"
                size="sm"
                className="text-xs bg-white hover:bg-blue-50 border-blue-200 text-gray-700 hover:text-blue-700 hover:border-blue-400 transition-all duration-200 shadow-sm hover:shadow-md"
              >
                <span className="line-clamp-2 text-left">{question}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  )
}
