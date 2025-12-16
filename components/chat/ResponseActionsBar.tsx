'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  Copy,
  Check,
  RefreshCw,
  Share2,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import { ThreadButton } from './ThreadButton'
import { RerunButton } from './RerunButton'

interface ResponseActionsBarProps {
  messageId: string
  content: string
  originalQuery?: string
  persona?: 'pro' | 'insight'
  timestamp?: Date
  onCopy?: () => void
  onRegenerate?: () => void
  onRerun?: (query: string, persona: 'pro' | 'insight') => Promise<void>
  onThread?: () => void
  onShare?: () => void
  onFeedback?: (helpful: boolean) => void
  threadCount?: number
  className?: string
}

export function ResponseActionsBar({
  messageId,
  content,
  originalQuery,
  persona,
  timestamp,
  onCopy,
  onRegenerate,
  onRerun,
  onThread,
  onShare,
  onFeedback,
  threadCount = 0,
  className
}: ResponseActionsBarProps) {
  const [copied, setCopied] = useState(false)
  const [feedback, setFeedback] = useState<'helpful' | 'not-helpful' | null>(null)
  const { toast } = useToast()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
      onCopy?.()
      toast({
        title: 'Copied',
        description: 'Response copied to clipboard'
      })
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to copy to clipboard',
        variant: 'destructive'
      })
    }
  }

  const handleRegenerate = () => {
    onRegenerate?.()
  }

  const handleShare = () => {
    onShare?.()
    toast({
      title: 'Coming soon',
      description: 'Share functionality will be available soon'
    })
  }

  const handleFeedback = (helpful: boolean) => {
    const newFeedback = feedback === (helpful ? 'helpful' : 'not-helpful') ? null : (helpful ? 'helpful' : 'not-helpful')
    setFeedback(newFeedback)
    onFeedback?.(helpful)
    
    if (newFeedback) {
      toast({
        title: 'Thank you for your feedback',
        description: helpful ? 'Glad this was helpful!' : 'We\'ll work on improving our responses'
      })
    }
  }

  return (
    <div className={cn(
      'flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200',
      className
    )}>
      <TooltipProvider>
        {/* Copy Response */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              aria-label={copied ? 'Copied!' : 'Copy response to clipboard (Ctrl+C)'}
              className="h-7 w-7 p-0 text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">{copied ? 'Copied!' : 'Copy (Ctrl+C)'}</p>
          </TooltipContent>
        </Tooltip>

        {/* Regenerate */}
        {onRegenerate && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRegenerate}
                aria-label="Regenerate response (Ctrl+R)"
                className="h-7 w-7 p-0 text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs">Regenerate (Ctrl+R)</p>
            </TooltipContent>
          </Tooltip>
        )}

        {/* Rerun Button */}
        {onRerun && originalQuery && (
          <RerunButton
            messageId={messageId}
            originalQuery={originalQuery}
            persona={persona}
            timestamp={timestamp}
            onRerun={onRerun}
          />
        )}

        {/* Thread Button */}
        {onThread && (
          <ThreadButton
            messageId={messageId}
            messageContent={content}
            threadCount={threadCount}
            onCreateThread={onThread}
          />
        )}


        {/* Share */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleShare}
              aria-label="Share response (coming soon)"
              className="h-7 w-7 p-0 text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              disabled={!onShare}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">Share (coming soon)</p>
          </TooltipContent>
        </Tooltip>

        <div className="w-px h-4 bg-gray-300 mx-1" aria-hidden="true" />

        {/* Helpful */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleFeedback(true)}
              aria-label={feedback === 'helpful' ? 'Marked as helpful' : 'Mark as helpful'}
              aria-pressed={feedback === 'helpful'}
              className={cn(
                'h-7 w-7 p-0 text-gray-500 hover:text-green-600 hover:bg-green-50',
                feedback === 'helpful' && 'text-green-600 bg-green-50'
              )}
            >
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">{feedback === 'helpful' ? 'Marked helpful' : 'Mark helpful'}</p>
          </TooltipContent>
        </Tooltip>

        {/* Not Helpful */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleFeedback(false)}
              aria-label={feedback === 'not-helpful' ? 'Marked as not helpful' : 'Mark as not helpful'}
              aria-pressed={feedback === 'not-helpful'}
              className={cn(
                'h-7 w-7 p-0 text-gray-500 hover:text-red-600 hover:bg-red-50',
                feedback === 'not-helpful' && 'text-red-600 bg-red-50'
              )}
            >
              <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p className="text-xs">{feedback === 'not-helpful' ? 'Marked not helpful' : 'Mark not helpful'}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  )
}
