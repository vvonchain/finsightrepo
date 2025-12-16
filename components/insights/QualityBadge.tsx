import { Badge } from '@/components/ui/badge'
import { CheckCircle, AlertTriangle, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

interface QualityBadgeProps {
  score: number | null | undefined
  className?: string
  showIcon?: boolean
  showScore?: boolean
}

export function QualityBadge({ 
  score, 
  className, 
  showIcon = true,
  showScore = false
}: QualityBadgeProps) {
  // Debug: Show placeholder if no score
  if (score === null || score === undefined) {
    return (
      <Badge variant="outline" className="text-xs text-gray-400">
        -
      </Badge>
    )
  }

  const getQualityConfig = () => {
    if (score >= 90) {
      return {
        label: 'Excellent',
        icon: CheckCircle,
        className: 'bg-green-100 text-green-800 border-green-200'
      }
    } else if (score >= 75) {
      return {
        label: 'Good',
        icon: CheckCircle,
        className: 'bg-blue-100 text-blue-800 border-blue-200'
      }
    } else if (score >= 60) {
      return {
        label: 'Fair',
        icon: AlertTriangle,
        className: 'bg-yellow-100 text-yellow-800 border-yellow-200'
      }
    } else {
      return {
        label: 'Poor',
        icon: XCircle,
        className: 'bg-red-100 text-red-800 border-red-200'
      }
    }
  }

  const config = getQualityConfig()
  const Icon = config.icon

  return (
    <Badge 
      variant="outline" 
      className={cn('text-xs font-medium', config.className, className)}
    >
      {showIcon && <Icon className="w-3 h-3 mr-1" />}
      {showScore ? `${score}/100` : config.label}
    </Badge>
  )
}
