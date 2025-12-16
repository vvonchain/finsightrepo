'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { 
  MoreVertical, 
  Download, 
  Share2, 
  Eraser, 
  Archive,
  FileText,
  FileJson,
  Loader2
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { ThreadExportService, type ExportMessage } from '@/lib/services/thread-export'
import { cn } from '@/lib/utils'

interface ThreadOptionsMenuProps {
  conversationId?: string
  messages: ExportMessage[]
  title?: string
  mode?: string
  onClearContext?: () => void
  onShareThread?: () => void
  className?: string
}

export function ThreadOptionsMenu({
  conversationId,
  messages,
  title,
  mode = 'pro',
  onClearContext,
  onShareThread,
  className
}: ThreadOptionsMenuProps) {
  const [showClearDialog, setShowClearDialog] = useState(false)
  const [isExportingArtifacts, setIsExportingArtifacts] = useState(false)
  const { toast } = useToast()

  const handleDownloadText = () => {
    try {
      ThreadExportService.exportAndDownloadText(messages, {
        title,
        mode,
        messageCount: messages.length
      })
      
      toast({
        title: 'Success',
        description: 'Conversation exported as TXT'
      })
    } catch (error) {
      console.error('[ThreadOptions] Export TXT failed:', error)
      toast({
        title: 'Error',
        description: 'Failed to export conversation',
        variant: 'destructive'
      })
    }
  }

  const handleDownloadJSON = () => {
    try {
      ThreadExportService.exportAndDownloadJSON(messages, {
        title,
        mode,
        messageCount: messages.length
      })
      
      toast({
        title: 'Success',
        description: 'Conversation exported as JSON'
      })
    } catch (error) {
      console.error('[ThreadOptions] Export JSON failed:', error)
      toast({
        title: 'Error',
        description: 'Failed to export conversation',
        variant: 'destructive'
      })
    }
  }

  const handleShareThread = () => {
    if (onShareThread) {
      onShareThread()
    } else {
      // Copy current URL to clipboard
      navigator.clipboard.writeText(window.location.href)
      toast({
        title: 'Link copied',
        description: 'Thread link copied to clipboard'
      })
    }
  }

  const handleClearContext = () => {
    setShowClearDialog(false)
    
    if (onClearContext) {
      onClearContext()
      toast({
        title: 'Context cleared',
        description: 'Conversation context has been reset'
      })
    }
  }

  const handleExportArtifacts = async () => {
    if (!conversationId) {
      toast({
        title: 'Error',
        description: 'No conversation ID available',
        variant: 'destructive'
      })
      return
    }

    try {
      setIsExportingArtifacts(true)
      
      // Call API route to generate and download artifact bundle
      const response = await fetch('/api/chat/artifacts/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          title,
          includeMetadata: true
        })
      })
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || 'Failed to export artifacts')
      }
      
      // Download the ZIP file
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `finsight-artifacts-${conversationId}-${new Date().toISOString().split('T')[0]}.zip`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      
      toast({
        title: 'Success',
        description: 'All artifacts exported as ZIP'
      })
    } catch (error) {
      console.error('[ThreadOptions] Export artifacts failed:', error)
      
      const errorMessage = error instanceof Error && error.message.includes('No artifacts')
        ? 'No artifacts found in this conversation'
        : 'Failed to export artifacts'
      
      toast({
        title: 'Error',
        description: errorMessage,
        variant: 'destructive'
      })
    } finally {
      setIsExportingArtifacts(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn('h-8 w-8 p-0 text-gray-500 hover:text-gray-700', className)}
            aria-label="Thread options"
          >
            <MoreVertical className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onClick={handleDownloadText} className="cursor-pointer">
            <FileText className="mr-2 h-4 w-4" />
            Download as TXT
          </DropdownMenuItem>
          
          <DropdownMenuItem onClick={handleDownloadJSON} className="cursor-pointer">
            <FileJson className="mr-2 h-4 w-4" />
            Download as JSON
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem 
            onClick={handleExportArtifacts} 
            disabled={!conversationId || isExportingArtifacts}
            className="cursor-pointer"
          >
            {isExportingArtifacts ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Archive className="mr-2 h-4 w-4" />
            )}
            Export All Artifacts
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={handleShareThread} className="cursor-pointer">
            <Share2 className="mr-2 h-4 w-4" />
            Share Thread
          </DropdownMenuItem>
          
          {onClearContext && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem 
                onClick={() => setShowClearDialog(true)}
                className="cursor-pointer text-red-600 focus:text-red-600"
              >
                <Eraser className="mr-2 h-4 w-4" />
                Clear Context
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Clear Context Confirmation Dialog */}
      <Dialog open={showClearDialog} onOpenChange={setShowClearDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear Conversation Context?</DialogTitle>
            <DialogDescription>
              This will reset the conversation context and start fresh. Your message history will remain, 
              but the AI will not reference previous messages.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowClearDialog(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleClearContext}>
              Clear Context
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
