import { useEffect } from 'react'

export interface KeyboardShortcutHandlers {
  onNewChat?: () => void
  onFocusSearch?: () => void
  onShowHelp?: () => void
  onEditLastMessage?: () => void
  onRegenerateResponse?: () => void
  onGoToDashboard?: () => void
  onGoToChat?: () => void
  onGoToInsights?: () => void
}

export function useKeyboardShortcuts(handlers: KeyboardShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const isInInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
      
      if (isInInput && !e.metaKey && !e.ctrlKey) {
        return
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        handlers.onFocusSearch?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault()
        handlers.onNewChat?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        handlers.onShowHelp?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault()
        handlers.onFocusSearch?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault()
        handlers.onEditLastMessage?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
        e.preventDefault()
        handlers.onRegenerateResponse?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === '1') {
        e.preventDefault()
        handlers.onGoToDashboard?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === '2') {
        e.preventDefault()
        handlers.onGoToChat?.()
        return
      }
      
      if ((e.ctrlKey || e.metaKey) && e.key === '3') {
        e.preventDefault()
        handlers.onGoToInsights?.()
        return
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handlers])
}
