import { useState, useCallback } from 'react'

export function useAccessibilityAnnouncer() {
  const [announcement, setAnnouncement] = useState('')
  const [priority, setPriority] = useState<'polite' | 'assertive'>('polite')
  
  const announce = useCallback((message: string, urgency: 'polite' | 'assertive' = 'polite') => {
    setPriority(urgency)
    setAnnouncement(message)
    
    setTimeout(() => {
      setAnnouncement('')
    }, 1000)
  }, [])
  
  return { announce, announcement, priority }
}
