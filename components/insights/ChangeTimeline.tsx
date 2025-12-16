import { ChangeLogItem } from '@/lib/types/insights'
import { FileEdit, GitBranch, MessageSquare, CheckSquare, ArrowRight } from 'lucide-react'

interface ChangeTimelineProps {
  changeLog: ChangeLogItem[]
}

export function ChangeTimeline({ changeLog }: ChangeTimelineProps) {
  const changeTypeConfig = {
    status: {
      icon: GitBranch,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100'
    },
    data: {
      icon: FileEdit,
      color: 'text-purple-600',
      bgColor: 'bg-purple-100'
    },
    action: {
      icon: CheckSquare,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-100'
    },
    feedback: {
      icon: MessageSquare,
      color: 'text-amber-600',
      bgColor: 'bg-amber-100'
    }
  }

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp)
    const options: Intl.DateTimeFormatOptions = {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }
    return date.toLocaleDateString('en-US', options)
  }

  const sortedChanges = [...changeLog].sort((a, b) => 
    new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  )

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-gray-900">Change History</h3>

      {changeLog.length === 0 ? (
        <div className="text-center py-6 bg-slate-50 border border-slate-200 rounded-lg">
          <GitBranch className="mx-auto text-slate-400 mb-2" size={24} />
          <p className="text-sm text-slate-600">No changes recorded</p>
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-4 top-3 bottom-3 w-0.5 bg-gray-200" />
          
          <div className="space-y-4">
            {sortedChanges.map((change, index) => {
              const config = changeTypeConfig[change.changeType]
              const Icon = config.icon

              return (
                <div key={index} className="relative flex gap-3">
                  <div className={`relative z-10 flex-shrink-0 w-8 h-8 rounded-full ${config.bgColor} flex items-center justify-center`}>
                    <Icon className={config.color} size={16} />
                  </div>

                  <div className="flex-1 bg-white border border-gray-200 rounded-lg p-3 mt-0.5">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-medium text-gray-900">
                        {change.description}
                      </p>
                      <span className="text-xs text-gray-500 whitespace-nowrap">
                        {formatTimestamp(change.timestamp)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-gray-600">
                      <span>By {change.changedBy}</span>
                      
                      {change.oldValue !== null && change.oldValue !== undefined && (
                        <>
                          <ArrowRight size={12} className="text-gray-400" />
                          <span className="inline-flex items-center gap-1">
                            <span className="text-gray-500">{String(change.oldValue)}</span>
                            <ArrowRight size={10} className="text-gray-400" />
                            <span className="font-medium text-gray-700">{String(change.newValue)}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
