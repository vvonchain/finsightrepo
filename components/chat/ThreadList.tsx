'use client'

import React, { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { MessageSquare, ChevronDown, ChevronRight } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import type { SavedChat } from '@/lib/storage/database-chat-storage'

interface ThreadListProps {
  messageId: string
  onThreadClick: (threadId: number) => void
  initialThreadCount?: number
  className?: string
}

export function ThreadList({
  messageId,
  onThreadClick,
  initialThreadCount = 0,
  className
}: ThreadListProps) {
  const [threads, setThreads] = useState<SavedChat[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [threadCount, setThreadCount] = useState(initialThreadCount)

  useEffect(() => {
    if (isOpen && threads.length === 0) {
      loadThreads()
    }
  }, [isOpen])

  const loadThreads = async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/chat/threads?messageId=${messageId}`)
      const data = await response.json()
      
      if (data.success) {
        setThreads(data.threads)
        setThreadCount(data.count)
      }
    } catch (error) {
      console.error('[ThreadList] Failed to load threads:', error)
    } finally {
      setIsLoading(false)
    }
  }

  if (threadCount === 0) {
    return null
  }

  return (
    <Collapsible 
      open={isOpen} 
      onOpenChange={setIsOpen}
      className={className}
    >
      <CollapsibleTrigger asChild>
        <Button 
          variant="ghost" 
          size="sm"
          className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 h-7 px-2 mt-2"
        >
          <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
          <span className="text-sm">
            {threadCount} {threadCount === 1 ? 'thread' : 'threads'}
          </span>
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 ml-1.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 ml-1.5" />
          )}
        </Button>
      </CollapsibleTrigger>
      
      <CollapsibleContent className="mt-2 space-y-2">
        {isLoading ? (
          <div className="p-3 border rounded-lg bg-gray-50">
            <p className="text-xs text-gray-500">Loading threads...</p>
          </div>
        ) : threads.length > 0 ? (
          threads.map(thread => {
            const firstMessage = thread.messages[0]?.content || 'No messages yet'
            
            return (
              <div
                key={thread.id}
                className="p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => onThreadClick(thread.id)}
              >
                <div className="flex items-center gap-2 mb-1">
                  <MessageSquare className="h-3 w-3 text-gray-500 flex-shrink-0" />
                  <span className="font-medium text-sm text-gray-900 truncate">
                    {thread.title}
                  </span>
                </div>
                
                <p className="text-xs text-gray-600 line-clamp-2 mb-1">
                  {firstMessage}
                </p>
                
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <span>
                    {formatDistanceToNow(new Date(thread.createdAt), { addSuffix: true })}
                  </span>
                  {thread.messages.length > 0 && (
                    <>
                      <span>•</span>
                      <span>{thread.messages.length} {thread.messages.length === 1 ? 'message' : 'messages'}</span>
                    </>
                  )}
                </div>
              </div>
            )
          })
        ) : (
          <div className="p-3 border rounded-lg bg-gray-50">
            <p className="text-xs text-gray-500">No threads found</p>
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
