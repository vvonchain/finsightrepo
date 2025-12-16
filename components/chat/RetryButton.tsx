'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

interface RetryButtonProps {
  messageId: string
  error: string
  onRetry: () => Promise<void>
  retryCount: number
  maxRetries?: number
}

export function RetryButton({
  messageId,
  error,
  onRetry,
  retryCount,
  maxRetries = 3
}: RetryButtonProps) {
  const [isRetrying, setIsRetrying] = useState(false)
  const maxAttemptsReached = retryCount >= maxRetries

  const handleRetry = async () => {
    if (maxAttemptsReached || isRetrying) return
    
    setIsRetrying(true)
    try {
      await onRetry()
    } catch (err) {
      console.error('Retry failed:', err)
    } finally {
      setIsRetrying(false)
    }
  }

  const getErrorIcon = () => {
    if (error.includes('timeout') || error.includes('timed out')) {
      return '⏱️'
    } else if (error.includes('network') || error.includes('connection')) {
      return '🌐'
    } else if (error.includes('server') || error.includes('API')) {
      return '⚠️'
    }
    return '❌'
  }

  const getErrorMessage = () => {
    if (error.includes('timeout') || error.includes('timed out')) {
      return 'Response timed out after 180 seconds'
    } else if (error.includes('network') || error.includes('connection')) {
      return 'Network connection failed'
    } else if (error.includes('500') || error.includes('503') || error.includes('server')) {
      return 'Server error - please try again'
    } else if (error.includes('stream') || error.includes('interrupted')) {
      return 'Connection lost during response'
    }
    return error
  }

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 my-2">
      <div className="flex items-center gap-2 text-red-800 mb-2">
        <AlertCircle className="w-4 h-4" />
        <span className="font-medium">Failed to get response</span>
      </div>
      
      <p className="text-sm text-red-700 mb-3">
        {getErrorIcon()} {getErrorMessage()}
      </p>
      
      {retryCount > 0 && (
        <p className="text-xs text-red-600 mb-3">
          Attempt {retryCount} of {maxRetries}
        </p>
      )}
      
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleRetry}
          disabled={maxAttemptsReached || isRetrying}
          className={cn(
            "gap-2",
            maxAttemptsReached && "opacity-50 cursor-not-allowed"
          )}
        >
          <RefreshCw className={cn("h-4 w-4", isRetrying && "animate-spin")} />
          {isRetrying 
            ? 'Retrying...' 
            : maxAttemptsReached 
            ? 'Max Retries Reached' 
            : 'Retry'}
        </Button>
        
        {maxAttemptsReached && (
          <div className="text-xs text-red-600 flex items-center">
            Maximum retry attempts reached. Please try a different query.
          </div>
        )}
      </div>
    </div>
  )
}
