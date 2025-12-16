/**
 * Simplified Unified Storage - Local Storage Only
 * 
 * Provides a simple storage interface for chat history using browser localStorage
 */

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  sqlQuery?: string
  metadata?: any
}

export interface SavedChat {
  id: string
  messages: ChatMessage[]
  userId: string
  createdAt: Date
  updatedAt: Date
}

export interface MessageFeedback {
  messageId: string
  userId: string
  rating: 'positive' | 'negative'
  comment?: string
  createdAt: Date
  updatedAt: Date
}

export interface EvidenceReference {
  id: string
  messageId: string
  userId: string
  source: string
  data: any
  createdAt: Date
  updatedAt: Date
}

export class UnifiedStorageService {
  private static instance: UnifiedStorageService

  private constructor() {}

  static getInstance(): UnifiedStorageService {
    if (!UnifiedStorageService.instance) {
      UnifiedStorageService.instance = new UnifiedStorageService()
    }
    return UnifiedStorageService.instance
  }

  async saveChat(chatId: string, messages: ChatMessage[], userId: string): Promise<SavedChat | null> {
    try {
      const savedChat: SavedChat = {
        id: chatId,
        messages,
        userId,
        createdAt: new Date(),
        updatedAt: new Date()
      }

      if (typeof window !== 'undefined') {
        const chats = this.getLocalChats()
        const existingIndex = chats.findIndex(c => c.id === chatId)
        
        if (existingIndex >= 0) {
          chats[existingIndex] = savedChat
        } else {
          chats.push(savedChat)
        }
        
        localStorage.setItem('finsight-chats', JSON.stringify(chats))
      }

      return savedChat
    } catch (error) {
      console.error('Failed to save chat:', error)
      return null
    }
  }

  async getAllChats(userId: string): Promise<SavedChat[]> {
    try {
      if (typeof window !== 'undefined') {
        return this.getLocalChats()
      }
      return []
    } catch (error) {
      console.error('Failed to get chats:', error)
      return []
    }
  }

  async getChat(chatId: string, userId: string): Promise<SavedChat | null> {
    try {
      if (typeof window !== 'undefined') {
        const chats = this.getLocalChats()
        return chats.find(c => c.id === chatId) || null
      }
      return null
    } catch (error) {
      console.error('Failed to get chat:', error)
      return null
    }
  }

  async deleteChat(chatId: string, userId: string): Promise<boolean> {
    try {
      if (typeof window !== 'undefined') {
        const chats = this.getLocalChats()
        const filtered = chats.filter(c => c.id !== chatId)
        localStorage.setItem('finsight-chats', JSON.stringify(filtered))
        return true
      }
      return false
    } catch (error) {
      console.error('Failed to delete chat:', error)
      return false
    }
  }

  private getLocalChats(): SavedChat[] {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('finsight-chats')
        return stored ? JSON.parse(stored) : []
      }
      return []
    } catch (error) {
      console.error('Failed to parse chats:', error)
      return []
    }
  }

  generateChatId(): string {
    return `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  async storeMessageData(messageId: string, userId: string, data: { sqlQuery?: string; responseData?: any }): Promise<void> {
    // Stub for compatibility
  }

  async getMessageSQLQuery(messageId: string, userId: string): Promise<string | null> {
    return null
  }

  async getMessageResponseData(messageId: string, userId: string): Promise<any | null> {
    return null
  }

  async storeEvidenceReference(evidenceRef: Omit<EvidenceReference, 'createdAt' | 'updatedAt'>): Promise<void> {
    // Stub for compatibility
  }

  async getEvidenceReferences(messageId: string, userId: string): Promise<EvidenceReference[]> {
    return []
  }

  async getEvidenceReference(evidenceId: string, userId: string): Promise<EvidenceReference | null> {
    return null
  }

  async storeFeedback(feedback: Omit<MessageFeedback, 'createdAt' | 'updatedAt'>): Promise<void> {
    // Stub for compatibility
  }

  async getFeedback(messageId: string, userId: string): Promise<MessageFeedback | null> {
    return null
  }

  async getUserFeedback(userId: string): Promise<MessageFeedback[]> {
    return []
  }

  async getFeedbackStats(userId: string): Promise<{ positive: number; negative: number; total: number }> {
    return { positive: 0, negative: 0, total: 0 }
  }

  async getMessageWithEvidence(messageId: string, userId: string): Promise<any> {
    return null
  }

  async getConversationContext(messageIds: string[], userId: string): Promise<any[]> {
    return []
  }

  async initializeUserWithExamples(userId: string): Promise<void> {
    // Stub for compatibility
  }

  async cleanupUserData(userId: string): Promise<void> {
    // Stub for compatibility
  }

  async migrateFromLocalStorage(userId: string): Promise<{ migrated: number; errors: number }> {
    return { migrated: 0, errors: 0 }
  }
}

export const unifiedStorage = UnifiedStorageService.getInstance()
