'use client'

import React, { useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface KeyboardShortcut {
  key: string
  description: string
  category: 'Global' | 'Chat' | 'Search' | 'Navigation'
}

const shortcuts: KeyboardShortcut[] = [
  { key: 'Ctrl + K', description: 'Focus search', category: 'Global' },
  { key: 'Ctrl + N', description: 'New chat', category: 'Global' },
  { key: 'Ctrl + /', description: 'Show keyboard shortcuts', category: 'Global' },
  { key: 'Esc', description: 'Close modal/Cancel editing', category: 'Global' },
  
  { key: 'Enter', description: 'Send message', category: 'Chat' },
  { key: 'Shift + Enter', description: 'New line in message', category: 'Chat' },
  { key: 'Ctrl + E', description: 'Edit last user message', category: 'Chat' },
  { key: 'Ctrl + R', description: 'Regenerate last response', category: 'Chat' },
  
  { key: 'Ctrl + F', description: 'Focus chat search', category: 'Search' },
  
  { key: 'Ctrl + 1', description: 'Go to Dashboard', category: 'Navigation' },
  { key: 'Ctrl + 2', description: 'Go to Chat', category: 'Navigation' },
  { key: 'Ctrl + 3', description: 'Go to Insights', category: 'Navigation' },
]

interface KeyboardShortcutsHelpProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function KeyboardShortcutsHelp({ open, onOpenChange }: KeyboardShortcutsHelpProps) {
  const groupedShortcuts = useMemo(() => {
    const grouped: Record<string, KeyboardShortcut[]> = {}
    
    shortcuts.forEach(shortcut => {
      if (!grouped[shortcut.category]) {
        grouped[shortcut.category] = []
      }
      grouped[shortcut.category].push(shortcut)
    })
    
    return grouped
  }, [])

  const isMac = useMemo(() => {
    if (typeof window === 'undefined') return false
    return navigator.platform.toUpperCase().indexOf('MAC') >= 0
  }, [])

  const formatKey = (key: string) => {
    if (isMac) {
      return key.replace(/Ctrl/g, '⌘').replace(/Alt/g, '⌥').replace(/Shift/g, '⇧')
    }
    return key
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className="max-w-2xl max-h-[80vh] overflow-y-auto"
        aria-labelledby="shortcuts-title"
        aria-describedby="shortcuts-description"
      >
        <DialogHeader>
          <DialogTitle id="shortcuts-title">Keyboard Shortcuts</DialogTitle>
          <DialogDescription id="shortcuts-description">
            Speed up your workflow with these shortcuts
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-4" role="list" aria-label="Keyboard shortcuts grouped by category">
          {Object.entries(groupedShortcuts).map(([category, categoryShortcuts]) => (
            <div key={category} role="listitem">
              <h3 className="font-medium mb-3 text-gray-900" id={`category-${category.toLowerCase()}`}>
                {category}
              </h3>
              <div className="space-y-2" role="list" aria-labelledby={`category-${category.toLowerCase()}`}>
                {categoryShortcuts.map((shortcut) => (
                  <div 
                    key={shortcut.key} 
                    role="listitem"
                    className="flex justify-between items-center py-2 px-3 rounded-md hover:bg-gray-50"
                  >
                    <span className="text-sm text-gray-700">{shortcut.description}</span>
                    <kbd 
                      className="px-2.5 py-1.5 text-xs font-semibold bg-gray-100 text-gray-800 border border-gray-300 rounded shadow-sm"
                      aria-label={`Keyboard shortcut: ${formatKey(shortcut.key)}`}
                    >
                      {formatKey(shortcut.key)}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t text-xs text-gray-500 text-center" role="note">
          Press <kbd className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-gray-700" aria-label="Escape key">Esc</kbd> to close this dialog
        </div>
      </DialogContent>
    </Dialog>
  )
}
