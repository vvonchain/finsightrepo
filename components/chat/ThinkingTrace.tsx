'use client'

import React, { useState } from 'react'
import { Brain, Database, CheckCircle, Sparkles, ChevronDown, ChevronRight } from 'lucide-react'
import { ThinkingEvent } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

interface ThinkingTraceProps {
  steps: ThinkingEvent[]
  className?: string
}

function extractKPIs(step: ThinkingEvent): {
  intent?: string
  recordCount?: number
  confidence?: number
  executionTime?: number
} {
  const content = step.content
  const data = step.data || {}
  
  const recordCountMatch = content.match(/Retrieved (\d+) records/i)
  const confidenceMatch = content.match(/confidence: (\d+)%/i)
  const executionTimeMatch = content.match(/Query time: (\d+)ms/i)
  
  return {
    intent: content.match(/intent as (\w+)/i)?.[1],
    recordCount: data.recordCount ?? (recordCountMatch?.[1] ? parseInt(recordCountMatch[1]) : undefined),
    confidence: confidenceMatch?.[1] ? parseInt(confidenceMatch[1]) : undefined,
    executionTime: executionTimeMatch?.[1] ? parseInt(executionTimeMatch[1]) : undefined,
  }
}

export function ThinkingTrace({ steps, className }: ThinkingTraceProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  
  const groupedSteps = steps.reduce((acc, step) => {
    if (!acc[step.phase]) {
      acc[step.phase] = []
    }
    acc[step.phase].push(step)
    return acc
  }, {} as Record<string, ThinkingEvent[]>)

  const analysisSteps = groupedSteps['ANALYSIS'] || []
  const retrievalSteps = groupedSteps['RETRIEVAL'] || []
  const verificationSteps = groupedSteps['VERIFICATION'] || []
  const generationSteps = groupedSteps['GENERATION'] || []

  const analysisKPIs = analysisSteps.length > 0 ? extractKPIs(analysisSteps[0]) : {}
  const retrievalKPIs = retrievalSteps.length > 0 ? extractKPIs(retrievalSteps[0]) : {}

  const stepList = [
    { phase: 'Planning', steps: analysisSteps, icon: Brain, color: 'text-blue-500' },
    { phase: 'Retrieval', steps: retrievalSteps, icon: Database, color: 'text-purple-500' },
    { phase: 'Verification', steps: verificationSteps, icon: CheckCircle, color: 'text-emerald-500' },
    { phase: 'Generation', steps: generationSteps, icon: Sparkles, color: 'text-amber-500' }
  ].filter(s => s.steps.length > 0)

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded} className={cn('mb-3', className)}>
      <div className="bg-gradient-to-r from-gray-50 to-gray-100/50 border border-gray-200/60 rounded-lg overflow-hidden">
        <CollapsibleTrigger className="w-full px-4 py-2.5 flex items-center gap-2 hover:bg-gray-100/50 transition-colors group">
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-gray-500 transition-transform group-hover:text-gray-700" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-gray-500 transition-transform group-hover:text-gray-700" />
          )}
          <div className="flex items-center gap-2 flex-1">
            <Brain className="h-3.5 w-3.5 text-gray-500" />
            <span className="text-xs font-medium text-gray-700">Thinking</span>
            <span className="text-xs text-gray-500">
              {analysisKPIs.intent && `· ${analysisKPIs.intent}`}
              {retrievalKPIs.recordCount && ` · ${retrievalKPIs.recordCount} records`}
              {retrievalKPIs.executionTime && ` · ${retrievalKPIs.executionTime}ms`}
            </span>
          </div>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          <div className="px-4 pb-3 pt-1 space-y-2.5">
            {stepList.map(({ phase, steps, icon: Icon, color }, idx) => (
              <div key={phase} className="flex items-start gap-2.5">
                <div className="flex flex-col items-center gap-1 mt-0.5">
                  <div className={cn(
                    "w-6 h-6 rounded-full flex items-center justify-center",
                    "bg-white border-2",
                    color.replace('text-', 'border-')
                  )}>
                    <Icon className={cn("h-3 w-3", color)} />
                  </div>
                  {idx < stepList.length - 1 && (
                    <div className="w-0.5 h-6 bg-gray-200" />
                  )}
                </div>
                <div className="flex-1 pt-0.5">
                  <div className="text-xs font-medium text-gray-900 mb-0.5">{phase}</div>
                  <div className="text-xs text-gray-600 leading-relaxed">
                    {steps[0]?.content || `Completed ${phase.toLowerCase()}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
