'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, Brain, Clock, Database, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ThinkingStep {
  step: number
  phase: string
  description: string
  reasoning?: string
  data?: {
    recordCount?: number
    dataSource?: string
    confidence?: number
    executionTime?: number
  }
}

interface ThinkingTraceSummaryProps {
  thinkingSteps: ThinkingStep[]
  executionTime?: number
  className?: string
}

export function ThinkingTraceSummary({ thinkingSteps, executionTime, className = '' }: ThinkingTraceSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  if (!thinkingSteps || thinkingSteps.length === 0) {
    return null
  }

  // Get summary stats
  const totalSteps = thinkingSteps.length
  const totalRecords = thinkingSteps.reduce((sum, step) => sum + (step.data?.recordCount || 0), 0)
  const avgConfidence = thinkingSteps
    .filter(s => s.data?.confidence)
    .reduce((sum, s, _, arr) => sum + (s.data?.confidence || 0) / arr.length, 0)

  return (
    <div className={`border border-gray-200 rounded-lg bg-gradient-to-r from-gray-50 to-white ${className}`}>
      {/* Collapsed Header */}
      <Button
        variant="ghost"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between p-3 hover:bg-gray-100 rounded-lg"
      >
        <div className="flex items-center gap-2">
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-gray-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-gray-500" />
          )}
          <Brain className="h-4 w-4 text-purple-600" />
          <span className="text-sm font-medium text-gray-700">
            AI Analysis Process
          </span>
        </div>
        
        <div className="flex items-center gap-4 text-xs text-gray-500">
          <div className="flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3" />
            <span>{totalSteps} steps</span>
          </div>
          {totalRecords > 0 && (
            <div className="flex items-center gap-1">
              <Database className="h-3 w-3" />
              <span>{totalRecords.toLocaleString()} records</span>
            </div>
          )}
          {executionTime && (
            <div className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>{(executionTime / 1000).toFixed(1)}s</span>
            </div>
          )}
        </div>
      </Button>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="border-t border-gray-200 p-4 space-y-3">
          {thinkingSteps.map((step, index) => (
            <div key={index} className="flex gap-3">
              {/* Step number */}
              <div className="flex-shrink-0 w-6 h-6 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-semibold">
                {step.step || index + 1}
              </div>

              {/* Step content */}
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-gray-900">
                    {step.phase}
                  </span>
                  {step.data?.confidence && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                      {(step.data.confidence * 100).toFixed(0)}% confidence
                    </span>
                  )}
                </div>

                <p className="text-xs text-gray-600 mb-1">{step.description}</p>

                {step.reasoning && (
                  <p className="text-xs text-gray-500 italic">{step.reasoning}</p>
                )}

                {/* Data metrics */}
                {step.data && (step.data.recordCount || step.data.executionTime) && (
                  <div className="flex gap-3 mt-2 text-xs text-gray-500">
                    {step.data.recordCount !== undefined && (
                      <span>📊 {step.data.recordCount.toLocaleString()} records</span>
                    )}
                    {step.data.executionTime && (
                      <span>⏱️ {step.data.executionTime}ms</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Summary footer */}
          {avgConfidence > 0 && (
            <div className="pt-3 border-t border-gray-200 text-xs text-gray-600">
              <strong>Analysis Quality:</strong> {(avgConfidence * 100).toFixed(0)}% average confidence
            </div>
          )}
        </div>
      )}
    </div>
  )
}
