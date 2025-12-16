'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { ChevronRight, MessageSquare } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface BreadcrumbItem {
  id: number
  title: string
  level: number
}

interface ThreadBreadcrumbProps {
  breadcrumb: BreadcrumbItem[]
  onNavigate: (chatId: number) => void
  className?: string
}

export function ThreadBreadcrumb({
  breadcrumb,
  onNavigate,
  className
}: ThreadBreadcrumbProps) {
  if (breadcrumb.length === 0) {
    return null
  }

  return (
    <div className={cn(
      'flex items-center gap-1 py-2 px-4 bg-gray-50 border-b text-sm overflow-x-auto',
      className
    )}>
      <MessageSquare className="h-4 w-4 text-gray-400 flex-shrink-0" />
      
      {breadcrumb.map((item, index) => (
        <React.Fragment key={item.id}>
          {index > 0 && (
            <ChevronRight className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
          )}
          
          {index === breadcrumb.length - 1 ? (
            <span className="text-gray-900 font-medium truncate">
              {item.title}
            </span>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate(item.id)}
              className="h-auto py-0 px-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 font-normal truncate max-w-[200px]"
            >
              {item.title}
            </Button>
          )}
        </React.Fragment>
      ))}
    </div>
  )
}
