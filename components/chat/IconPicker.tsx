'use client'

import React from 'react'
import { cn } from '@/lib/utils'

const DEFAULT_ICONS = [
  '📁', '💼', '📊', '💰', '🎯', '⚡', '🔍',
  '📈', '🏢', '🛠️', '📋', '💡', '🔔', '⭐',
  '📌', '🎨', '🚀', '💻', '📝', '🔧', '📦'
]

interface IconPickerProps {
  selectedIcon?: string
  onSelectIcon: (icon: string) => void
  className?: string
}

export function IconPicker({ selectedIcon, onSelectIcon, className }: IconPickerProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <label className="text-sm font-medium text-gray-700">Icon</label>
      <div className="grid grid-cols-7 gap-2">
        {DEFAULT_ICONS.map((icon) => (
          <button
            key={icon}
            type="button"
            onClick={() => onSelectIcon(icon)}
            className={cn(
              'w-10 h-10 flex items-center justify-center text-xl rounded-lg border-2 transition-all hover:scale-110',
              selectedIcon === icon
                ? 'border-blue-500 bg-blue-50 scale-110'
                : 'border-gray-200 hover:border-gray-300 bg-white'
            )}
          >
            {icon}
          </button>
        ))}
      </div>
    </div>
  )
}
