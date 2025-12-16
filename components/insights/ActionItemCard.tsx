import { ActionItem } from '@/lib/types/insights'
import { CheckCircle2, Circle, Clock, TrendingUp } from 'lucide-react'
import { formatImpactValue } from '@/lib/utils/format'

interface ActionItemCardProps {
  action: ActionItem
}

export function ActionItemCard({ action }: ActionItemCardProps) {
  const statusConfig = {
    pending: {
      icon: Circle,
      color: 'text-slate-400',
      bgColor: 'bg-slate-50',
      borderColor: 'border-slate-200'
    },
    in_progress: {
      icon: Clock,
      color: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200'
    },
    completed: {
      icon: CheckCircle2,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200'
    },
    overdue: {
      icon: Circle,
      color: 'text-red-600',
      bgColor: 'bg-red-50',
      borderColor: 'border-red-200'
    }
  }

  const priorityColors = {
    high: 'bg-red-100 text-red-700',
    medium: 'bg-amber-100 text-amber-700',
    low: 'bg-blue-100 text-blue-700'
  }

  const config = statusConfig[action.status]
  const Icon = config.icon

  const shouldFade = action.status === 'completed' && action.completedAt
  const completedDate = action.completedAt ? new Date(action.completedAt) : null
  const daysAgo = completedDate 
    ? Math.floor((Date.now() - completedDate.getTime()) / (1000 * 60 * 60 * 24))
    : 0
  
  const isFaded = shouldFade && daysAgo > 7
  const isArchived = shouldFade && daysAgo > 30

  const dueDateObj = new Date(action.dueDate)
  const isOverdue = action.status !== 'completed' && dueDateObj < new Date()
  const daysUntilDue = Math.ceil((dueDateObj.getTime() - Date.now()) / (1000 * 60 * 60 * 24))

  if (isArchived) {
    return null
  }

  return (
    <div 
      className={`
        border rounded-lg p-4 transition-all duration-300
        ${config.borderColor} ${config.bgColor}
        ${isFaded ? 'opacity-50 hover:opacity-75' : 'opacity-100'}
      `}
    >
      <div className="flex items-start gap-3">
        <Icon className={`${config.color} mt-0.5 flex-shrink-0`} size={20} />
        
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-2">
            <p className={`text-sm font-medium ${isFaded ? 'line-through text-gray-500' : 'text-gray-900'}`}>
              {action.description}
            </p>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${priorityColors[action.priority]}`}>
              {action.priority}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 mb-2">
            <div className="flex items-center gap-1">
              <span className="font-medium">Owner:</span>
              <span>{action.owner}</span>
            </div>
            
            <div className="flex items-center gap-1">
              <span className="font-medium">Due:</span>
              <span className={isOverdue ? 'text-red-600 font-medium' : ''}>
                {action.dueDate}
                {!action.completedAt && (
                  <span className="ml-1">
                    ({daysUntilDue > 0 ? `in ${daysUntilDue}d` : `${Math.abs(daysUntilDue)}d overdue`})
                  </span>
                )}
              </span>
            </div>

            {action.completedAt && (
              <div className="flex items-center gap-1 text-emerald-600">
                <CheckCircle2 size={12} />
                <span>Completed {daysAgo === 0 ? 'today' : `${daysAgo}d ago`}</span>
              </div>
            )}
          </div>

          {action.estimatedImpact && (
            <div className="flex items-center gap-1 text-xs text-purple-600 mb-2">
              <TrendingUp size={12} />
              <span className="font-medium">Impact:</span>
              <span>{formatImpactValue(action.estimatedImpact)}</span>
            </div>
          )}

          {action.status === 'in_progress' && (
            <div className="mt-2">
              <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                <span>Progress</span>
                <span className="font-medium">{action.progressPercent}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-1.5">
                <div 
                  className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${action.progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
