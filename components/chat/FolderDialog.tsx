'use client'

import React, { useState, useEffect, useRef } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { IconPicker } from './IconPicker'
import { ColorPicker } from './ColorPicker'
import { Loader2 } from 'lucide-react'

interface ChatFolder {
  id: number
  name: string
  icon?: string
  color?: string
  position: number
}

interface FolderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  folder?: ChatFolder | null
  onSave: (folder: { name: string; icon: string; color: string }) => Promise<void>
}

export function FolderDialog({ open, onOpenChange, folder, onSave }: FolderDialogProps) {
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('📁')
  const [color, setColor] = useState('#3B82F6')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      if (folder) {
        setName(folder.name)
        setIcon(folder.icon || '📁')
        setColor(folder.color || '#3B82F6')
      } else {
        setName('')
        setIcon('📁')
        setColor('#3B82F6')
      }
      setError('')
    }
  }, [open, folder])

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Folder name is required')
      return
    }

    setIsSaving(true)
    setError('')

    try {
      await onSave({
        name: name.trim(),
        icon,
        color
      })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save folder')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent 
        className="sm:max-w-[500px]"
        aria-labelledby="folder-dialog-title"
        aria-describedby="folder-dialog-description"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          setTimeout(() => nameInputRef.current?.focus(), 0)
        }}
      >
        <DialogHeader>
          <DialogTitle id="folder-dialog-title">
            {folder ? 'Edit Folder' : 'Create New Folder'}
          </DialogTitle>
          <p id="folder-dialog-description" className="sr-only">
            {folder ? 'Edit folder name, icon, and color' : 'Create a new folder to organize your chats'}
          </p>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="folder-name">Folder Name</Label>
            <Input
              ref={nameInputRef}
              id="folder-name"
              placeholder="Enter folder name..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isSaving) {
                  handleSave()
                } else if (e.key === 'Escape') {
                  onOpenChange(false)
                }
              }}
              disabled={isSaving}
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? 'folder-error' : undefined}
            />
          </div>

          <IconPicker
            selectedIcon={icon}
            onSelectIcon={setIcon}
          />

          <ColorPicker
            selectedColor={color}
            onSelectColor={setColor}
          />

          {error && (
            <div 
              id="folder-error"
              role="alert"
              className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
            aria-label="Cancel and close dialog"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSaving || !name.trim()}
            aria-label={folder ? 'Update folder' : 'Create new folder'}
          >
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {folder ? 'Update' : 'Create'} Folder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
