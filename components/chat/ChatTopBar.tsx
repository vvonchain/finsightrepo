'use client'

import React from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Plus, Save, Lightbulb, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ThreadOptionsMenu } from './ThreadOptionsMenu'
import type { ExportMessage } from '@/lib/services/thread-export'

interface ChatTopBarProps {
  onNewChat: () => void
  onSaveChat: () => void
  isChatSaved: boolean
  currentMode: 'pro' | 'insight'
  conversationId?: string
  messages?: ExportMessage[]
  chatTitle?: string
  onClearContext?: () => void
}

export function ChatTopBar({
  onNewChat,
  onSaveChat,
  isChatSaved,
  currentMode,
  conversationId,
  messages = [],
  chatTitle,
  onClearContext
}: ChatTopBarProps) {
  return (
    <div className="bg-white border-b border-gray-200 px-4 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            onClick={onNewChat}
            size="sm"
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </Button>
          
          <Button
            onClick={onSaveChat}
            size="sm"
            className={cn(
              "gap-2",
              isChatSaved && "bg-green-500 hover:bg-green-600 text-white"
            )}
          >
            {isChatSaved ? (
              <>
                <Check className="h-4 w-4" />
                Saved
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save Chat
              </>
            )}
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/insights">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 hover:bg-indigo-50 border-indigo-200 text-indigo-600"
            >
              <Lightbulb className="h-4 w-4" />
              Insights Page
            </Button>
          </Link>
          {messages.length > 0 && (
            <ThreadOptionsMenu
              conversationId={conversationId}
              messages={messages}
              title={chatTitle}
              mode={currentMode}
              onClearContext={onClearContext}
            />
          )}
        </div>
      </div>
    </div>
  )
}
