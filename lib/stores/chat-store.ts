import { create } from 'zustand'
import type { ThinkingEvent, CitationEvent, FollowUpQuestionsEvent, ArtifactEvent } from '@/lib/types/streaming-events'

export interface Source {
  id: string
  title: string
  type: 'insight' | 'evidence' | 'table' | 'query' | 'document'
  content?: string
  url?: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  persona?: 'pro' | 'insight'
  thinkingSteps?: ThinkingEvent[]
  thinkingSummary?: { bullets: string[], persona: string }
  citations?: CitationEvent[]
  followUpQuestions?: FollowUpQuestionsEvent
  artifacts?: ArtifactEvent[]
  error?: string
  retryCount?: number
  userMessageForRetry?: string
  sources?: Source[]
  suggestions?: string[]
  originalQuery?: string
  timestamp?: Date
  isSystemMessage?: boolean
  attachments?: FileAttachment[]
  insightId?: number // When response was generated with insight context
  insightTitle?: string // Title of the insight for display
  runId?: number // Query run ID for feedback tracking (Text-to-SQL closed loop)
  generatedSql?: string // SQL generated for this message (for feedback UI)
}

export interface FileAttachment {
  id: string
  name: string
  type: string
  size: number
  url?: string
  preview?: string // Base64 preview for images
}

export interface InsightModeContext {
  insightId: number
  title: string
  category: string
  summary: string
  savingsAmount?: number
  baselineAmount?: number
  confidence?: number
  keyFindings?: string[]
  recommendations?: string[]
  hfmEntity?: string
  timePeriod?: string
}

// Helper to hydrate insight mode from localStorage
function getPersistedInsightMode(): { insightId: number | null; context: InsightModeContext | null; persona: 'pro' | 'insight' } {
  if (typeof window === 'undefined') {
    return { insightId: null, context: null, persona: 'pro' }
  }
  try {
    const stored = localStorage.getItem('finsight_insight_mode')
    if (stored) {
      const parsed = JSON.parse(stored)
      // Only restore if context was saved recently (within 24 hours)
      const activatedAt = new Date(parsed.activatedAt)
      const now = new Date()
      const hoursDiff = (now.getTime() - activatedAt.getTime()) / (1000 * 60 * 60)
      if (hoursDiff < 24 && parsed.insightId && parsed.context) {
        return {
          insightId: parsed.insightId,
          context: parsed.context,
          persona: 'insight'
        }
      }
    }
  } catch (e) {
    console.warn('[ChatStore] Failed to hydrate insight mode from localStorage:', e)
  }
  return { insightId: null, context: null, persona: 'pro' }
}

export interface ChatState {
  // Messages
  messages: Message[]
  setMessages: (messages: Message[] | ((prev: Message[]) => Message[])) => void
  addMessage: (message: Message) => void
  updateMessage: (id: string, updates: Partial<Message>) => void
  removeMessage: (id: string) => void
  clearMessages: () => void
  
  // Input state
  input: string
  setInput: (input: string) => void
  
  // File attachments
  attachments: FileAttachment[]
  addAttachment: (file: FileAttachment) => void
  removeAttachment: (id: string) => void
  clearAttachments: () => void
  
  // Loading & Status
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
  processingStage: 'analyzing' | 'retrieving' | 'generating' | 'complete'
  setProcessingStage: (stage: 'analyzing' | 'retrieving' | 'generating' | 'complete') => void
  
  // Streaming state
  streamingThinkingSteps: ThinkingEvent[]
  setStreamingThinkingSteps: (steps: ThinkingEvent[] | ((prev: ThinkingEvent[]) => ThinkingEvent[])) => void
  streamingThinkingSummary: { bullets: string[], persona: string } | null
  setStreamingThinkingSummary: (summary: { bullets: string[], persona: string } | null) => void
  
  // Persona & Configuration
  persona: 'pro' | 'insight'
  setPersona: (persona: 'pro' | 'insight') => void
  
  // Session management
  currentConversationId: string
  setCurrentConversationId: (id: string) => void
  currentChatId: number | null
  setCurrentChatId: (id: number | null) => void
  isChatSaved: boolean
  setIsChatSaved: (saved: boolean) => void
  
  // Insight context
  activeInsightContext: any | null
  setActiveInsightContext: (context: any | null) => void
  
  // Insight Mode (Task 7, 8, 11)
  activeInsightId: number | null
  setActiveInsightId: (id: number | null) => void
  insightModeContext: InsightModeContext | null
  setInsightModeContext: (context: InsightModeContext | null) => void
  activateInsightMode: (insightId: number, context: InsightModeContext) => void
  deactivateInsightMode: () => void
  hydrateInsightMode: () => boolean // Returns true if insight mode was hydrated
  
  // Insight Summary Panel (side panel structured summary)
  insightSummary: any | null
  setInsightSummary: (summary: any | null) => void
  personalizedFollowUps: string[]
  setPersonalizedFollowUps: (queries: string[]) => void
  
  // Full Insight Context (complete insight data + evidence SQL)
  fullInsightContext: any | null
  setFullInsightContext: (context: any | null) => void
  
  // Failed messages for retry
  failedMessages: Map<string, { error: string, retryCount: number, userMessage: string }>
  setFailedMessage: (id: string, data: { error: string, retryCount: number, userMessage: string }) => void
  removeFailedMessage: (id: string) => void
  
  // Editing
  editingMessageId: string | null
  setEditingMessageId: (id: string | null) => void
  editedContent: string
  setEditedContent: (content: string) => void
  
  // UI State
  historySidebarCollapsed: boolean
  setHistorySidebarCollapsed: (collapsed: boolean) => void
  mobileSidebarOpen: boolean
  setMobileSidebarOpen: (open: boolean) => void
  artifactsPanelCollapsed: boolean
  setArtifactsPanelCollapsed: (collapsed: boolean) => void
  highlightedArtifactId: string | null
  setHighlightedArtifactId: (id: string | null) => void
}

export const useChatStore = create<ChatState>((set) => ({
  // Messages
  messages: [],
  setMessages: (messages) => 
    set((state) => ({ 
      messages: typeof messages === 'function' ? messages(state.messages) : messages 
    })),
  addMessage: (message) => 
    set((state) => ({ messages: [...state.messages, message] })),
  updateMessage: (id, updates) =>
    set((state) => ({
      messages: state.messages.map((msg) =>
        msg.id === id ? { ...msg, ...updates } : msg
      ),
    })),
  removeMessage: (id) =>
    set((state) => ({
      messages: state.messages.filter((msg) => msg.id !== id),
    })),
  clearMessages: () => set({ messages: [] }),
  
  // Input state
  input: '',
  setInput: (input) => set({ input }),
  
  // File attachments
  attachments: [],
  addAttachment: (file) =>
    set((state) => ({ attachments: [...state.attachments, file] })),
  removeAttachment: (id) =>
    set((state) => ({
      attachments: state.attachments.filter((f) => f.id !== id),
    })),
  clearAttachments: () => set({ attachments: [] }),
  
  // Loading & Status
  isLoading: false,
  setIsLoading: (loading) => set({ isLoading: loading }),
  processingStage: 'analyzing',
  setProcessingStage: (stage) => set({ processingStage: stage }),
  
  // Streaming state
  streamingThinkingSteps: [],
  setStreamingThinkingSteps: (steps) =>
    set((state) => ({
      streamingThinkingSteps: typeof steps === 'function' ? steps(state.streamingThinkingSteps) : steps
    })),
  streamingThinkingSummary: null,
  setStreamingThinkingSummary: (summary) => set({ streamingThinkingSummary: summary }),
  
  // Persona & Configuration
  persona: 'pro',
  setPersona: (persona) => set({ persona }),
  
  // Session management
  currentConversationId: '',
  setCurrentConversationId: (id) => set({ currentConversationId: id }),
  currentChatId: null,
  setCurrentChatId: (id) => set({ currentChatId: id }),
  isChatSaved: false,
  setIsChatSaved: (saved) => set({ isChatSaved: saved }),
  
  // Insight context
  activeInsightContext: null,
  setActiveInsightContext: (context) => set({ activeInsightContext: context }),
  
  // Insight Mode (Task 7, 8, 11)
  activeInsightId: null,
  setActiveInsightId: (id) => set({ activeInsightId: id }),
  insightModeContext: null,
  setInsightModeContext: (context) => set({ insightModeContext: context }),
  activateInsightMode: (insightId, context) => set((state) => {
    // Generate a unique message ID
    const messageId = `insight-system-${Date.now()}`
    
    // Persist insight mode state to localStorage for session recovery
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('finsight_insight_mode', JSON.stringify({
          insightId,
          context,
          activatedAt: new Date().toISOString()
        }))
      } catch (e) {
        console.warn('[ChatStore] Failed to persist insight mode to localStorage:', e)
      }
    }
    
    // Build a structured CFO-grade summary
    const formatCurrency = (amount?: number) => {
      if (!amount) return 'N/A'
      if (amount >= 1000000) return `$${(amount / 1000000).toFixed(1)}M`
      if (amount >= 1000) return `$${(amount / 1000).toFixed(0)}K`
      return `$${amount.toFixed(0)}`
    }
    
    let summaryContent = `## Insight Mode: ${context.title}\n\n`
    summaryContent += `**Category**: ${context.category}\n`
    if (context.hfmEntity) summaryContent += `**Entity**: ${context.hfmEntity}\n`
    if (context.timePeriod) summaryContent += `**Time Period**: ${context.timePeriod}\n`
    summaryContent += `\n### Summary\n${context.summary}\n`
    
    if (context.savingsAmount || context.baselineAmount) {
      summaryContent += `\n### Financial Impact\n`
      if (context.savingsAmount) summaryContent += `- **Estimated Savings**: ${formatCurrency(context.savingsAmount)}\n`
      if (context.baselineAmount) summaryContent += `- **Baseline Spend**: ${formatCurrency(context.baselineAmount)}\n`
      if (context.confidence) summaryContent += `- **Confidence**: ${Math.round(context.confidence * 100)}%\n`
    }
    
    if (context.keyFindings && context.keyFindings.length > 0) {
      summaryContent += `\n### Key Findings\n`
      context.keyFindings.forEach(finding => {
        summaryContent += `- ${finding}\n`
      })
    }
    
    if (context.recommendations && context.recommendations.length > 0) {
      summaryContent += `\n### Recommendations\n`
      context.recommendations.forEach(rec => {
        summaryContent += `- ${rec}\n`
      })
    }
    
    summaryContent += `\n---\n*Ask me questions about this insight. I'll provide analysis based on the underlying evidence and data.*`
    
    // Create a synthetic system message with the insight summary
    const systemMessage: Message = {
      id: messageId,
      role: 'assistant',
      content: summaryContent,
      persona: 'insight',
      isSystemMessage: true,
      timestamp: new Date(),
      suggestions: [
        `What are the key drivers behind this ${context.category.toLowerCase()} opportunity?`,
        `Show me the supporting evidence for this insight`,
        `What are the implementation risks?`,
        `How was the ${formatCurrency(context.savingsAmount)} savings estimate calculated?`
      ]
    }
    
    return {
      persona: 'insight',
      activeInsightId: insightId,
      insightModeContext: context,
      activeInsightContext: context,
      messages: [...state.messages, systemMessage]
    }
  }),
  deactivateInsightMode: () => {
    // Clear localStorage persistence
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('finsight_insight_mode')
      } catch (e) {
        console.warn('[ChatStore] Failed to clear insight mode from localStorage:', e)
      }
    }
    set({
      persona: 'pro',
      activeInsightId: null,
      insightModeContext: null,
      activeInsightContext: null
    })
  },
  
  hydrateInsightMode: () => {
    const persisted = getPersistedInsightMode()
    if (persisted.insightId && persisted.context) {
      console.log('[ChatStore] Hydrating insight mode from localStorage, insightId:', persisted.insightId)
      set({
        persona: 'insight',
        activeInsightId: persisted.insightId,
        insightModeContext: persisted.context,
        activeInsightContext: persisted.context
      })
      return true
    }
    return false
  },
  
  // Failed messages
  failedMessages: new Map(),
  setFailedMessage: (id, data) =>
    set((state) => {
      const newMap = new Map(state.failedMessages)
      newMap.set(id, data)
      return { failedMessages: newMap }
    }),
  removeFailedMessage: (id) =>
    set((state) => {
      const newMap = new Map(state.failedMessages)
      newMap.delete(id)
      return { failedMessages: newMap }
    }),
  
  // Editing
  editingMessageId: null,
  setEditingMessageId: (id) => set({ editingMessageId: id }),
  editedContent: '',
  setEditedContent: (content) => set({ editedContent: content }),
  
  // Insight Summary Panel
  insightSummary: null,
  setInsightSummary: (summary) => set({ insightSummary: summary }),
  personalizedFollowUps: [],
  setPersonalizedFollowUps: (queries) => set({ personalizedFollowUps: queries }),
  
  // Full Insight Context
  fullInsightContext: null,
  setFullInsightContext: (context) => set({ fullInsightContext: context }),
  
  // UI State
  historySidebarCollapsed: false,
  setHistorySidebarCollapsed: (collapsed) => set({ historySidebarCollapsed: collapsed }),
  mobileSidebarOpen: false,
  setMobileSidebarOpen: (open) => set({ mobileSidebarOpen: open }),
  artifactsPanelCollapsed: true,
  setArtifactsPanelCollapsed: (collapsed) => set({ artifactsPanelCollapsed: collapsed }),
  highlightedArtifactId: null,
  setHighlightedArtifactId: (id) => set({ highlightedArtifactId: id }),
}))

// Export selector hooks for better performance
export const useChatMessages = () => useChatStore((state) => state.messages)
export const useChatInput = () => useChatStore((state) => state.input)
export const useChatLoading = () => useChatStore((state) => state.isLoading)
export const useChatPersona = () => useChatStore((state) => state.persona)
export const useChatAttachments = () => useChatStore((state) => state.attachments)

// Get the store API for direct access
export const useChatStoreApi = () => useChatStore
