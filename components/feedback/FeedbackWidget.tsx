'use client'

import { useState } from 'react'
import { X, MessageSquare, Bug, Lightbulb, HelpCircle, Zap, Sparkles, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from 'sonner'

type FeedbackType = 'bug' | 'idea' | 'confused' | 'feature_request' | 'urgent' | 'insight'

interface FeedbackWidgetProps {
  page: 'dashboard' | 'insights' | 'chat'
  threadId?: string
  messageId?: string
}

const feedbackTypes = [
  { type: 'bug' as FeedbackType, label: 'Bug', icon: Bug, emoji: '🐛' },
  { type: 'idea' as FeedbackType, label: 'Idea', icon: Lightbulb, emoji: '💡' },
  { type: 'confused' as FeedbackType, label: 'Confused', icon: HelpCircle, emoji: '❓' },
  { type: 'feature_request' as FeedbackType, label: 'Feature Request', icon: Sparkles, emoji: '🚀' },
  { type: 'insight' as FeedbackType, label: 'Insight', icon: FileText, emoji: '📊' },
  { type: 'urgent' as FeedbackType, label: 'Urgent', icon: Zap, emoji: '⚡' },
]

export function FeedbackWidget({ page, threadId, messageId }: FeedbackWidgetProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [selectedType, setSelectedType] = useState<FeedbackType | null>(null)
  const [message, setMessage] = useState('')
  const [includeSystemInfo, setIncludeSystemInfo] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!selectedType || !message.trim()) {
      toast.error('Please select a feedback type and enter a message')
      return
    }

    setIsSubmitting(true)

    try {
      const systemInfo = includeSystemInfo ? {
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        timestamp: new Date().toISOString(),
      } : null

      const endpoint = page === 'chat' ? '/api/feedback/chat' : '/api/feedback/general'
      
      const body = page === 'chat' 
        ? { threadId, messageId, feedbackType: selectedType, message, systemInfo }
        : { page, feedbackType: selectedType, message, systemInfo }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        throw new Error('Failed to submit feedback')
      }

      toast.success('Thank you! Your feedback has been sent.', {
        description: 'We usually respond within 24h during alpha.',
      })

      // Reset form
      setSelectedType(null)
      setMessage('')
      setIncludeSystemInfo(false)
      setIsOpen(false)
    } catch (error) {
      console.error('Feedback submission error:', error)
      toast.error('Failed to send feedback. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <>
      {/* Floating Feedback Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 bg-blue-600 hover:bg-blue-700 text-white rounded-full p-4 shadow-lg transition-all duration-200 hover:scale-110"
        aria-label="Send feedback"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      {/* Feedback Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <div className="flex items-center justify-between">
              <DialogTitle className="text-2xl font-semibold">Quick Feedback</DialogTitle>
              <button
                onClick={() => setIsOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Feedback Type Buttons */}
            <div className="flex flex-wrap gap-2">
              {feedbackTypes.map(({ type, label, emoji }) => (
                <button
                  key={type}
                  onClick={() => setSelectedType(type)}
                  className={`px-4 py-2 rounded-lg border transition-all ${
                    selectedType === type
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <span className="mr-2">{emoji}</span>
                  {label}
                </button>
              ))}
            </div>

            {/* Message Textarea */}
            <div>
              <Textarea
                placeholder={
                  selectedType === 'insight'
                    ? 'Please include the Insight # in your feedback (e.g., "Insight #3 shows incorrect savings calculation...")'
                    : 'What happened? What were you trying to do?'
                }
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="min-h-[120px] resize-none"
              />
              {selectedType === 'insight' && (
                <p className="text-xs text-gray-500 mt-2">
                  💡 Tip: Include the Insight number so we can address your specific concern
                </p>
              )}
            </div>

            {/* System Info Checkbox */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="system-info"
                checked={includeSystemInfo}
                onCheckedChange={(checked) => setIncludeSystemInfo(checked === true)}
              />
              <label
                htmlFor="system-info"
                className="text-sm text-gray-600 cursor-pointer"
              >
                Include system info (helpful for debugging)
              </label>
            </div>

            {/* Submit Button */}
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || !selectedType || !message.trim()}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-6 text-base"
            >
              {isSubmitting ? 'Sending...' : 'Send Feedback'}
            </Button>

            {/* Footer Text */}
            <p className="text-sm text-gray-500 text-center">
              Sent directly to @agenticlabsio. Usually respond within 24h during alpha.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
