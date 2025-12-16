'use client'

import React from 'react'
import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'

const DEFAULT_COLORS = [
  { name: 'Blue', value: '#3B82F6' },
  { name: 'Green', value: '#10B981' },
  { name: 'Amber', value: '#F59E0B' },
  { name: 'Red', value: '#EF4444' },
  { name: 'Purple', value: '#8B5CF6' },
  { name: 'Pink', value: '#EC4899' },
  { name: 'Teal', value: '#14B8A6' },
  { name: 'Orange', value: '#F97316' },
  { name: 'Indigo', value: '#6366F1' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Rose', value: '#F43F5E' },
  { name: 'Cyan', value: '#06B6D4' }
]

interface ColorPickerProps {
  selectedColor?: string
  onSelectColor: (color: string) => void
  className?: string
}

export function ColorPicker({ selectedColor = '#3B82F6', onSelectColor, className }: ColorPickerProps) {
  return (
    <div className={cn('space-y-2', className)}>
      <label className="text-sm font-medium text-gray-700">Color</label>
      <div className="grid grid-cols-6 gap-2">
        {DEFAULT_COLORS.map((color) => (
          <button
            key={color.value}
            type="button"
            onClick={() => onSelectColor(color.value)}
            className={cn(
              'w-10 h-10 flex items-center justify-center rounded-lg border-2 transition-all hover:scale-110',
              selectedColor === color.value
                ? 'border-gray-800 scale-110'
                : 'border-transparent hover:border-gray-300'
            )}
            style={{ backgroundColor: color.value }}
            title={color.name}
          >
            {selectedColor === color.value && (
              <Check className="w-5 h-5 text-white drop-shadow-md" />
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
