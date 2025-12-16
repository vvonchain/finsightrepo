'use client'

import React, { useState, useEffect } from 'react'
import { Brain, Database, CheckCircle, Sparkles, ChevronDown, ChevronRight, Loader2 } from 'lucide-react'
import { ThinkingEvent } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

interface StreamingThinkingTraceProps {
  steps: ThinkingEvent[]
  isStreaming: boolean
  className?: string
}

const PHASE_CONFIG = {
  ANALYSIS: { 
    label: 'Planning', 
    icon: Brain, 
    color: 'text-blue-500',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200'
  },
  RETRIEVAL: { 
    label: 'Retrieval', 
    icon: Database, 
    color: 'text-purple-500',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200'
  },
  VERIFICATION: { 
    label: 'Verification', 
    icon: CheckCircle, 
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-50',
    borderColor: 'border-emerald-200'
  },
  GENERATION: { 
    label: 'Generation', 
    icon: Sparkles, 
    color: 'text-amber-500',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-200'
  }
} as const

function extractKPIs(step: ThinkingEvent): {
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
    recordCount: data.recordCount ?? (recordCountMatch?.[1] ? parseInt(recordCountMatch[1]) : undefined),
    confidence: confidenceMatch?.[1] ? parseInt(confidenceMatch[1]) : undefined,
    executionTime: executionTimeMatch?.[1] ? parseInt(executionTimeMatch[1]) : undefined,
  }
}

export function StreamingThinkingTrace({ steps, isStreaming, className }: StreamingThinkingTraceProps) {
  // Default collapsed, auto-expand when streaming starts, preserve manual state
  const [isExpanded, setIsExpanded] = useState(false)
  const [hasAutoExpanded, setHasAutoExpanded] = useState(false)
  
  useEffect(() => {
    // Only auto-expand once when streaming starts
    if (isStreaming && !hasAutoExpanded) {
      setIsExpanded(true)
      setHasAutoExpanded(true)
    }
    // Don't auto-collapse when streaming ends - preserve user's manual choice
  }, [isStreaming, hasAutoExpanded])
  
  const groupedSteps = steps.reduce((acc, step) => {
    if (!acc[step.phase]) {
      acc[step.phase] = []
    }
    acc[step.phase].push(step)
    return acc
  }, {} as Record<string, ThinkingEvent[]>)

  const phaseOrder: Array<keyof typeof PHASE_CONFIG> = ['ANALYSIS', 'RETRIEVAL', 'VERIFICATION', 'GENERATION']
  const activePhases = phaseOrder.filter(phase => groupedSteps[phase]?.length > 0)
  
  if (steps.length === 0 && !isStreaming) return null

  return (
    <Collapsible open={isExpanded} onOpenChange={setIsExpanded} className={cn('mb-3', className)}>
      <div className="bg-gradient-to-r from-blue-50 to-blue-100/30 border border-blue-200/60 rounded-lg overflow-hidden">
        <CollapsibleTrigger asChild>
          <button className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-blue-100/40 transition-colors group">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 text-blue-600" />
              <span className="text-sm font-medium text-blue-900">
                Thinking Process
                {isStreaming && (
                  <span className="ml-2 text-xs text-blue-600 font-normal">(live)</span>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isStreaming && (
                <Loader2 className="h-3.5 w-3.5 text-blue-600 animate-spin" />
              )}
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-blue-600 group-hover:text-blue-700 transition-transform" />
              ) : (
                <ChevronRight className="h-4 w-4 text-blue-600 group-hover:text-blue-700 transition-transform" />
              )}
            </div>
          </button>
        </CollapsibleTrigger>
        
        <CollapsibleContent>
          <div className="px-4 pb-3 space-y-2">
            {activePhases.map(phaseKey => {
              const phase = PHASE_CONFIG[phaseKey]
              const phaseSteps = groupedSteps[phaseKey] || []
              const Icon = phase.icon
              const kpis = phaseSteps.length > 0 ? extractKPIs(phaseSteps[0]) : {}
              const isActive = isStreaming && phaseKey === steps[steps.length - 1]?.phase
              
              return (
                <div 
                  key={phaseKey}
                  className={cn(
                    'rounded-md border p-3 transition-all',
                    phase.bgColor,
                    phase.borderColor,
                    isActive && 'ring-2 ring-blue-400 ring-offset-1'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className={cn('mt-0.5', phase.color)}>
                      {isActive ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold text-gray-900">{phase.label}</span>
                        {isActive && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-blue-500 text-white rounded-full">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-700 leading-relaxed">
                        {phaseSteps[phaseSteps.length - 1]?.content || `Processing ${phase.label.toLowerCase()}...`}
                      </div>
                      
                      {/* Show KPIs if available */}
                      {(kpis.recordCount || kpis.confidence || kpis.executionTime) && (
                        <div className="flex items-center gap-3 mt-2">
                          {kpis.recordCount && (
                            <span className="text-[11px] text-gray-600">
                              📊 {kpis.recordCount.toLocaleString()} records
                            </span>
                          )}
                          {kpis.confidence && (
                            <span className="text-[11px] text-gray-600">
                              ✓ {kpis.confidence}% confidence
                            </span>
                          )}
                          {kpis.executionTime && (
                            <span className="text-[11px] text-gray-600">
                              ⏱️ {kpis.executionTime}ms
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
            
            {isStreaming && activePhases.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-blue-600 py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Initializing query analysis...</span>
              </div>
            )}
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}
