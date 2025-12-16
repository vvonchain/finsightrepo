'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { Database, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

interface RerunButtonProps {
  messageId: string
  originalQuery: string
  persona?: 'pro' | 'insight'
  timestamp?: Date
  onRerun: (query: string, persona: 'pro' | 'insight') => Promise<void>
  className?: string
}

export function RerunButton({
  messageId,
  originalQuery,
  persona = 'pro',
  timestamp,
  onRerun,
  className
}: RerunButtonProps) {
  const [isRerunning, setIsRerunning] = useState(false)

  const handleRerun = async () => {
    if (isRerunning) return
    
    try {
      setIsRerunning(true)
      await onRerun(originalQuery, persona)
    } catch (error) {
      console.error('[RerunButton] Rerun failed:', error)
    } finally {
      setIsRerunning(false)
    }
  }

  const getTimestampText = () => {
    if (!timestamp) return 'Re-run this query with fresh data'
    
    try {
      const timeAgo = formatDistanceToNow(new Date(timestamp), { addSuffix: true })
      return `Last run ${timeAgo}. Click to re-run with fresh data.`
    } catch (error) {
      return 'Re-run this query with fresh data'
    }
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRerun}
            disabled={isRerunning}
            aria-label={getTimestampText()}
            className={cn(
              'h-7 w-7 p-0 text-gray-500 hover:text-blue-600 hover:bg-blue-50',
              isRerunning && 'cursor-not-allowed opacity-50',
              className
            )}
          >
            {isRerunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <div className="text-xs space-y-1">
            <p className="font-medium">Re-run Query</p>
            <p className="text-gray-400">Fresh execution with new data from database</p>
            <p className="text-gray-400">🔄 Full pipeline re-execution</p>
            {timestamp && (
              <p className="text-gray-400 mt-1">{getTimestampText()}</p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
