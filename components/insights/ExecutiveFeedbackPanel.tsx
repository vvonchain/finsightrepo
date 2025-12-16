import { FeedbackItem } from '@/lib/types/insights'
import { Star, MessageSquare, AlertCircle, HelpCircle, CheckCircle } from 'lucide-react'

interface ExecutiveFeedbackPanelProps {
  feedback: FeedbackItem[]
}

export function ExecutiveFeedbackPanel({ feedback }: ExecutiveFeedbackPanelProps) {
  const feedbackTypeConfig = {
    approval: {
      icon: CheckCircle,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200'
    },
    concern: {
      icon: AlertCircle,
      color: 'text-amber-600',
      bgColor: 'bg-amber-50',
      borderColor: 'border-amber-200'
    },
    question: {
      icon: HelpCircle,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200'
    }
  }

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))
    
    if (diffInHours < 24) {
      return `${diffInHours} hours ago`
    } else if (diffInHours < 48) {
      return 'Yesterday'
    } else {
      const diffInDays = Math.floor(diffInHours / 24)
      return `${diffInDays} days ago`
    }
  }

  const avgRating = feedback.reduce((sum, f) => sum + f.rating, 0) / feedback.length

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Executive Feedback</h3>
        {feedback.length > 0 && (
          <div className="flex items-center gap-1">
            <Star className="text-amber-400 fill-amber-400" size={16} />
            <span className="text-sm font-medium text-gray-700">
              {avgRating.toFixed(1)} / 5.0
            </span>
          </div>
        )}
      </div>

      {feedback.length === 0 ? (
        <div className="text-center py-6 bg-slate-50 border border-slate-200 rounded-lg">
          <MessageSquare className="mx-auto text-slate-400 mb-2" size={24} />
          <p className="text-sm text-slate-600">No feedback yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {feedback.map((item, index) => {
            const config = feedbackTypeConfig[item.type]
            const Icon = config.icon

            return (
              <div 
                key={index} 
                className={`border rounded-lg p-3 ${config.borderColor} ${config.bgColor}`}
              >
                <div className="flex items-start gap-3">
                  <Icon className={`${config.color} mt-0.5 flex-shrink-0`} size={18} />
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-gray-900">
                          {item.user}
                        </span>
                        <span className="text-xs text-gray-500">
                          {item.role}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            size={12}
                            className={
                              i < item.rating
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-gray-300'
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <p className="text-sm text-gray-700 mb-2">
                      {item.comment}
                    </p>

                    <span className="text-xs text-gray-500">
                      {formatTimestamp(item.timestamp)}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
