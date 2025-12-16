'use client'

import React, { useState, useEffect } from 'react'
import { Clock } from 'lucide-react'

interface ProcessingTimerProps {
  isProcessing: boolean
  onTimeUpdate?: (seconds: number) => void
  className?: string
}

export function ProcessingTimer({ isProcessing, onTimeUpdate, className }: ProcessingTimerProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  useEffect(() => {
    if (isProcessing) {
      setElapsedSeconds(0)
      const interval = setInterval(() => {
        setElapsedSeconds(prev => prev + 1)
      }, 1000)

      return () => clearInterval(interval)
    } else {
      setElapsedSeconds(0)
    }
  }, [isProcessing])

  // Separate useEffect for notifying parent - prevents setState during render
  useEffect(() => {
    if (isProcessing && onTimeUpdate) {
      onTimeUpdate(elapsedSeconds)
    }
  }, [elapsedSeconds, isProcessing, onTimeUpdate])

  if (!isProcessing) return null

  const minutes = Math.floor(elapsedSeconds / 60)
  const seconds = elapsedSeconds % 60
  const timeDisplay = `${minutes}:${seconds.toString().padStart(2, '0')}`

  return (
    <div className={`inline-flex items-center gap-1.5 text-xs text-blue-600 font-medium ${className || ''}`}>
      <Clock className="h-3.5 w-3.5 animate-pulse" />
      <span>{timeDisplay}</span>
    </div>
  )
}
