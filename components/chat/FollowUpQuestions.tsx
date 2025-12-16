'use client'

import { Button } from '@/components/ui/button'
import { Lightbulb, TrendingUp, Database } from 'lucide-react'

interface FollowUpQuestionsProps {
  questions: string[]
  category: 'strategic' | 'analytical'
  onQuestionClick: (question: string) => void
}

export function FollowUpQuestions({ questions, category, onQuestionClick }: FollowUpQuestionsProps) {
  if (!questions || questions.length === 0) {
    return null
  }

  const icon = category === 'strategic' ? <TrendingUp className="h-3.5 w-3.5" /> : <Database className="h-3.5 w-3.5" />
  const title = category === 'strategic' ? 'Strategic Questions' : 'Data Analysis Questions'
  const colorClass = 'border-gray-300 bg-gray-50 text-gray-700 hover:bg-gray-100'

  return (
    <div className="mt-4 mb-2">
      <div className="flex items-center gap-2 mb-3">
        <Lightbulb className="h-3.5 w-3.5 text-gray-600" />
        <span className="text-xs font-medium text-gray-700">{title}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {questions.map((question, index) => (
          <Button
            key={index}
            variant="outline"
            size="sm"
            onClick={() => onQuestionClick(question)}
            className={`text-xs h-auto py-1.5 px-2.5 rounded-full border ${colorClass} transition-all hover:scale-105 hover:shadow-sm`}
          >
            <span className="mr-1.5">{icon}</span>
            {question}
          </Button>
        ))}
      </div>
    </div>
  )
}
