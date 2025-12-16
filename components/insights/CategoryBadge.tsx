import React from 'react'
import { Badge } from '@/components/ui/badge'
import { Users, DollarSign, Zap, AlertTriangle, Lightbulb } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CategoryBadgeProps {
  category: string
  className?: string
  showIcon?: boolean
}

export function CategoryBadge({ category, className, showIcon = true }: CategoryBadgeProps) {
  const getCategoryConfig = () => {
    switch (category) {
      case 'Suppliers':
        return {
          label: 'Suppliers',
          icon: Users,
          className: 'bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-900/20 dark:text-cyan-400 dark:border-cyan-800'
        }
      case 'Spending':
        return {
          label: 'Spending',
          icon: DollarSign,
          className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800'
        }
      case 'Efficiency':
        return {
          label: 'Efficiency',
          icon: Zap,
          className: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800'
        }
      case 'Risk':
        return {
          label: 'Risk',
          icon: AlertTriangle,
          className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800'
        }
      default:
        return {
          label: category || 'Insight',
          icon: Lightbulb,
          className: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-900/20 dark:text-gray-400 dark:border-gray-800'
        }
    }
  }

  const config = getCategoryConfig()
  const Icon = config?.icon || Lightbulb

  return (
    <Badge variant="outline" className={cn(config.className, className)}>
      {showIcon && <Icon className="w-3 h-3" />}
      {config.label}
    </Badge>
  )
}

export function getCategoryIcon(category: string) {
  switch (category) {
    case 'Suppliers':
      return Users
    case 'Spending':
      return DollarSign
    case 'Efficiency':
      return Zap
    case 'Risk':
      return AlertTriangle
    default:
      return Lightbulb
  }
}
