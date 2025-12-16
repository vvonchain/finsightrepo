'use client'

import { Button } from '@/components/ui/button'
import { MessageSquare } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface InsightCopyToChatButtonProps {
  insightId: number
  insightTitle?: string
}

export function InsightCopyToChatButton({ insightId, insightTitle }: InsightCopyToChatButtonProps) {
  const router = useRouter()

  const handleExplore = () => {
    router.push(`/chat?insightId=${insightId}`)
  }

  return (
    <Button variant="outline" className="gap-2" onClick={handleExplore}>
      <MessageSquare className="h-4 w-4" />
      Explore in Chat
    </Button>
  )
}
