"use client"

import { RedesignedChat } from "@/components/chat/RedesignedChat"
import { ChatErrorBoundary } from "@/components/chat/ChatErrorBoundary"

export default function ChatClient() {
  return (
    <ChatErrorBoundary>
      <RedesignedChat />
    </ChatErrorBoundary>
  )
}
