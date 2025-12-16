'use client'

import React, { useState, useEffect } from 'react'
import { ThumbsUp, ThumbsDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

interface MessageFeedbackProps {
  messageId: string
  conversationId: string
  onFeedback?: (messageId: string, rating: 'positive' | 'negative') => void
  className?: string
}

export function MessageFeedback({ messageId, conversationId, onFeedback, className }: MessageFeedbackProps) {
  const [rating, setRating] = useState<'positive' | 'negative' | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()

  // Load existing feedback from localStorage
  useEffect(() => {
    const storedFeedback = localStorage.getItem(`feedback_${messageId}`)
    if (storedFeedback) {
      setRating(storedFeedback as 'positive' | 'negative')
    }
  }, [messageId])

  const handleFeedback = async (newRating: 'positive' | 'negative') => {
    // Toggle off if clicking same button
    if (rating === newRating) {
      setRating(null)
      localStorage.removeItem(`feedback_${messageId}`)
      return
    }

    setIsSubmitting(true)
    setRating(newRating)

    try {
      // Store feedback locally
      localStorage.setItem(`feedback_${messageId}`, newRating)

      // Call API to store feedback (if endpoint exists)
      try {
        await fetch('/api/feedback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messageId,
            conversationId,
            rating: newRating,
            timestamp: new Date().toISOString()
          })
        })
      } catch (apiError) {
        // API call failed but local storage worked - that's okay
        console.log('Feedback stored locally:', apiError)
      }

      // Call optional callback
      onFeedback?.(messageId, newRating)

      // Show feedback toast
      toast({
        title: newRating === 'positive' ? '👍 Thanks for the feedback!' : '👎 Feedback received',
        description: newRating === 'positive' 
          ? 'Glad this was helpful!' 
          : 'We\'ll work on improving responses.'
      })
    } catch (error) {
      console.error('Failed to save feedback:', error)
      toast({
        title: 'Error',
        description: 'Failed to save feedback. Please try again.',
        variant: 'destructive'
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={cn('space-y-2', className)}>
      <p className="text-sm text-gray-600">
        Was this response helpful? Your feedback helps us improve the accuracy and relevance of our insights.
      </p>
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="default"
          className={cn(
            'h-10 px-4 hover:bg-gray-100 gap-2',
            rating === 'positive' && 'bg-green-50 text-green-600 hover:bg-green-100'
          )}
          onClick={() => handleFeedback('positive')}
          disabled={isSubmitting}
        >
          <ThumbsUp className={cn(
            'h-5 w-5',
            rating === 'positive' && 'fill-green-600'
          )} />
          <span className="text-sm font-medium">Helpful</span>
        </Button>
        
        <Button
          variant="ghost"
          size="default"
          className={cn(
            'h-10 px-4 hover:bg-gray-100 gap-2',
            rating === 'negative' && 'bg-red-50 text-red-600 hover:bg-red-100'
          )}
          onClick={() => handleFeedback('negative')}
          disabled={isSubmitting}
        >
          <ThumbsDown className={cn(
            'h-5 w-5',
            rating === 'negative' && 'fill-red-600'
          )} />
          <span className="text-sm font-medium">Not Helpful</span>
        </Button>
      </div>
    </div>
  )
}
