'use client'

import { useState } from 'react'
import { 
  Bug, 
  Lightbulb, 
  HelpCircle, 
  Sparkles, 
  Zap, 
  MessageSquare,
  Send,
  CheckCircle2,
  ArrowLeft
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import Link from 'next/link'

type FeedbackType = 'bug' | 'idea' | 'confused' | 'feature_request' | 'urgent' | 'general'

const feedbackTypes = [
  { 
    type: 'bug' as FeedbackType, 
    label: 'Bug Report', 
    icon: Bug, 
    description: 'Something is broken or not working correctly',
    color: 'bg-red-50 border-red-200 hover:bg-red-100 text-red-700'
  },
  { 
    type: 'idea' as FeedbackType, 
    label: 'Idea', 
    icon: Lightbulb, 
    description: 'Suggestion to improve existing features',
    color: 'bg-yellow-50 border-yellow-200 hover:bg-yellow-100 text-yellow-700'
  },
  { 
    type: 'feature_request' as FeedbackType, 
    label: 'Feature Request', 
    icon: Sparkles, 
    description: 'Request a new feature or capability',
    color: 'bg-purple-50 border-purple-200 hover:bg-purple-100 text-purple-700'
  },
  { 
    type: 'confused' as FeedbackType, 
    label: 'Confused', 
    icon: HelpCircle, 
    description: 'Something is unclear or hard to understand',
    color: 'bg-blue-50 border-blue-200 hover:bg-blue-100 text-blue-700'
  },
  { 
    type: 'urgent' as FeedbackType, 
    label: 'Urgent Issue', 
    icon: Zap, 
    description: 'Critical issue affecting your work',
    color: 'bg-orange-50 border-orange-200 hover:bg-orange-100 text-orange-700'
  },
  { 
    type: 'general' as FeedbackType, 
    label: 'General Feedback', 
    icon: MessageSquare, 
    description: 'Share your thoughts or experience',
    color: 'bg-gray-50 border-gray-200 hover:bg-gray-100 text-gray-700'
  },
]

export default function FeedbackClient() {
  const [selectedType, setSelectedType] = useState<FeedbackType | null>(null)
  const [message, setMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async () => {
    if (!selectedType || !message.trim()) {
      toast.error('Please select a feedback type and enter a message')
      return
    }

    setIsSubmitting(true)

    try {
      const systemInfo = {
        userAgent: navigator.userAgent,
        screenResolution: `${window.screen.width}x${window.screen.height}`,
        timestamp: new Date().toISOString(),
        url: window.location.href
      }

      const response = await fetch('/api/feedback/general', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page: 'feedback',
          feedbackType: selectedType,
          message,
          systemInfo
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to submit feedback')
      }

      setSubmitted(true)
      toast.success('Thank you for your feedback!')
    } catch (error) {
      console.error('Feedback submission error:', error)
      toast.error('Failed to submit feedback. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setSelectedType(null)
    setMessage('')
    setSubmitted(false)
  }

  if (submitted) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <Card className="border-green-200 bg-green-50">
          <CardContent className="pt-8 pb-8 text-center">
            <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Thank You!</h2>
            <p className="text-gray-600 mb-6">
              Your feedback has been submitted successfully. We appreciate you taking the time to help us improve FinSight.
            </p>
            <div className="flex gap-3 justify-center">
              <Button onClick={resetForm} variant="outline">
                Submit More Feedback
              </Button>
              <Link href="/dashboard">
                <Button>Back to Dashboard</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="mb-8">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 mb-4">
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Send Feedback</h1>
        <p className="text-gray-600">
          Help us improve FinSight by sharing your thoughts, reporting issues, or requesting features.
        </p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">What type of feedback?</CardTitle>
          <CardDescription>Select the category that best describes your feedback</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {feedbackTypes.map((item) => {
              const Icon = item.icon
              const isSelected = selectedType === item.type
              return (
                <button
                  key={item.type}
                  onClick={() => setSelectedType(item.type)}
                  className={`p-4 rounded-lg border-2 text-left transition-all ${
                    isSelected 
                      ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200' 
                      : `border-gray-200 ${item.color}`
                  }`}
                >
                  <Icon className={`w-5 h-5 mb-2 ${isSelected ? 'text-blue-600' : ''}`} />
                  <div className={`font-medium text-sm ${isSelected ? 'text-blue-900' : ''}`}>
                    {item.label}
                  </div>
                  <div className={`text-xs mt-1 ${isSelected ? 'text-blue-700' : 'text-gray-500'}`}>
                    {item.description}
                  </div>
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">Your Message</CardTitle>
          <CardDescription>
            Please provide as much detail as possible
            {selectedType === 'bug' && ' - include steps to reproduce the issue'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder={
              selectedType === 'bug' 
                ? "Describe the bug: what happened, what you expected, and steps to reproduce..."
                : selectedType === 'feature_request'
                ? "Describe the feature you'd like to see and how it would help your workflow..."
                : "Share your feedback here..."
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="min-h-[150px] text-base"
          />
          <div className="flex items-center justify-between mt-4">
            <div className="text-sm text-gray-500">
              {selectedType && (
                <Badge variant="outline" className="mr-2">
                  {feedbackTypes.find(f => f.type === selectedType)?.label}
                </Badge>
              )}
              {message.length > 0 && (
                <span>{message.length} characters</span>
              )}
            </div>
            <Button 
              onClick={handleSubmit}
              disabled={!selectedType || !message.trim() || isSubmitting}
              className="gap-2"
            >
              <Send className="w-4 h-4" />
              {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="text-center text-sm text-gray-500">
        Your feedback helps us build a better product. We typically respond within 24-48 hours for urgent issues.
      </div>
    </div>
  )
}
