'use client'

import React, { useState, useEffect } from 'react'
import { X, ChevronDown, ChevronUp, Brain } from 'lucide-react'
import { ThinkingEvent } from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

interface ThinkingArtifactProps {
  messageId: string
  steps: ThinkingEvent[]
  isStreaming?: boolean
  className?: string
  children: React.ReactNode
}

export function ThinkingArtifact({ 
  messageId, 
  steps, 
  isStreaming = false,
  className,
  children 
}: ThinkingArtifactProps) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isClosed, setIsClosed] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem(`thinking-artifact-${messageId}`)
    if (stored !== null) {
      const state = JSON.parse(stored)
      setIsCollapsed(state.collapsed || false)
      setIsClosed(state.closed || false)
    }
  }, [messageId])

  const handleToggleCollapse = () => {
    const newCollapsed = !isCollapsed
    setIsCollapsed(newCollapsed)
    localStorage.setItem(`thinking-artifact-${messageId}`, JSON.stringify({
      collapsed: newCollapsed,
      closed: isClosed
    }))
  }

  const handleClose = () => {
    setIsClosed(true)
    localStorage.setItem(`thinking-artifact-${messageId}`, JSON.stringify({
      collapsed: isCollapsed,
      closed: true
    }))
  }

  if (isClosed || steps.length === 0) {
    return null
  }

  return (
    <Card className={cn(
      'mb-4 border-blue-200 bg-gradient-to-r from-blue-50/50 to-indigo-50/30',
      className
    )}>
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-blue-100">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-blue-600" />
          <span className="text-sm font-medium text-blue-900">
            Pro Mode: Thinking Process
          </span>
          {isStreaming && (
            <span className="text-xs px-2 py-0.5 bg-blue-500 text-white rounded-full">
              Live
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleToggleCollapse}
            className="h-7 w-7 p-0 hover:bg-blue-100"
          >
            {isCollapsed ? (
              <ChevronDown className="h-4 w-4 text-blue-700" />
            ) : (
              <ChevronUp className="h-4 w-4 text-blue-700" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            className="h-7 w-7 p-0 hover:bg-blue-100"
          >
            <X className="h-4 w-4 text-blue-700" />
          </Button>
        </div>
      </div>
      {!isCollapsed && (
        <div className="p-3">
          {children}
        </div>
      )}
    </Card>
  )
}
