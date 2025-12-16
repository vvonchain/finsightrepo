'use client'

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { 
  Send, 
  Loader2, 
  Brain, 
  Sparkles,
  User,
  Zap,
  StopCircle,
  Menu,
  X,
  LayoutDashboard,
  Home,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Plus
} from 'lucide-react'
import { StreamParser } from '@/lib/utils/stream-parser'
import type {
  ThinkingEvent,
  ToolCallEvent,
  ArtifactEvent,
  CitationEvent,
  FollowUpQuestionsEvent,
} from '@/lib/types/streaming-events'
import { cn } from '@/lib/utils'
import { formatCurrency } from '@/lib/utils/format'
import { unifiedStorage } from '@/lib/storage/unified-storage'
import { useToast } from '@/hooks/use-toast'
import { useChatStore } from '@/lib/stores/chat-store'
import type { FileAttachment } from '@/lib/stores/chat-store'
import { SavedChatsSidebar } from './SavedChatsSidebar'
import { ChatTopBar } from './ChatTopBar'
import { ChatHomePage } from './ChatHomePage'
import { ExampleQueries } from './ExampleQueries'
import { playSuccessSound, playErrorSound, initAudioContext } from '@/lib/utils/notification-sound'
import { RetryButton } from './RetryButton'
import { RegenerateButton } from './RegenerateButton'
import { EditMessageButton } from './EditMessageButton'
import { retryService } from '@/lib/services/retry-service'
import { KeyboardShortcutsHelp } from './KeyboardShortcutsHelp'
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useAccessibilityAnnouncer } from '@/hooks/useAccessibilityAnnouncer'
import { CodeBlock } from './CodeBlock'
import { MermaidDiagram } from './MermaidDiagram'
import { InlineCitation } from './InlineCitation'
import { SourcesPanel, type Source } from './SourcesPanel'
import { SuggestionPills } from './SuggestionPills'
import { ResponseActionsBar } from './ResponseActionsBar'
import { ThreadBreadcrumb, type BreadcrumbItem } from './ThreadBreadcrumb'
import { ThreadList } from './ThreadList'
import type { ExportMessage } from '@/lib/services/thread-export'
import { DeepDiveBanner, type DeepDiveData } from './DeepDiveBanner'
import { InsightSummaryPanel } from './InsightSummaryPanel'
import { InsightsDropdown } from './InsightsDropdown'

const ProcessingTimer = dynamic(() => import('@/components/chat/ProcessingTimer').then(mod => mod.ProcessingTimer), {
  loading: () => <div className="h-4 w-12 bg-gray-100 animate-pulse rounded" />,
  ssr: false
})

const ProcessingStatus = dynamic(() => import('@/components/chat/ProcessingStatus').then(mod => mod.ProcessingStatus), {
  loading: () => <div className="h-6 w-32 bg-gray-100 animate-pulse rounded-full" />,
  ssr: false
})

const MessageFeedback = dynamic(() => import('@/components/chat/MessageFeedback').then(mod => mod.MessageFeedback), {
  loading: () => <div className="h-7 w-16 bg-gray-100 animate-pulse rounded" />,
  ssr: false
})

const QueryFeedback = dynamic(() => import('@/components/chat/query-feedback').then(mod => mod.QueryFeedback), {
  loading: () => <div className="h-6 w-40 bg-gray-100 animate-pulse rounded" />,
  ssr: false
})

const ArtifactRenderer = dynamic(() => import('@/components/artifacts/ArtifactRenderer').then(mod => mod.ArtifactRenderer), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-32" />,
  ssr: false
})

const EnhancedMarkdown = dynamic(() => import('@/components/ui/enhanced-markdown').then(mod => ({ default: mod.EnhancedMarkdown })), {
  loading: () => <div className="animate-pulse bg-gray-50 rounded p-2 h-16" />,
  ssr: false
})

const renderMessageContent = (content: string): React.ReactElement => {
  // Use EnhancedMarkdown for consistent rendering with diagrams and better formatting
  return (
    <EnhancedMarkdown 
      content={content} 
      enableDiagrams={true}
      className="text-[15px] leading-relaxed"
    />
  )
}

// Message interface is defined in lib/stores/chat-store.ts
type Message = import('@/lib/stores/chat-store').Message

export function RedesignedChat() {
  const searchParams = useSearchParams()
  const router = useRouter()
  
  // Use chat store for all state management
  const messages = useChatStore((state) => state.messages)
  const setMessages = useChatStore((state) => state.setMessages)
  const addMessage = useChatStore((state) => state.addMessage)
  const updateMessage = useChatStore((state) => state.updateMessage)
  const clearMessages = useChatStore((state) => state.clearMessages)
  
  const input = useChatStore((state) => state.input)
  const setInput = useChatStore((state) => state.setInput)
  
  const attachments = useChatStore((state) => state.attachments)
  const addAttachment = useChatStore((state) => state.addAttachment)
  const removeAttachment = useChatStore((state) => state.removeAttachment)
  const clearAttachments = useChatStore((state) => state.clearAttachments)
  
  const isLoading = useChatStore((state) => state.isLoading)
  const setIsLoading = useChatStore((state) => state.setIsLoading)
  
  const persona = useChatStore((state) => state.persona)
  const setPersona = useChatStore((state) => state.setPersona)
  
  const processingStage = useChatStore((state) => state.processingStage)
  const setProcessingStage = useChatStore((state) => state.setProcessingStage)
  
  const streamingThinkingSteps = useChatStore((state) => state.streamingThinkingSteps)
  const setStreamingThinkingSteps = useChatStore((state) => state.setStreamingThinkingSteps)
  
  const streamingThinkingSummary = useChatStore((state) => state.streamingThinkingSummary)
  const setStreamingThinkingSummary = useChatStore((state) => state.setStreamingThinkingSummary)
  
  const currentConversationId = useChatStore((state) => state.currentConversationId)
  const setCurrentConversationId = useChatStore((state) => state.setCurrentConversationId)
  
  const currentChatId = useChatStore((state) => state.currentChatId)
  const setCurrentChatId = useChatStore((state) => state.setCurrentChatId)
  
  const isChatSaved = useChatStore((state) => state.isChatSaved)
  const setIsChatSaved = useChatStore((state) => state.setIsChatSaved)
  
  const activeInsightContext = useChatStore((state) => state.activeInsightContext)
  const setActiveInsightContext = useChatStore((state) => state.setActiveInsightContext)
  
  // Insight Mode (Task 7, 8, 11)
  const activeInsightId = useChatStore((state) => state.activeInsightId)
  const activateInsightMode = useChatStore((state) => state.activateInsightMode)
  const deactivateInsightMode = useChatStore((state) => state.deactivateInsightMode)
  const fullInsightContext = useChatStore((state) => state.fullInsightContext)
  
  const editingMessageId = useChatStore((state) => state.editingMessageId)
  const setEditingMessageId = useChatStore((state) => state.setEditingMessageId)
  
  const editedContent = useChatStore((state) => state.editedContent)
  const setEditedContent = useChatStore((state) => state.setEditedContent)
  
  const failedMessages = useChatStore((state) => state.failedMessages)
  const setFailedMessage = useChatStore((state) => state.setFailedMessage)
  const removeFailedMessage = useChatStore((state) => state.removeFailedMessage)
  
  const historySidebarCollapsed = useChatStore((state) => state.historySidebarCollapsed)
  const setHistorySidebarCollapsed = useChatStore((state) => state.setHistorySidebarCollapsed)
  
  const mobileSidebarOpen = useChatStore((state) => state.mobileSidebarOpen)
  const setMobileSidebarOpen = useChatStore((state) => state.setMobileSidebarOpen)
  
  const artifactsPanelCollapsed = useChatStore((state) => state.artifactsPanelCollapsed)
  const setArtifactsPanelCollapsed = useChatStore((state) => state.setArtifactsPanelCollapsed)
  
  const highlightedArtifactId = useChatStore((state) => state.highlightedArtifactId)
  const setHighlightedArtifactId = useChatStore((state) => state.setHighlightedArtifactId)
  
  // Local state that doesn't need to be in store
  const [showKeyboardHelp, setShowKeyboardHelp] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)
  const [showThreadDialog, setShowThreadDialog] = useState(false)
  const [threadTitle, setThreadTitle] = useState('')
  const [selectedMessageForThread, setSelectedMessageForThread] = useState<Message | null>(null)
  const [threadBreadcrumb, setThreadBreadcrumb] = useState<BreadcrumbItem[]>([])
  const [isLoadingSession, setIsLoadingSession] = useState(false)
  const [lastLoadedSessionId, setLastLoadedSessionId] = useState<number | null>(null)
  const [isMounted, setIsMounted] = useState(false)
  
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const scrollViewportRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const sessionAbortControllerRef = useRef<AbortController | null>(null)
  const timeoutIdRef = useRef<NodeJS.Timeout | null>(null)
  const isUserInitiatedAbortRef = useRef<boolean>(false)
  const sidebarRef = useRef<{ focusSearch: () => void }>(null)
  const shouldAutoScrollRef = useRef<boolean>(true)
  const { toast } = useToast()
  const { announce, announcement } = useAccessibilityAnnouncer()
  
  // Performance optimization: Memoize expensive computations
  const lastUserMessage = useMemo(() => {
    return messages.findLast(m => m.role === 'user')
  }, [messages])

  const lastAssistantMessage = useMemo(() => {
    return messages.findLast(m => m.role === 'assistant')
  }, [messages])

  /**
   * SCROLL BEHAVIOR SYSTEM:
   * - Auto-scrolls to bottom when new messages arrive IF user is near bottom
   * - Disables auto-scroll when user manually scrolls up to read history
   * - Re-enables auto-scroll when user scrolls back near bottom OR sends new message
   * - Prevents frustrating "forced scroll" behavior while user reads old messages
   * 
   * Key variables:
   * - shouldAutoScrollRef: Controls whether to auto-scroll (true = yes, false = no)
   * - isUserNearBottom(): Checks if user is within 100px of bottom
   * - Scroll event listener: Tracks user scroll behavior in real-time
   */
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  const isUserNearBottom = useCallback((): boolean => {
    const viewport = scrollViewportRef.current
    if (!viewport) return true
    
    const threshold = 100
    const { scrollTop, scrollHeight, clientHeight } = viewport
    return scrollHeight - scrollTop <= clientHeight + threshold
  }, [])

  useEffect(() => {
    if (shouldAutoScrollRef.current || isUserNearBottom()) {
      scrollToBottom()
      shouldAutoScrollRef.current = false
    }
  }, [messages, scrollToBottom, isUserNearBottom])

  // Track user scroll behavior to disable auto-scroll when user scrolls up
  useEffect(() => {
    const viewport = scrollViewportRef.current
    if (!viewport) return
    
    const handleScroll = () => {
      // If user scrolls up (not near bottom), disable auto-scroll
      if (!isUserNearBottom()) {
        shouldAutoScrollRef.current = false
      } else {
        // User scrolled back near bottom, re-enable auto-scroll
        shouldAutoScrollRef.current = true
      }
    }
    
    viewport.addEventListener('scroll', handleScroll, { passive: true })
    
    return () => {
      viewport.removeEventListener('scroll', handleScroll)
    }
  }, [isUserNearBottom])

  useEffect(() => {
    setIsMounted(true)
    const newId = unifiedStorage.generateChatId()
    setCurrentConversationId(newId)
    
    // ALWAYS default to Pro mode on chat entry (no insight pre-selection)
    setPersona('pro')
    deactivateInsightMode()
    console.log('[Chat] Initialized with Pro mode (no insight pre-selection)')
  }, [])
  
  // Listen for insertChatQuery events from SimpleEvidenceTable recommended queries
  useEffect(() => {
    const handleInsertQuery = (event: CustomEvent<{ query: string }>) => {
      if (event.detail?.query) {
        setInput(event.detail.query)
        // Focus the input field
        inputRef.current?.focus()
      }
    }
    
    window.addEventListener('insertChatQuery' as any, handleInsertQuery)
    
    return () => {
      window.removeEventListener('insertChatQuery' as any, handleInsertQuery)
    }
  }, [])
  
  // Extract all artifacts from messages for navigation
  const allArtifacts = useMemo(() => {
    return messages
      .filter(m => m.role === 'assistant' && m.artifacts && m.artifacts.length > 0)
      .flatMap(m => m.artifacts || [])
  }, [messages])
  
  // Create artifact mapping: artifact index -> {messageId, artifactIdx}
  const artifactMapping = useMemo(() => {
    const mapping = new Map<number, { messageId: string; artifactIdx: number }>()
    let globalIndex = 0
    
    messages.forEach((message) => {
      if (message.role === 'assistant' && message.artifacts && message.artifacts.length > 0) {
        message.artifacts.forEach((_, artifactIdx) => {
          mapping.set(globalIndex, { messageId: message.id, artifactIdx })
          globalIndex++
        })
      }
    })
    
    return mapping
  }, [messages])

  // URL ?insightId parameter handling - Display structured summary
  useEffect(() => {
    const insightId = searchParams.get('insightId')
    
    if (insightId && messages.length === 0) {
      console.log(`[Chat] Loading structured summary for insight ${insightId}`)
      
      // Fetch structured summary and display it
      fetch(`/api/insights/${insightId}/structured-summary`)
        .then(res => res.json())
        .then(data => {
          if (data.success && data.summary) {
            const summary = data.summary
            
            // Build formatted response
            const responseContent = `## ${summary.title}

**Category:** ${summary.category?.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) || 'Cost Optimization'}
**Savings Opportunity:** ${summary.businessContext?.savingsRange || 'N/A'}
**Baseline Spend:** ${summary.businessContext?.baseline || 'N/A'}
**Confidence:** ${summary.businessContext?.confidence || 85}%

### Business Context
${summary.businessContext?.description || ''}

### Key Findings
${(summary.keyFindings || []).map((f: string, i: number) => `${i + 1}. ${f}`).join('\n')}

### Strategic Recommendations
${(summary.recommendations || []).map((r: string, i: number) => `${i + 1}. ${r}`).join('\n')}

---

**Explore further:**
${(summary.exploratoryQuestions || []).map((q: string) => `• ${q}`).join('\n')}`

            // Add as assistant message
            const assistantMessage: Message = {
              id: `insight-${insightId}-${Date.now()}`,
              role: 'assistant',
              content: responseContent,
              persona: 'pro',
              timestamp: new Date(),
              insightId: parseInt(insightId),
              insightTitle: summary.title
            }
            
            setMessages([assistantMessage])
          }
        })
        .catch(err => {
          console.error('[Chat] Failed to load structured summary:', err)
        })
      
      // Clear the URL parameter
      router.replace('/chat', { scroll: false })
    }
  }, [searchParams, router, messages.length])

  // Initialize audio context on first user interaction
  useEffect(() => {
    const handleInteraction = () => {
      initAudioContext()
      document.removeEventListener('click', handleInteraction)
    }
    document.addEventListener('click', handleInteraction)
    return () => document.removeEventListener('click', handleInteraction)
  }, [])

  // Auto-save chat on first complete exchange (user + assistant messages)
  useEffect(() => {
    const hasUserMessage = messages.some(m => m.role === 'user')
    const hasAssistantMessage = messages.some(m => m.role === 'assistant' && m.content && !m.error)
    
    if (hasUserMessage && hasAssistantMessage && !isChatSaved && !isLoading && messages.length >= 2) {
      const autoSaveChat = async () => {
        try {
          console.log('[Chat] Auto-saving first conversation exchange...')
          const response = await fetch('/api/chat/sessions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: messages.find(m => m.role === 'user')?.content?.substring(0, 100) || 'New Chat',
              messages: messages.map(m => ({
                role: m.role,
                content: m.content,
                persona: m.persona,
                isSystemMessage: m.isSystemMessage || false
              })),
              mode: persona,
              folder: 'default',
              category: 'general'
            })
          })

          const data = await response.json()

          if (data.success && data.chat) {
            setIsChatSaved(true)
            setCurrentChatId(data.chat.id)
            console.log(`[Chat] Auto-saved chat with ID: ${data.chat.id}`)
          }
        } catch (error) {
          console.error('[Chat] Auto-save failed:', error)
        }
      }
      
      autoSaveChat()
    }
  }, [messages, isChatSaved, isLoading, persona, setIsChatSaved, setCurrentChatId])

  // Handle session URL parameter to load saved chats
  useEffect(() => {
    const sessionId = searchParams.get('session')
    
    if (sessionId && !isLoadingSession) {
      const chatId = parseInt(sessionId)
      
      if (isNaN(chatId)) {
        console.error('[Chat] Invalid session ID in URL parameter:', sessionId)
        toast({
          title: 'Error',
          description: 'Invalid chat session ID',
          variant: 'destructive'
        })
        return
      }
      
      // Only load if this is a different session than what's currently loaded
      if (chatId !== lastLoadedSessionId) {
        console.log(`[Chat] Loading saved session ${chatId} from URL parameter`)
        // Cancel any in-flight session fetch
        if (sessionAbortControllerRef.current) {
          sessionAbortControllerRef.current.abort()
        }
        loadSavedChat(chatId)
      }
    }
  }, [searchParams, isLoadingSession, lastLoadedSessionId, toast])

  /**
   * Load a saved chat session from the database
   * @param chatId - The ID of the saved chat to load
   */
  const loadSavedChat = async (chatId: number) => {
    // Create new abort controller for this fetch
    const controller = new AbortController()
    sessionAbortControllerRef.current = controller
    
    try {
      setIsLoadingSession(true)
      console.log(`[Chat] Fetching saved chat session ${chatId}`)
      
      const response = await fetch(`/api/chat/sessions/${chatId}`, {
        signal: controller.signal
      })
      
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Chat session not found')
        } else if (response.status === 401 || response.status === 403) {
          throw new Error('You do not have access to this chat')
        } else {
          throw new Error('Failed to load chat session')
        }
      }

      const data = await response.json()
      
      if (!data.success || !data.chat) {
        throw new Error(data.error || 'Failed to load chat session')
      }

      const chat = data.chat
      console.log(`[Chat] Successfully loaded chat: "${chat.title}" with ${chat.messages?.length || 0} messages`)
      
      // Hydrate messages with proper type conversion
      // FORCE Pro mode persona - ignore saved persona to enforce mandatory default
      // Ensure msg.id is always a string for stable React keys
      const loadedMessages: Message[] = (chat.messages || []).map((msg: any) => ({
        id: String(msg.id ?? Date.now()),
        role: msg.role,
        content: msg.content,
        persona: 'pro', // ALWAYS Pro mode
        timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
        artifacts: msg.artifacts || [],
        citations: msg.citations || [],
        thinkingSteps: msg.thinkingSteps || [],
        thinkingSummary: msg.thinkingSummary,
        followUpQuestions: msg.followUpQuestions,
        sources: msg.sources || [],
        suggestions: msg.suggestions || [],
        originalQuery: msg.originalQuery,
        error: msg.error,
        retryCount: msg.retryCount || 0,
        isSystemMessage: msg.isSystemMessage || false
      }))

      // Set all the state
      setMessages(loadedMessages)
      setPersona('pro') // ALWAYS Pro mode - ignore saved mode
      setCurrentChatId(chatId)
      setLastLoadedSessionId(chatId) // Track this session to prevent duplicate loads
      setIsChatSaved(true)

      // Clear the session parameter from URL to prevent re-loading
      router.replace('/chat', { scroll: false })

      toast({
        title: 'Chat Loaded',
        description: `"${chat.title}" has been loaded successfully`
      })

      // Announce for accessibility
      announce(`Chat "${chat.title}" loaded with ${loadedMessages.length} messages`)
      
    } catch (error) {
      // Ignore abort errors (when user clicks another chat quickly)
      if (error instanceof Error && error.name === 'AbortError') {
        console.log('[Chat] Session load aborted (user navigated to another chat)')
        return
      }
      
      console.error('[Chat] Failed to load saved chat:', error)
      
      const errorMessage = error instanceof Error ? error.message : 'Failed to load chat session'
      
      toast({
        title: 'Error Loading Chat',
        description: errorMessage,
        variant: 'destructive'
      })

      // Clear the invalid session parameter
      router.replace('/chat', { scroll: false })
      
    } finally {
      setIsLoadingSession(false)
      sessionAbortControllerRef.current = null
    }
  }

  const sendMessage = async (
    userMessageContent: string, 
    messagePersona: 'pro' | 'insight' = 'pro',
    retryAttempt: number = 0,
    action: 'new' | 'regenerate' | 'rerun' = 'new'
  ) => {
    setIsLoading(true)
    
    // Use persona from parameter (Pro or Insight mode)
    // Default to Pro if not specified
    messagePersona = messagePersona || 'pro'
    
    abortControllerRef.current = new AbortController()

    // Set timeout for Pro mode (3 minutes)
    const timeoutMs = 180000
    timeoutIdRef.current = setTimeout(() => {
      if (abortControllerRef.current) {
        console.log(`[Timeout] Query exceeded ${timeoutMs/1000}s limit for ${persona} persona`)
        abortControllerRef.current.abort()
      }
    }, timeoutMs)

    try {
      // ALWAYS route to chat endpoint (never to insight endpoint)
      // Use Agent Network endpoint for better temporal query routing
      // Set NEXT_PUBLIC_USE_AGENT_NETWORK=true to enable, or false to use legacy endpoint
      const useAgentNetwork = process.env.NEXT_PUBLIC_USE_AGENT_NETWORK === 'true'
      const endpoint = useAgentNetwork ? '/api/chat/network' : '/api/chat'
      
      console.log(`[Chat] Routing to chat endpoint: ${endpoint} (persona: ${messagePersona})`)
      
      // Get full insight context if in Insight mode
      const requestBody: any = {
        message: userMessageContent,
        persona: messagePersona,
        threadId: currentConversationId,
        action: action,
        conversationHistory: messages.slice(-4).map(m => ({
          role: m.role,
          content: m.content
        }))
      }
      
      // Include full insight context when in Insight mode
      if (messagePersona === 'insight' && fullInsightContext) {
        requestBody.fullInsightContext = fullInsightContext
        console.log(`[Chat] Including full insight context for Insight #${fullInsightContext.insight.id}`)
      }
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: abortControllerRef.current.signal
      })

      if (!response.ok) {
        const errorText = await response.text()
        if (response.status === 500 || response.status === 503) {
          throw new Error('Server error - please try again')
        } else if (response.status === 408 || response.status === 504) {
          throw new Error('Response timed out')
        } else {
          throw new Error(`API error: ${response.status}`)
        }
      }

      // Check if response is JSON (async job) or streaming
      const contentType = response.headers.get('Content-Type')
      
      if (contentType?.includes('application/json')) {
        // Handle async job response (Executive persona)
        const jobData = await response.json()
        
        if (jobData.type === 'job_started') {
          // Show loading message
          setMessages(prev => [...prev, {
            id: Date.now().toString(),
            role: 'assistant',
            content: '🔄 Processing your executive query... This may take a minute.',
            persona
          }])

          // Connect to SSE stream for job updates
          const eventSource = new EventSource(`/api/jobs/${jobData.jobId}/stream`)
          
          eventSource.onmessage = (event) => {
            const update = JSON.parse(event.data)
            
            if (update.type === 'progress') {
              // Update loading message with progress
              setMessages(prev => {
                const newMessages = [...prev]
                const lastMessage = newMessages[newMessages.length - 1]
                if (lastMessage?.role === 'assistant') {
                  newMessages[newMessages.length - 1] = {
                    ...lastMessage,
                    content: `🔄 ${update.message || 'Processing...'}`
                  }
                }
                return newMessages
              })
            } else if (update.type === 'completed') {
              // Job completed - display final result
              const result = update.result
              
              setMessages(prev => {
                const newMessages = [...prev]
                const lastMessage = newMessages[newMessages.length - 1]
                if (lastMessage?.role === 'assistant') {
                  newMessages[newMessages.length - 1] = {
                    ...lastMessage,
                    content: result.answer || 'Analysis complete',
                    thinkingSteps: result.thinkingSteps || [],
                    citations: result.citations || [],
                    followUpQuestions: result.followUpQuestions
                  }
                }
                return newMessages
              })
              
              eventSource.close()
              setIsLoading(false)
            } else if (update.type === 'error') {
              // Handle error
              setMessages(prev => {
                const newMessages = [...prev]
                const lastMessage = newMessages[newMessages.length - 1]
                if (lastMessage?.role === 'assistant') {
                  newMessages[newMessages.length - 1] = {
                    ...lastMessage,
                    content: `❌ Error: ${update.error || 'Job failed'}`
                  }
                }
                return newMessages
              })
              
              eventSource.close()
              setIsLoading(false)
            }
          }
          
          eventSource.onerror = (error) => {
            console.error('SSE error:', error)
            eventSource.close()
            setIsLoading(false)
            
            toast({
              title: 'Error',
              description: 'Lost connection to job stream',
              variant: 'destructive'
            })
          }
          
          // Store event source for cleanup
          abortControllerRef.current = {
            abort: () => {
              eventSource.close()
              setIsLoading(false)
            }
          } as any
          
          return
        }
      }

      // Normal streaming response (Quick/Pro personas)
      if (!response.body) {
        throw new Error('No response body')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      const parser = new StreamParser()
      
      let assistantMessageContent = ''
      let currentThinkingSteps: ThinkingEvent[] = []
      let currentCitations: CitationEvent[] = []
      let currentFollowUpQuestions: FollowUpQuestionsEvent | null = null
      let tempArtifacts: ArtifactEvent[] = []
      let currentArtifactId: string | null = null
      let currentRunId: number | undefined = undefined
      let currentGeneratedSql: string | undefined = undefined

      // Reset streaming state
      setStreamingThinkingSteps([])
      setStreamingThinkingSummary(null)
      setProcessingStage('analyzing')

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const parsedChunks = parser.parse(chunk)

        for (const parsed of parsedChunks) {
          if (!parsed.success || !parsed.event) continue
          
          const event = parsed.event
          
          if (event.type === 'text') {
            assistantMessageContent += event.content
            setProcessingStage('generating')
          } else if (event.type === 'switch_mode') {
            // AUTO SWITCH MODE: Insight Mode detected non-insight query, switching to Pro mode
            const switchEvent = event as any
            console.log('[Mode Switch] Detected:', switchEvent.targetMode, switchEvent.message)
            
            // Switch to Pro mode
            setPersona('pro')
            deactivateInsightMode()
            
            // Auto-resubmit query in Pro mode
            setTimeout(() => {
              sendMessage(userMessageContent, 'pro', 0, 'new')
            }, 500)
            
            // Break out of stream processing
            return
          } else if (event.type === 'thinking') {
            currentThinkingSteps.push(event)
            // Update streaming thinking steps live
            setStreamingThinkingSteps(prev => [...prev, event])
            // Update stage based on thinking phase
            if (event.phase === 'ANALYSIS') {
              setProcessingStage('analyzing')
            } else if (event.phase === 'RETRIEVAL') {
              setProcessingStage('retrieving')
            } else if (event.phase === 'GENERATION') {
              setProcessingStage('generating')
            }
          } else if (event.type === 'thinking_summary') {
            // Store thinking summary for Pro persona
            setStreamingThinkingSummary({
              bullets: (event as any).bullets,
              persona: (event as any).persona
            })
          } else if (event.type === 'tool_call') {
            setProcessingStage('retrieving')
          } else if (event.type === 'citation') {
            currentCitations.push(event)
          } else if (event.type === 'artifact') {
            tempArtifacts.push(event)
          } else if (event.type === 'artifact_metadata') {
            currentArtifactId = (event as any).artifactId
          } else if (event.type === 'followup_questions') {
            currentFollowUpQuestions = event
          } else if (event.type === 'final') {
            // Server sent final chunk - immediately stop loading and timer
            // Extract runId and generatedSql for feedback tracking
            currentRunId = (event as any).runId
            currentGeneratedSql = (event as any).generatedSql
            setIsLoading(false)
            setProcessingStage('complete')
          }
        }

        setMessages(prev => {
          const newMessages = [...prev]
          const lastMessage = newMessages[newMessages.length - 1]
          
          if (lastMessage?.role === 'assistant') {
            newMessages[newMessages.length - 1] = {
              ...lastMessage,
              content: assistantMessageContent,
              thinkingSteps: currentThinkingSteps,
              thinkingSummary: streamingThinkingSummary || undefined,
              citations: currentCitations,
              followUpQuestions: currentFollowUpQuestions || undefined,
              artifacts: tempArtifacts.length > 0 ? tempArtifacts : undefined,
              runId: currentRunId,
              generatedSql: currentGeneratedSql
            }
          } else {
            newMessages.push({
              id: Date.now().toString(),
              role: 'assistant',
              content: assistantMessageContent,
              persona,
              originalQuery: userMessageContent,
              timestamp: new Date(),
              thinkingSteps: currentThinkingSteps,
              thinkingSummary: streamingThinkingSummary || undefined,
              citations: currentCitations,
              followUpQuestions: currentFollowUpQuestions || undefined,
              artifacts: tempArtifacts.length > 0 ? tempArtifacts : undefined,
              insightId: activeInsightId || undefined,
              insightTitle: activeInsightContext?.title || undefined,
              runId: currentRunId,
              generatedSql: currentGeneratedSql
            })
          }
          
          return newMessages
        })
      }
      
      // Stream complete - stop loading immediately so timer stops
      setIsLoading(false)
      setProcessingStage('complete')
      
    } catch (error: any) {
      if (error.name === 'AbortError') {
        // Check if this was a user-initiated abort (new chat, stop button)
        // If so, don't show error message - the user knows they stopped it
        if (isUserInitiatedAbortRef.current) {
          console.log('[sendMessage] User-initiated abort - skipping error message')
          isUserInitiatedAbortRef.current = false
          setIsLoading(false)
          return
        }
        
        const errorMessage = timeoutIdRef.current ? '⏱️ Response timed out after 180 seconds' : '🌐 Connection interrupted'
        
        setMessages(prev => {
          const newMessages = [...prev]
          const lastMessage = newMessages[newMessages.length - 1]
          if (lastMessage?.role === 'assistant') {
            newMessages[newMessages.length - 1] = {
              ...lastMessage,
              content: '',
              error: errorMessage,
              retryCount: retryAttempt,
              userMessageForRetry: userMessageContent
            }
          } else {
            newMessages.push({
              id: Date.now().toString(),
              role: 'assistant',
              content: '',
              persona: messagePersona,
              error: errorMessage,
              retryCount: retryAttempt,
              userMessageForRetry: userMessageContent
            })
          }
          return newMessages
        })
        
        playErrorSound(0.2)
      } else {
        console.error('Chat error:', error)
        const errorMessage = error.message || 'Failed to get response'
        
        setMessages(prev => {
          const newMessages = [...prev]
          const lastMessage = newMessages[newMessages.length - 1]
          if (lastMessage?.role === 'assistant') {
            newMessages[newMessages.length - 1] = {
              ...lastMessage,
              content: '',
              error: errorMessage,
              retryCount: retryAttempt,
              userMessageForRetry: userMessageContent
            }
          } else {
            newMessages.push({
              id: Date.now().toString(),
              role: 'assistant',
              content: '',
              persona: messagePersona,
              error: errorMessage,
              retryCount: retryAttempt,
              userMessageForRetry: userMessageContent
            })
          }
          return newMessages
        })
        
        playErrorSound(0.2)
        toast({
          title: 'Error',
          description: errorMessage,
          variant: 'destructive'
        })
      }
    } finally {
      // Clean up timeout and abort controller
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current)
        timeoutIdRef.current = null
      }
      
      // Mark complete and play success notification
      setProcessingStage('complete')
      setStreamingThinkingSteps([])
      
      // Play success sound if not aborted
      if (abortControllerRef.current) {
        playSuccessSound(0.2)
        
        // Show completion toast with summary
        toast({
          title: '✅ Query Complete',
          description: `Processed in ${elapsedTime}s`
        })
      }
      
      setIsLoading(false)
      abortControllerRef.current = null
    }
  }

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!input.trim() && attachments.length === 0) || isLoading) return

    // Re-enable auto-scroll when user sends a new message
    shouldAutoScrollRef.current = true

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim() || `[${attachments.length} file(s) attached]`,
      persona,
      timestamp: new Date(),
      attachments: attachments.map(att => ({
        id: att.id,
        name: att.name,
        type: att.type,
        size: att.size,
        preview: att.preview
      }))
    }

    addMessage(userMessage)
    const userMessageContent = input.trim()
    setInput('')
    
    // Clear attachments after sending
    clearAttachments()
    
    await sendMessage(userMessageContent, persona, 0)
  }, [input, attachments, isLoading, persona, addMessage, setInput, clearAttachments])

  const handleRetry = useCallback(async (messageId: string) => {
    const message = messages.find(m => m.id === messageId)
    if (!message || !message.userMessageForRetry) return

    const newRetryCount = (message.retryCount || 0) + 1
    
    if (newRetryCount > retryService.maxAttempts) {
      toast({
        title: 'Max retries reached',
        description: 'Please try a different query or contact support.',
        variant: 'destructive'
      })
      return
    }

    setMessages(prev => prev.filter(m => m.id !== messageId))
    
    const delay = retryService.getRetryDelay(newRetryCount - 1)
    await new Promise(resolve => setTimeout(resolve, delay))
    
    shouldAutoScrollRef.current = true
    
    await sendMessage(message.userMessageForRetry, 'pro', newRetryCount)
  }, [messages, toast])

  const handleRegenerate = useCallback(async (messageId: string) => {
    const messageIndex = messages.findIndex(m => m.id === messageId)
    if (messageIndex === -1) return

    const userMessageIndex = messageIndex - 1
    if (userMessageIndex < 0 || messages[userMessageIndex].role !== 'user') return

    const userMessage = messages[userMessageIndex]
    
    setMessages(prev => prev.filter(m => m.id !== messageId))
    
    shouldAutoScrollRef.current = true
    
    // Pass 'regenerate' action to use cached data and just re-generate the response
    console.log('[Regenerate] Re-generating response with same data/context')
    const regeneratePersona = 'pro' // Always use unified Explore mode
    await sendMessage(userMessage.content, regeneratePersona, 0, 'regenerate')
  }, [messages])

  const handleStartEdit = useCallback((messageId: string, currentContent: string) => {
    setEditingMessageId(messageId)
    setEditedContent(currentContent)
  }, [])

  const handleSaveEdit = useCallback(async (messageId: string, newContent: string) => {
    if (!newContent.trim()) {
      toast({
        title: 'Cannot save empty message',
        description: 'Please enter some content before saving.',
        variant: 'destructive'
      })
      return
    }

    const messageIndex = messages.findIndex(m => m.id === messageId)
    if (messageIndex === -1) return

    const updatedMessages = [...messages]
    updatedMessages[messageIndex] = {
      ...updatedMessages[messageIndex],
      content: newContent.trim()
    }

    const messagesUpToEdit = updatedMessages.slice(0, messageIndex + 1)
    setMessages(messagesUpToEdit)
    
    setEditingMessageId(null)
    setEditedContent('')
    
    shouldAutoScrollRef.current = true
    
    await sendMessage(newContent.trim(), persona, 0)
  }, [messages, persona, toast])

  const handleCancelEdit = useCallback(() => {
    setEditingMessageId(null)
    setEditedContent('')
  }, [])

  const handleStopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      isUserInitiatedAbortRef.current = true
      abortControllerRef.current.abort()
      setIsLoading(false)
      toast({
        title: 'Generation stopped',
        description: 'Response generation has been stopped.'
      })
    }
  }, [toast])

  const handleNewChat = useCallback(() => {
    console.log('[NewChat] Starting new chat - clearing all state')
    
    // CRITICAL: Abort any ongoing stream first to prevent responses appearing in new chat
    if (abortControllerRef.current) {
      console.log('[NewChat] Aborting ongoing stream')
      isUserInitiatedAbortRef.current = true
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    
    // Clear timeout if any
    if (timeoutIdRef.current) {
      clearTimeout(timeoutIdRef.current)
      timeoutIdRef.current = null
    }
    
    // Stop loading state immediately
    setIsLoading(false)
    
    // Clear messages and conversation using store actions
    clearMessages()
    setCurrentConversationId(unifiedStorage.generateChatId())
    setInput('')
    setIsChatSaved(false)
    setCurrentChatId(null)
    setLastLoadedSessionId(null)
    
    // Clear file attachments using store action
    clearAttachments()
    
    // Clear insight context (Deep Dive banner)
    setActiveInsightContext(null)
    
    // Clear thread navigation
    setThreadBreadcrumb([])
    setShowThreadDialog(false)
    setThreadTitle('')
    setSelectedMessageForThread(null)
    
    // Clear streaming state using store actions
    setStreamingThinkingSteps([])
    setStreamingThinkingSummary(null)
    setProcessingStage('analyzing')
    setElapsedTime(0)
    
    // Clear editing state using store actions
    setEditingMessageId(null)
    setEditedContent('')
    
    // Clear artifact highlights using store action
    setHighlightedArtifactId(null)
    
    // Clear any session parameter from URL
    router.replace('/chat', { scroll: false })
    
    // Focus input field
    setTimeout(() => {
      inputRef.current?.focus()
    }, 100)
    
    // Notify user
    toast({
      title: 'New chat started',
      description: 'Ready for a fresh conversation'
    })
    
    console.log('[NewChat] New chat initialized - ChatHomePage should now display')
  }, [router, toast, clearMessages, setInput, setIsChatSaved, setCurrentChatId, setCurrentConversationId, clearAttachments, setActiveInsightContext, setStreamingThinkingSteps, setStreamingThinkingSummary, setProcessingStage, setEditingMessageId, setEditedContent, setHighlightedArtifactId])

  const handleSaveChat = useCallback(async () => {
    if (messages.length === 0) {
      toast({
        title: 'No messages to save',
        description: 'Start a conversation before saving.',
        variant: 'destructive'
      })
      return
    }

    if (isChatSaved && currentChatId) {
      toast({
        title: 'Chat already saved',
        description: 'This conversation is already saved.'
      })
      return
    }

    try {
      console.log('[Chat] Saving chat session...')
      const response = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: messages[0]?.content?.substring(0, 100) || 'Untitled Chat',
          messages: messages.map(m => ({
            role: m.role,
            content: m.content,
            persona: m.persona,
            isSystemMessage: m.isSystemMessage || false
          })),
          mode: persona,
          folder: 'default',
          category: 'general'
        })
      })

      const data = await response.json()

      if (data.success && data.chat) {
        setIsChatSaved(true)
        setCurrentChatId(data.chat.id)
        console.log(`[Chat] Chat saved successfully with ID: ${data.chat.id}`)
        toast({
          title: 'Chat saved successfully',
          description: 'Your conversation has been saved. You can now create threads from messages.'
        })
      } else {
        throw new Error(data.error || 'Failed to save chat')
      }
    } catch (error: any) {
      console.error('[Chat] Save chat error:', error)
      
      const errorMessage = error.message?.includes('auth') || error.message?.includes('unauthorized')
        ? 'Please sign in to save conversations.'
        : 'Failed to save your conversation. Please try again.'
      
      toast({
        title: 'Error saving chat',
        description: errorMessage,
        variant: 'destructive'
      })
    }
  }, [messages, persona, toast, isChatSaved, currentChatId])

  // Handle rerunning a query with fresh data
  const handleRerun = useCallback(async (query: string, messagePersona: 'pro' | 'insight') => {
    if (isLoading) return

    // Add user message for the rerun
    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: query,
      persona: messagePersona,
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    
    // Pass 'rerun' action to clear cache and fetch fresh data
    console.log('[Rerun] Re-executing query with fresh data from database')
    await sendMessage(query, messagePersona, 0, 'rerun')
    
    toast({
      title: 'Re-running query',
      description: 'Executing query with fresh data from database...'
    })
  }, [isLoading, toast])

  // Handle clearing conversation context
  const handleClearContext = useCallback(() => {
    setMessages([])
    setInput('')
    setCurrentConversationId(unifiedStorage.generateChatId())
  }, [])

  // File attachment handlers with validation
  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return

    // Define allowed file types (allowlist approach for security)
    const allowedTypes = [
      'image/jpeg',
      'image/png', 
      'image/gif',
      'image/webp',
      'application/pdf',
      'text/plain',
      'application/json',
      'text/csv'
    ]

    const maxFileSize = 10 * 1024 * 1024 // 10MB limit

    const validatedFiles: FileAttachment[] = []

    for (const file of files) {
      // Validate file size BEFORE reading
      if (file.size > maxFileSize) {
        toast({
          title: 'File too large',
          description: `${file.name} exceeds 10MB limit (${(file.size / 1024 / 1024).toFixed(1)}MB)`,
          variant: 'destructive'
        })
        continue
      }

      // Validate file type (allowlist)
      if (!allowedTypes.includes(file.type)) {
        toast({
          title: 'Unsupported file type',
          description: `${file.name} (${file.type || 'unknown type'}) is not supported`,
          variant: 'destructive'
        })
        continue
      }

      // File passed validation - proceed with reading
      const id = `file-${Date.now()}-${Math.random()}`
      let preview: string | undefined

      if (file.type.startsWith('image/')) {
        // Read image preview only for validated images
        preview = await new Promise<string>((resolve) => {
          const reader = new FileReader()
          reader.onloadend = () => resolve(reader.result as string)
          reader.readAsDataURL(file)
        })
      }

      validatedFiles.push({
        id,
        name: file.name,
        type: file.type,
        size: file.size,
        preview
      })
    }

    // Add validated files to store
    validatedFiles.forEach(file => addAttachment(file))

    // Show success toast if files were added
    if (validatedFiles.length > 0) {
      toast({
        title: 'Files attached',
        description: `${validatedFiles.length} file(s) attached successfully`
      })
    }

    // Clear file input
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [addAttachment, toast])

  const handleRemoveFile = useCallback((fileId: string) => {
    removeAttachment(fileId)
  }, [removeAttachment])

  const handleFileButtonClick = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  // Handle insight selector prefill
  const handleInsightPrefill = useCallback(async (contextPrompt: string, insightData: any) => {
    try {
      console.log(`[Chat] Loading insight response for #${insightData.id}`)
      
      // ALWAYS set to Pro mode when loading insights
      setPersona('pro')
      setActiveInsightContext(insightData)
      
      // Check if we have a pre-generated structured summary
      if (insightData.isStructuredSummary && contextPrompt) {
        // Structured summary already formatted - display immediately
        const assistantMessage: Message = {
          id: `insight-${insightData.id}-${Date.now()}`,
          role: 'assistant',
          content: contextPrompt,
          persona: 'pro',
          timestamp: new Date(),
          insightId: insightData.id,
          insightTitle: insightData.title
        }
        
        // Add the message directly without loading state
        setMessages(prev => [...prev, assistantMessage])
        
        console.log(`[Chat] ✓ Displayed structured summary for insight #${insightData.id}`)
        return
      }
      
      // Show loading state - use structured summary API instead of legacy deep-dive
      setIsLoading(true)
      
      toast({
        title: 'Loading insight...',
        description: `Fetching structured summary for "${insightData.title || 'insight'}"`,
      })
      
      // Fetch structured summary (pre-generated summaries with followup queries)
      const [contextResponse, summaryResponse] = await Promise.all([
        fetch('/api/chat/insight-context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            conversationId: currentConversationId,
            insightId: insightData.id,
            insightData
          })
        }),
        fetch(`/api/insights/${insightData.id}/structured-summary`)
      ])
      
      if (!contextResponse.ok) {
        console.warn('[Chat] Failed to register insight context, continuing with display')
      }
      
      if (!summaryResponse.ok) {
        throw new Error('Failed to fetch structured summary from API')
      }
      
      const summaryData = await summaryResponse.json()
      const summary = summaryData.summary
      
      // Validate we have content to display
      if (!summary && !insightData.title) {
        throw new Error('No insight content available to display')
      }
      
      // Build response content from structured summary
      let responseContent = `# ${summary?.title || insightData.title || 'Insight Analysis'}\n\n`
      
      if (summary?.category || insightData.category) {
        responseContent += `**Category**: ${summary?.category || insightData.category}\n`
      }
      
      // Business context with savings range
      if (summary?.businessContext) {
        responseContent += `**Baseline Spend**: ${summary.businessContext.baseline}\n`
        responseContent += `**Savings Potential**: ${summary.businessContext.savingsRange}\n`
        responseContent += `**Confidence**: ${summary.businessContext.confidence}%\n\n`
        responseContent += `${summary.businessContext.description}\n`
      }
      
      // Key findings with numbered format
      if (summary?.keyFindings && summary.keyFindings.length > 0) {
        responseContent += `\n## Key Findings\n`
        summary.keyFindings.slice(0, 5).forEach((finding: string, idx: number) => {
          responseContent += `${idx + 1}. ${finding}\n`
        })
      }
      
      // Recommendations with numbered format and bold headings
      if (summary?.recommendations && summary.recommendations.length > 0) {
        responseContent += `\n## Strategic Recommendations\n`
        summary.recommendations.slice(0, 5).forEach((rec: string) => {
          responseContent += `${rec}\n`
        })
      }
      
      // Exploratory questions as follow-up suggestions
      if (summary?.exploratoryQuestions && summary.exploratoryQuestions.length > 0) {
        responseContent += `\n## Explore Further\n`
        summary.exploratoryQuestions.slice(0, 4).forEach((q: string) => {
          responseContent += `- ${q}\n`
        })
      }
      
      responseContent += `\n---\n*This is a pre-generated insight summary. Ask follow-up questions to explore specific aspects.*`
      
      // Only add messages after successful data fetch and validation
      const userMessage: Message = {
        id: Date.now().toString(),
        role: 'user',
        content: `Show me the analysis for Insight #${insightData.id}: ${summary?.title || insightData.title || 'Untitled'}`,
        persona: persona,
        timestamp: new Date()
      }
      
      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: responseContent,
        persona: 'pro',
        timestamp: new Date(),
        insightId: insightData.id,
        insightTitle: summary?.title || insightData.title,
        sources: summary?.businessContext ? [{
          type: 'insight',
          id: insightData.id.toString(),
          title: summary.title || insightData.title || 'Insight',
          content: summary.businessContext.description
        }] : undefined
      }
      
      // Add both messages at once to prevent partial state
      setMessages(prev => [...prev, userMessage, assistantMessage])
      setIsLoading(false)
      
      toast({
        title: 'Insight loaded',
        description: `Loaded structured summary for "${summary?.title || insightData.title || 'insight'}"`,
      })
      
      console.log(`[Chat] ✓ Loaded structured summary for insight #${insightData.id}`)
    } catch (error) {
      console.error('[Chat] Failed to load insight:', error)
      setIsLoading(false)
      setActiveInsightContext(null)
      
      toast({
        title: 'Error loading insight',
        description: error instanceof Error ? error.message : 'Failed to load the insight analysis. Please try again.',
        variant: 'destructive'
      })
    }
  }, [currentConversationId, persona, toast])

  const handleLoadChat = useCallback(async (chatId: number) => {
    try {
      const response = await fetch(`/api/chat/sessions/${chatId}`)
      const data = await response.json()

      if (data.success && data.chat) {
        const loadedMessages: Message[] = data.chat.messages.map((msg: any, idx: number) => ({
          id: `${chatId}-${idx}`,
          role: msg.role,
          content: msg.content,
          persona: msg.persona || data.chat.mode,
          isSystemMessage: msg.isSystemMessage || false
        }))
        
        setMessages(loadedMessages)
        setPersona('pro') // Always use unified Explore mode
        setCurrentConversationId(chatId.toString())
        setIsChatSaved(true)
        
        toast({
          title: 'Chat loaded',
          description: 'Your saved conversation has been loaded.'
        })
      } else {
        throw new Error(data.error || 'Failed to load chat')
      }
    } catch (error) {
      toast({
        title: 'Error loading chat',
        description: 'Failed to load the conversation. Please try again.',
        variant: 'destructive'
      })
    }
  }, [toast])

  const handleFollowUpClick = useCallback((question: string) => {
    setInput(question)
  }, [])

  const handleSelectQuery = useCallback((query: string) => {
    setInput(query)
  }, [])

  const handleFocusSearch = useCallback(() => {
    sidebarRef.current?.focusSearch()
  }, [])

  const handleEditLastUserMessage = useCallback(() => {
    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')
    if (lastUserMessage && !isLoading) {
      handleStartEdit(lastUserMessage.id, lastUserMessage.content)
    }
  }, [messages, isLoading])

  const handleRegenerateLastResponse = useCallback(() => {
    const lastAssistantMessage = [...messages].reverse().find(m => m.role === 'assistant')
    if (lastAssistantMessage && !isLoading) {
      handleRegenerate(lastAssistantMessage.id)
    }
  }, [messages, isLoading])

  // Thread handlers
  const handleStartThread = useCallback((message: Message) => {
    setSelectedMessageForThread(message)
    setThreadTitle('')
    setShowThreadDialog(true)
  }, [])

  const handleCreateThread = useCallback(async () => {
    if (!selectedMessageForThread || !threadTitle.trim()) {
      toast({
        title: 'Error',
        description: 'Please enter a thread title',
        variant: 'destructive'
      })
      return
    }

    if (!currentChatId) {
      toast({
        title: 'Save chat first',
        description: 'Please save this conversation before creating a thread. Click "Save Chat" in the top bar.',
        variant: 'destructive'
      })
      setShowThreadDialog(false)
      return
    }

    try {
      const response = await fetch('/api/chat/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rootChatId: currentChatId,
          parentMessageId: selectedMessageForThread.id,
          title: threadTitle
        })
      })

      const data = await response.json()

      if (data.success && data.thread) {
        toast({
          title: 'Thread created',
          description: 'Your thread has been created successfully'
        })
        
        setShowThreadDialog(false)
        handleLoadChat(data.thread.id)
      } else {
        throw new Error(data.error || 'Failed to create thread')
      }
    } catch (error: any) {
      console.error('[Chat] Thread creation error:', error)
      toast({
        title: 'Error creating thread',
        description: error.message || 'Failed to create thread. Please try again.',
        variant: 'destructive'
      })
    }
  }, [selectedMessageForThread, threadTitle, currentChatId, toast, handleLoadChat])

  const handleThreadNavigation = useCallback((chatId: number) => {
    handleLoadChat(chatId)
  }, [handleLoadChat])
  
  // Deep Dive handler - populates chat input with insight context (no auto-submit)
  const handleDeepDive = useCallback((insight: any) => {
    const savingsLow = parseFloat(insight.savings_lower_bound?.toString() || insight.savings_amount_low?.toString() || '0')
    const savingsHigh = parseFloat(insight.savings_upper_bound?.toString() || insight.savings_amount_high?.toString() || '0')
    const savings = parseFloat(insight.savings_amount?.toString() || '0')
    const baseline = parseFloat(insight.annualized_baseline?.toString() || '0')
    
    const context = `Analyze this insight in detail:

Title: ${insight.title}
Category: ${insight.category || 'Manufacturing Overhead'}
Impact: ${formatCurrency(savingsLow || savings || 0)} - ${formatCurrency(savingsHigh || savings || 0)}
Baseline: ${formatCurrency(baseline)}

Executive Summary:
${insight.chat_summary || insight.executive_summary || insight.summary || 'Not available'}

Key Questions:
- What are the implementation risks?
- What's the recommended timeline?
- How can we validate these savings?
- What resources are needed?`

    // Set chat input value (don't submit)
    setInput(context)
    
    // Focus the input
    inputRef.current?.focus()
    
    // Scroll to input area
    inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    
    // Show toast notification
    toast({
      title: 'Deep Dive Ready',
      description: 'Review the context and press Send to analyze this insight.',
    })
  }, [toast])
  
  // Handle artifact navigation click - scroll to specific artifact
  const handleArtifactClick = useCallback((artifactIndex: number) => {
    const mapping = artifactMapping.get(artifactIndex)
    if (!mapping) {
      console.warn('[ArtifactNav] No mapping found for artifact index:', artifactIndex)
      return
    }
    
    const { messageId, artifactIdx } = mapping
    const artifactId = `artifact-${messageId}-${artifactIdx}`
    
    // Find the artifact element in the DOM
    const artifactElement = document.getElementById(artifactId)
    if (!artifactElement) {
      console.warn('[ArtifactNav] Artifact element not found:', artifactId)
      return
    }
    
    // Scroll to the artifact with smooth behavior
    artifactElement.scrollIntoView({ 
      behavior: 'smooth', 
      block: 'center',
      inline: 'nearest'
    })
    
    // Add highlight effect
    setHighlightedArtifactId(artifactId)
    
    // Remove highlight after animation completes
    setTimeout(() => {
      setHighlightedArtifactId(null)
    }, 2000)
    
    console.log('[ArtifactNav] Scrolled to artifact:', artifactId)
  }, [artifactMapping])

  useKeyboardShortcuts({
    onNewChat: handleNewChat,
    onFocusSearch: handleFocusSearch,
    onShowHelp: () => setShowKeyboardHelp(true),
    onEditLastMessage: handleEditLastUserMessage,
    onRegenerateResponse: handleRegenerateLastResponse,
    onGoToDashboard: () => router.push('/dashboard'),
    onGoToChat: () => router.push('/chat'),
    onGoToInsights: () => router.push('/insights'),
  })

  return (
    <div className="flex h-screen bg-white relative">
      {/* Mobile Sidebar Overlay - Shows on mobile/tablet when toggled */}
      {mobileSidebarOpen && (
        <>
          <div 
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
            <SavedChatsSidebar
              isCollapsed={false}
              onToggle={() => setMobileSidebarOpen(false)}
              onNewChat={() => {
                handleNewChat()
                setMobileSidebarOpen(false)
              }}
              onInsightSelected={(prompt, insightData) => {
                handleInsightPrefill(prompt, insightData)
                setMobileSidebarOpen(false)
              }}
              onQuerySelected={(query) => {
                handleSelectQuery(query)
                setMobileSidebarOpen(false)
              }}
            />
          </div>
        </>
      )}
      
      {/* Left Sidebar - Saved Chats - Always visible on desktop */}
      <div className="hidden lg:block">
        <SavedChatsSidebar
          isCollapsed={historySidebarCollapsed}
          onToggle={() => setHistorySidebarCollapsed(!historySidebarCollapsed)}
          onNewChat={handleNewChat}
          onInsightSelected={(prompt, insightData) => handleInsightPrefill(prompt, insightData)}
          onQuerySelected={handleSelectQuery}
        />
      </div>

      {/* Center Panel - Main Chat */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Chat Top Bar - Replaces old headers */}
        <ChatTopBar
          onNewChat={handleNewChat}
          onSaveChat={handleSaveChat}
          isChatSaved={isChatSaved}
          currentMode={persona}
          conversationId={currentConversationId}
          messages={messages.map(m => ({
            role: m.role,
            content: m.content,
            timestamp: m.timestamp,
            persona: m.persona
          }))}
          chatTitle={messages[0]?.content?.substring(0, 100) || 'New Chat'}
          onClearContext={handleClearContext}
        />
        
        {/* Mobile Menu Button - Only show on mobile */}
        <div className="lg:hidden flex items-center gap-2 px-3 py-2 border-b bg-white">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMobileSidebarOpen(true)}
            className="gap-2"
          >
            <Menu className="h-5 w-5" />
            <span className="text-sm font-medium">Menu</span>
          </Button>
        </div>
        {/* Screen reader announcements */}
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>

        {/* Messages Area - Dynamic height based on messages */}
        <div className={cn(
          "flex-1 flex flex-col overflow-hidden",
          messages.length === 0 ? "items-center justify-center" : ""
        )}>
          {isLoadingSession ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="max-w-2xl w-full space-y-6">
                <div className="text-center space-y-3">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-purple-600" />
                  <h3 className="text-lg font-medium text-gray-900">Loading Chat Session</h3>
                  <p className="text-sm text-gray-500">Retrieving your saved conversation...</p>
                </div>
                
                {/* Skeleton UI */}
                <div className="space-y-4 mt-8">
                  {/* User message skeleton */}
                  <div className="flex gap-3 justify-end">
                    <div className="bg-gray-100 rounded-2xl rounded-tr-sm px-4 py-3 w-2/3 h-16 animate-pulse" />
                  </div>
                  
                  {/* Assistant message skeleton */}
                  <div className="flex gap-3 justify-start">
                    <div className="w-8 h-8 rounded-full bg-purple-100 animate-pulse flex-shrink-0" />
                    <div className="space-y-3 flex-1 max-w-2xl">
                      <div className="bg-gray-100 rounded-lg h-24 animate-pulse" />
                      <div className="bg-gray-100 rounded-lg h-16 animate-pulse" />
                    </div>
                  </div>
                  
                  {/* Another user message skeleton */}
                  <div className="flex gap-3 justify-end">
                    <div className="bg-gray-100 rounded-2xl rounded-tr-sm px-4 py-3 w-1/2 h-12 animate-pulse" />
                  </div>
                </div>
              </div>
            </div>
          ) : messages.length === 0 ? (
            <div className="w-full flex items-center justify-center">
              <ExampleQueries onQueryClick={handleSelectQuery} />
            </div>
          ) : (
            <ScrollArea 
              viewportRef={scrollViewportRef} 
              className="flex-1 h-full chat-scroll-area"
              scrollbarClassName="w-5 big-scrollbar"
            >
              <div className="p-4 md:p-6 pb-20">
                {/* Insight Context Banner - at top of messages */}
                {activeInsightContext && activeInsightContext.deep_dive_summary && activeInsightContext.deep_dive_questions && (
                  <DeepDiveBanner
                    data={{
                      insightId: activeInsightContext.id,
                      title: activeInsightContext.title,
                      category: activeInsightContext.category || 'General',
                      savingsAmount: activeInsightContext.savings_amount || 0,
                      summary: activeInsightContext.deep_dive_summary,
                      questions: activeInsightContext.deep_dive_questions
                    }}
                    onQuestionClick={(question) => {
                      setInput(question)
                      inputRef.current?.focus()
                    }}
                    onDismiss={() => setActiveInsightContext(null)}
                    onExitInsightMode={() => {
                      // Clear local state (server-side context clearing happens in API route)
                      setActiveInsightContext(null)
                      // Clear URL parameter
                      const url = new URL(window.location.href)
                      url.searchParams.delete('insightId')
                      window.history.pushState({}, '', url.toString())
                    }}
                    setPersona={setPersona}
                  />
                )}
                
                <div 
                  role="log" 
                  aria-live="polite" 
                  aria-label="Chat conversation"
                  className="space-y-6 max-w-7xl mx-auto px-4"
                >
                {messages.filter(m => !m.isSystemMessage).map((message, index) => (
                  <AnimatePresence key={message.id} mode="wait">
                    <motion.div
                      layoutId={`message-${message.id}`}
                      role="article"
                      aria-label={`${message.role === 'user' ? 'User' : 'Assistant'} message`}
                      tabIndex={0}
                      className={cn(
                        "flex gap-3",
                        message.role === 'user' ? 'justify-end' : 'justify-start'
                      )}
                      style={{ willChange: 'opacity, transform' }}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -20 }}
                      transition={{ 
                        duration: 0.2, 
                        ease: 'easeOut',
                        delay: index < 10 ? index * 0.05 : 0
                      }}
                    >
                    {message.role === 'assistant' && (
                      <div className={cn(
                        "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
                        'bg-purple-100'
                      )}>
                        <Sparkles className="h-4 w-4 text-purple-600" />
                      </div>
                    )}
                    
                    <div className={cn(
                      "flex flex-col gap-2 max-w-4xl",
                      message.role === 'user' ? 'items-end' : 'items-start'
                    )}>
                      {message.role === 'user' ? (
                        editingMessageId === message.id ? (
                          <div className="bg-white border border-gray-300 rounded-lg p-4 w-full">
                            <Textarea
                              value={editedContent}
                              onChange={(e) => setEditedContent(e.target.value)}
                              className="min-h-[100px] mb-3"
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  handleCancelEdit()
                                } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  handleSaveEdit(message.id, editedContent)
                                }
                              }}
                            />
                            <div className="flex gap-2 justify-end">
                              <Button 
                                size="sm" 
                                variant="outline" 
                                onClick={handleCancelEdit}
                              >
                                Cancel
                              </Button>
                              <Button 
                                size="sm" 
                                onClick={() => handleSaveEdit(message.id, editedContent)}
                                disabled={!editedContent.trim()}
                              >
                                Save & Regenerate
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="group relative">
                            <div className="bg-gray-50 border border-gray-300 rounded-2xl rounded-tr-sm px-4 py-2.5">
                              <p className="text-base leading-relaxed text-gray-900">{message.content}</p>
                            </div>
                            {!isLoading && (
                              <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <EditMessageButton
                                  messageId={message.id}
                                  currentContent={message.content}
                                  onStartEdit={handleStartEdit}
                                  disabled={isLoading}
                                />
                              </div>
                            )}
                          </div>
                        )
                      ) : (
                        <>
                          {/* Show error/retry if message failed */}
                          {message.error && (
                            <RetryButton
                              messageId={message.id}
                              error={message.error}
                              onRetry={() => handleRetry(message.id)}
                              retryCount={message.retryCount || 0}
                              maxRetries={retryService.maxAttempts}
                            />
                          )}

                          {/* Only show card if there's actual content */}
                          {!message.error && message.content && (
                            <Card className="bg-white border border-gray-200 shadow-sm w-full group relative">
                            <div className="p-5">
                              {/* Insight Context Badge - shows when response used insight data */}
                              {message.insightId && (
                                <div className="flex items-center gap-2 mb-3 pb-3 border-b border-indigo-100">
                                  <Badge 
                                    variant="outline" 
                                    className="bg-indigo-50 border-indigo-200 text-indigo-700 text-xs px-2 py-0.5"
                                  >
                                    <Lightbulb className="h-3 w-3 mr-1" />
                                    Insight #{message.insightId}
                                  </Badge>
                                  {message.insightTitle && (
                                    <span className="text-xs text-indigo-600 truncate max-w-[200px]">
                                      {message.insightTitle}
                                    </span>
                                  )}
                                </div>
                              )}
                              
                              {/* Regenerate button - shows on hover */}
                              {!isLoading && index < messages.length - 1 && (
                                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <RegenerateButton
                                    messageId={message.id}
                                    userMessage={messages[index - 1]?.content || ''}
                                    onRegenerate={() => handleRegenerate(message.id)}
                                  />
                                </div>
                              )}
                              
                              {renderMessageContent(message.content)}
                              
                              {/* Artifacts - SQL queries, tables, charts */}
                              {message.artifacts && message.artifacts.length > 0 && (
                                <div className="mt-4 space-y-3">
                                  {message.artifacts.map((artifact, artifactIdx) => {
                                    const artifactId = `artifact-${message.id}-${artifactIdx}`
                                    const isHighlighted = highlightedArtifactId === artifactId
                                    
                                    return (
                                      <div 
                                        key={artifactIdx} 
                                        id={artifactId}
                                        className={cn(
                                          "border border-gray-200 rounded-lg overflow-hidden transition-all duration-300",
                                          isHighlighted && "ring-4 ring-blue-500 ring-opacity-50 shadow-lg scale-[1.02]"
                                        )}
                                      >
                                        <ArtifactRenderer 
                                          artifact={artifact} 
                                          onQuestionClick={handleSelectQuery}
                                          showSQLInline={true}
                                        />
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                              
                              {/* Query Feedback - Show for messages with SQL query runs */}
                              {message.runId && !isLoading && (
                                <div className="mt-3 pt-2 border-t border-gray-100">
                                  <QueryFeedback runId={message.runId} />
                                </div>
                              )}
                              
                              {/* Fallback: Show feedback for messages with SQL artifacts but no runId */}
                              {!message.runId && message.artifacts && message.artifacts.some(a => 
                                a.artifactType === 'sql' || a.artifactType === 'table' || a.artifactType === 'sql_evidence'
                              ) && message.generatedSql && !isLoading && (
                                <div className="mt-3 pt-2 border-t border-gray-100">
                                  <div className="text-xs text-gray-400 italic">
                                    Feedback tracking available for new queries
                                  </div>
                                </div>
                              )}
                              
                              {/* Sources Panel */}
                              {message.sources && message.sources.length > 0 && (
                                <SourcesPanel sources={message.sources} className="mt-4" />
                              )}
                              
                              {/* Response Actions Bar - shows on hover */}
                              <ResponseActionsBar
                                messageId={message.id}
                                content={message.content}
                                originalQuery={message.originalQuery}
                                persona={message.persona}
                                timestamp={message.timestamp}
                                onRegenerate={() => handleRegenerate(message.id)}
                                onRerun={handleRerun}
                                onThread={() => handleStartThread(message)}
                                threadCount={0}
                              />
                              
                              {/* Add feedback buttons to completed assistant messages */}
                              {!isLoading && index < messages.length - 1 && (
                                <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between">
                                  <span className="text-xs text-gray-500">Was this helpful?</span>
                                  <MessageFeedback
                                    messageId={message.id}
                                    conversationId={currentConversationId}
                                  />
                                </div>
                              )}
                            </div>
                          </Card>
                          )}
                          
                          {/* Thread List - show threads for this message */}
                          {!message.error && message.content && (
                            <ThreadList
                              messageId={message.id}
                              onThreadClick={handleThreadNavigation}
                              initialThreadCount={0}
                            />
                          )}

                          {/* Suggestion Pills - show custom suggestions if available */}
                          {!message.error && message.suggestions && message.suggestions.length > 0 && index === messages.length - 1 && (
                            <div className="w-full">
                              <SuggestionPills
                                suggestions={message.suggestions}
                                onSelect={handleFollowUpClick}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {message.role === 'user' && (
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                        <User className="h-4 w-4 text-gray-600" />
                      </div>
                    )}
                    </motion.div>
                  </AnimatePresence>
                ))}
                <div ref={messagesEndRef} />
                </div>
              </div>
            </ScrollArea>
          )}
        </div>

        {/* Input Area - Dynamic height and positioning */}
        <div className={cn(
          "border-t border-gray-200 bg-white p-3 md:p-4",
          messages.length === 0 
            ? "min-h-[140px]" 
            : "min-h-[160px]"
        )}>
          <div className="max-w-7xl mx-auto h-full flex flex-col px-4">
            
            {/* Top Bar - Add Context + Explore Badge */}
            <div className="flex items-center gap-3 mb-2 md:mb-3 overflow-x-auto" role="group" aria-label="Chat controls">
              {/* Add Context Button - Prominent + icon */}
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={handleFileButtonClick}
                disabled={isLoading}
                aria-label="Add context files"
                className="gap-2 px-4 h-9 border-2 border-dashed border-gray-300 hover:border-blue-400 hover:bg-blue-50 transition-colors"
              >
                <Plus className="h-5 w-5 text-blue-600" aria-hidden="true" />
                <span className="text-sm font-medium text-gray-700">Add Context</span>
                {attachments.length > 0 && (
                  <span className="ml-1 text-xs bg-blue-600 text-white rounded-full px-2 py-0.5">
                    {attachments.length}
                  </span>
                )}
              </Button>
              
              {isLoading && (
                <>
                  <div className="flex items-center gap-2 ml-auto" role="status" aria-live="polite">
                    <ProcessingStatus stage={processingStage} />
                    <ProcessingTimer 
                      isProcessing={isLoading} 
                      onTimeUpdate={setElapsedTime}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleStopGeneration}
                    aria-label="Stop generation"
                    className="h-7 px-3 gap-1.5 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                  >
                    <StopCircle className="h-3 w-3" aria-hidden="true" />
                    Stop
                  </Button>
                </>
              )}
            </div>

            {/* Insights Mode Indicator - Show when insights context is active */}
            <AnimatePresence>
              {activeInsightContext && (
                <motion.div 
                  className="mb-2 px-2"
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <Badge 
                    variant="outline" 
                    className="bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-300 text-indigo-800 px-3 py-1.5 gap-2 text-xs font-medium"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Insights Mode Active: {activeInsightContext.title}</span>
                    <button
                      type="button"
                      onClick={handleClearContext}
                      className="ml-1 hover:bg-indigo-200 rounded-full p-0.5 transition-colors"
                      aria-label="Clear insights context"
                    >
                      <X className="h-3 w-3 text-indigo-700" />
                    </button>
                  </Badge>
                </motion.div>
              )}
            </AnimatePresence>

            {/* File Attachments Preview */}
            <AnimatePresence>
              {attachments.length > 0 && (
                <motion.div 
                  className="mb-2 flex flex-wrap gap-2"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {attachments.map((file) => (
                    <motion.div
                      key={file.id}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.2 }}
                      className="relative group"
                    >
                      {file.type.startsWith('image/') && file.preview ? (
                        <div className="relative w-20 h-20 rounded-lg overflow-hidden border-2 border-gray-200">
                          <img 
                            src={file.preview} 
                            alt={file.name}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(file.id)}
                            className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            aria-label="Remove file"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative flex items-center gap-2 bg-gray-100 border border-gray-300 rounded-lg px-3 py-2">
                          {file.type.includes('pdf') || file.type.includes('document') ? (
                            <FileText className="h-5 w-5 text-blue-600" />
                          ) : (
                            <Paperclip className="h-5 w-5 text-gray-600" />
                          )}
                          <span className="text-xs text-gray-700 max-w-[100px] truncate">
                            {file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(file.id)}
                            className="text-red-500 hover:text-red-700 transition-colors"
                            aria-label="Remove file"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action Bar - Insights dropdown and feedback link */}
            <div className="flex items-center gap-3 mb-3 max-w-5xl">
              <InsightsDropdown onInsightSelected={(prompt, insightData) => handleInsightPrefill(prompt, insightData)} />
              <Link href="/feedback" className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1">
                Send Feedback
              </Link>
            </div>

            {/* Input Form - Optimized for Desktop with reduced width */}
            <form 
              onSubmit={handleSubmit} 
              className="flex-1 flex flex-col max-w-4xl"
              suppressHydrationWarning
            >
              {/* Hidden file input */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.doc,.docx,.txt"
                onChange={handleFileSelect}
                className="hidden"
                aria-label="File upload"
              />
              
              <div className="relative">
                <Textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about spend analysis, supplier trends, cost optimization..."
                aria-label="Message input"
                aria-describedby="input-help-text"
                className="flex-1 resize-none text-xl px-5 py-4 border-[3px] border-blue-500 focus:border-blue-600 focus:ring-2 focus:ring-blue-300 rounded-xl min-h-[120px] font-medium shadow-sm"
                style={{ borderWidth: '3px' }}
                disabled={isLoading}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSubmit(e)
                  }
                }}
              />
              </div>
              <span id="input-help-text" className="sr-only">
                Press Enter to send, Shift+Enter for new line
              </span>
              <div className="flex justify-end items-center mt-3">
                <Button
                  type="submit"
                  disabled={(!input.trim() && attachments.length === 0) || isLoading}
                  size="lg"
                  aria-label={isLoading ? 'Sending message...' : 'Send message'}
                  className="gap-2 px-6 bg-blue-600 hover:bg-blue-700"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Send className="h-5 w-5" aria-hidden="true" />
                      Send
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
      
      {/* Right Sidebar removed - artifacts now shown inline in messages */}

      {/* Keyboard Shortcuts Help Modal */}
      <KeyboardShortcutsHelp
        open={showKeyboardHelp}
        onOpenChange={setShowKeyboardHelp}
      />

      {/* Thread Creation Dialog */}
      <Dialog open={showThreadDialog} onOpenChange={setShowThreadDialog}>
        <DialogContent 
          className="sm:max-w-[500px]"
          aria-labelledby="thread-dialog-title"
          aria-describedby="thread-dialog-description"
        >
          <DialogHeader>
            <DialogTitle id="thread-dialog-title">Start a Thread</DialogTitle>
            <DialogDescription id="thread-dialog-description">
              Create a focused discussion based on this message
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Parent message preview */}
            {selectedMessageForThread && (
              <div className="bg-gray-50 p-3 rounded-lg text-sm border border-gray-200" role="note">
                <p className="text-gray-600 mb-1 font-medium">Following up on:</p>
                <p className="text-gray-900 line-clamp-3">
                  {selectedMessageForThread.content.substring(0, 200)}
                  {selectedMessageForThread.content.length > 200 ? '...' : ''}
                </p>
              </div>
            )}
            
            {/* Thread title */}
            <div className="space-y-2">
              <Label htmlFor="thread-title">Thread Title</Label>
              <Input
                id="thread-title"
                placeholder="e.g., Supplier Analysis Deep Dive"
                value={threadTitle}
                onChange={(e) => setThreadTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && threadTitle.trim()) {
                    handleCreateThread()
                  } else if (e.key === 'Escape') {
                    setShowThreadDialog(false)
                  }
                }}
                aria-required="true"
                autoFocus
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setShowThreadDialog(false)}
              aria-label="Cancel thread creation"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleCreateThread}
              disabled={!threadTitle.trim()}
              aria-label="Create new thread"
            >
              Create Thread
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      
      {/* Insight Summary Panel - Shows when insight is selected from sidebar */}
      <InsightSummaryPanel />
    </div>
  )
}
