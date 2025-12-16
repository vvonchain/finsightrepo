'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

interface RegenerateButtonProps {
  messageId: string
  userMessage: string
  onRegenerate: () => Promise<void>
  className?: string
}

export function RegenerateButton({
  messageId,
  userMessage,
  onRegenerate,
  className
}: RegenerateButtonProps) {
  const [isRegenerating, setIsRegenerating] = useState(false)

  const handleRegenerate = async () => {
    if (isRegenerating) return
    
    setIsRegenerating(true)
    try {
      await onRegenerate()
    } catch (err) {
      console.error('Regenerate failed:', err)
    } finally {
      setIsRegenerating(false)
    }
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRegenerate}
            disabled={isRegenerating}
            className={cn(
              "h-8 w-8 p-0 hover:bg-gray-100",
              className
            )}
          >
            <RefreshCw 
              className={cn(
                "h-4 w-4 text-gray-600",
                isRegenerating && "animate-spin"
              )} 
            />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-xs space-y-1">
            <p className="font-medium">Regenerate Response</p>
            <p className="text-gray-400">Same data and context, different AI response</p>
            <p className="text-gray-400">⚡ Faster - uses cached data</p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
