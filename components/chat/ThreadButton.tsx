'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ThreadButtonProps {
  messageId: string
  messageContent: string
  threadCount?: number
  onCreateThread: () => void
  className?: string
}

export function ThreadButton({
  messageId,
  messageContent,
  threadCount = 0,
  onCreateThread,
  className
}: ThreadButtonProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCreateThread}
            className={cn(
              'h-7 px-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100',
              className
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {threadCount > 0 && (
              <span className="ml-1 text-xs font-medium">
                {threadCount}
              </span>
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-xs">
            {threadCount > 0 
              ? `${threadCount} ${threadCount === 1 ? 'reply' : 'replies'}`
              : 'Start a thread from this message'
            }
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
