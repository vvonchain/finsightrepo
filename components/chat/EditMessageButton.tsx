'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'

interface EditMessageButtonProps {
  messageId: string
  currentContent: string
  onStartEdit: (messageId: string, currentContent: string) => void
  disabled?: boolean
  className?: string
}

export function EditMessageButton({
  messageId,
  currentContent,
  onStartEdit,
  disabled = false,
  className
}: EditMessageButtonProps) {
  const handleEdit = () => {
    if (disabled) return
    onStartEdit(messageId, currentContent)
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleEdit}
            disabled={disabled}
            className={cn(
              "h-8 w-8 p-0 hover:bg-gray-100",
              className
            )}
          >
            <Pencil className="h-4 w-4 text-gray-600" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <p>Edit and regenerate response</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
