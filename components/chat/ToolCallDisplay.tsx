'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Wrench,
  CheckCircle,
  XCircle,
  Loader2,
  ChevronDown,
  ChevronRight,
  Clock,
} from 'lucide-react'
import { ToolCallEvent } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'

interface ToolCallDisplayProps {
  toolCall: ToolCallEvent
  className?: string
}

export function ToolCallDisplay({ toolCall, className }: ToolCallDisplayProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const statusConfig = {
    started: {
      icon: Loader2,
      label: 'Running',
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200',
      iconClass: 'animate-spin',
    },
    completed: {
      icon: CheckCircle,
      label: 'Completed',
      color: 'text-green-600',
      bgColor: 'bg-green-50',
      borderColor: 'border-green-200',
      iconClass: '',
    },
    failed: {
      icon: XCircle,
      label: 'Failed',
      color: 'text-red-600',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200',
      iconClass: '',
    },
  }

  const config = statusConfig[toolCall.status]
  const Icon = config.icon

  return (
    <Card className={cn('border', config.borderColor, config.bgColor, className)}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wrench className={cn('h-4 w-4', config.color)} />
            <CardTitle className="text-sm font-medium">
              Tool: {toolCall.toolName}
            </CardTitle>
          </div>
          <Badge variant="outline" className="bg-white gap-1">
            <Icon className={cn('h-3 w-3', config.color, config.iconClass)} />
            {config.label}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full justify-start gap-2 h-auto p-2"
        >
          {isExpanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
          <span className="text-sm font-medium">
            {isExpanded ? 'Hide Details' : 'Show Details'}
          </span>
        </Button>

        {isExpanded && (
          <div className="space-y-3 bg-white rounded-md p-3 border border-gray-200">
            <div>
              <h4 className="text-xs font-semibold text-gray-700 mb-1">Input</h4>
              <pre className="text-xs bg-gray-50 p-2 rounded border border-gray-200 overflow-x-auto">
                {JSON.stringify(toolCall.input, null, 2)}
              </pre>
            </div>

            {toolCall.output && (
              <div>
                <h4 className="text-xs font-semibold text-gray-700 mb-1">Output</h4>
                <pre className="text-xs bg-gray-50 p-2 rounded border border-gray-200 overflow-x-auto">
                  {JSON.stringify(toolCall.output, null, 2)}
                </pre>
              </div>
            )}

            {toolCall.error && (
              <div>
                <h4 className="text-xs font-semibold text-red-700 mb-1">Error</h4>
                <div className="text-xs bg-red-50 p-2 rounded border border-red-200 text-red-800">
                  {toolCall.error}
                </div>
              </div>
            )}

            {toolCall.status === 'completed' && (
              <div className="flex items-center gap-2 text-xs text-gray-600">
                <Clock className="h-3 w-3" />
                <span>Execution completed</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
