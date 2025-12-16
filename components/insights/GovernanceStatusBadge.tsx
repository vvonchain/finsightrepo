import { GovernanceStatus } from '@/lib/types/insights'

interface GovernanceStatusBadgeProps {
  status: GovernanceStatus
  showLabel?: boolean
  size?: 'sm' | 'md'
}

export function GovernanceStatusBadge({ status, showLabel = true, size = 'md' }: GovernanceStatusBadgeProps) {
  const statusConfig = {
    draft: {
      label: 'Draft',
      color: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: '',
      description: 'AI-generated, needs review'
    },
    under_review: {
      label: 'Under Review',
      color: 'bg-amber-100 text-amber-700 border-amber-200',
      icon: '',
      description: 'Assigned to executive for validation'
    },
    approved: {
      label: 'Approved',
      color: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      icon: '',
      description: 'Validated by stakeholder, actionable'
    },
    archived: {
      label: 'Archived',
      color: 'bg-gray-100 text-gray-500 border-gray-200',
      icon: '',
      description: 'Completed or no longer relevant'
    },
    flagged: {
      label: 'Flagged',
      color: 'bg-red-100 text-red-700 border-red-200',
      icon: '',
      description: 'Data quality concerns or outdated'
    }
  }

  const config = statusConfig[status] || statusConfig.draft
  const sizeClasses = size === 'sm' ? 'text-xs px-2 py-0.5' : 'text-sm px-3 py-1'

  return (
    <div 
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${config.color} ${sizeClasses}`}
      title={config.description}
    >
      <span>{config.icon}</span>
      {showLabel && <span>{config.label}</span>}
    </div>
  )
}
