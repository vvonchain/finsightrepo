'use client'

import React, { useState, useEffect } from 'react'
import { ThumbsUp, ThumbsDown, Loader2, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import { motion, AnimatePresence } from 'framer-motion'

interface QueryFeedbackProps {
  runId: number
  className?: string
}

export function QueryFeedback({ runId, className }: QueryFeedbackProps) {
  const [feedback, setFeedback] = useState<'approved' | 'rejected' | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [showCommentInput, setShowCommentInput] = useState(false)
  const [comment, setComment] = useState('')
  const { toast } = useToast()

  useEffect(() => {
    const storedFeedback = localStorage.getItem(`query_feedback_${runId}`)
    if (storedFeedback) {
      setFeedback(storedFeedback as 'approved' | 'rejected')
      setIsSubmitted(true)
    }
  }, [runId])

  const handleFeedback = async (newFeedback: 'approved' | 'rejected') => {
    if (isSubmitted) return

    setFeedback(newFeedback)
    
    if (newFeedback === 'rejected') {
      setShowCommentInput(true)
      return
    }

    await submitFeedback(newFeedback, '')
  }

  const submitFeedback = async (feedbackValue: 'approved' | 'rejected', notes: string) => {
    setIsSubmitting(true)

    try {
      const response = await fetch('/api/knowledge-graph/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: runId,
          feedback: feedbackValue,
          notes: notes || undefined
        })
      })

      if (!response.ok) {
        throw new Error('Failed to submit feedback')
      }

      localStorage.setItem(`query_feedback_${runId}`, feedbackValue)
      setIsSubmitted(true)
      setShowCommentInput(false)

      toast({
        title: feedbackValue === 'approved' ? '👍 Thanks for the feedback!' : '👎 Feedback received',
        description: feedbackValue === 'approved' 
          ? 'This helps improve query accuracy!' 
          : 'We\'ll use this to improve results.'
      })
    } catch (error) {
      console.error('Failed to submit query feedback:', error)
      toast({
        title: 'Error',
        description: 'Failed to submit feedback. Please try again.',
        variant: 'destructive'
      })
      setFeedback(null)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitWithComment = async () => {
    if (!feedback) return
    await submitFeedback(feedback, comment)
  }

  const handleCancelComment = () => {
    setShowCommentInput(false)
    setFeedback(null)
    setComment('')
  }

  if (isSubmitted) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -5 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "flex items-center gap-2 py-2 px-3 bg-gray-50 rounded-md text-xs text-gray-600",
          className
        )}
      >
        <span className="text-green-600">✓</span>
        <span>Thanks for your feedback!</span>
      </motion.div>
    )
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2 py-1">
        <span className="text-xs text-gray-500">Was this query result helpful?</span>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 w-7 p-0 hover:bg-green-50 hover:text-green-600 transition-colors',
              feedback === 'approved' && 'bg-green-50 text-green-600'
            )}
            onClick={() => handleFeedback('approved')}
            disabled={isSubmitting || isSubmitted}
            aria-label="Approve query result"
          >
            {isSubmitting && feedback === 'approved' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ThumbsUp className={cn(
                'h-4 w-4',
                feedback === 'approved' && 'fill-green-600'
              )} />
            )}
          </Button>
          
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'h-7 w-7 p-0 hover:bg-red-50 hover:text-red-600 transition-colors',
              feedback === 'rejected' && 'bg-red-50 text-red-600'
            )}
            onClick={() => handleFeedback('rejected')}
            disabled={isSubmitting || isSubmitted}
            aria-label="Reject query result"
          >
            <ThumbsDown className={cn(
              'h-4 w-4',
              feedback === 'rejected' && 'fill-red-600'
            )} />
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {showCommentInput && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-2 pt-1">
              <div className="flex items-start gap-2">
                <MessageSquare className="h-4 w-4 text-gray-400 mt-2" />
                <Textarea
                  placeholder="What was wrong with this result? (optional)"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="min-h-[60px] text-sm resize-none"
                  disabled={isSubmitting}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelComment}
                  disabled={isSubmitting}
                  className="h-7 px-3 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  onClick={handleSubmitWithComment}
                  disabled={isSubmitting}
                  className="h-7 px-3 text-xs bg-red-600 hover:bg-red-700"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Feedback'
                  )}
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
