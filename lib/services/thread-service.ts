/**
 * Thread Service
 * 
 * Manages conversation threading functionality
 * Allows users to reply to specific messages and create branching conversations
 */

import Database from '@/lib/database'
import type { SavedChat } from '@/lib/storage/database-chat-storage'

export interface ThreadMetadata {
  parentMessageId: string
  threadPath: string
  isThread: boolean
  rootChatId: number
}

export interface BreadcrumbItem {
  id: number
  title: string
  level: number
}

export class ThreadService {
  private static instance: ThreadService

  private constructor() {}

  static getInstance(): ThreadService {
    if (!ThreadService.instance) {
      ThreadService.instance = new ThreadService()
    }
    return ThreadService.instance
  }

  /**
   * Get all threads from a specific message
   * @param messageId - ID of the parent message
   * @param userId - User ID for authorization
   */
  async getThreads(messageId: string, userId: string): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, title, messages, mode, created_at, updated_at, 
                folder, share_id, is_shared, artifacts, tags, category,
                parent_message_id, thread_path, is_thread, root_chat_id
         FROM saved_chats
         WHERE user_id = $1 
           AND parent_message_id = $2
           AND is_thread = true
         ORDER BY created_at DESC`,
        [userId, messageId]
      )

      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[ThreadService] Failed to get threads:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Create a new thread reply
   * @param userId - User ID for ownership
   * @param rootChatId - Original conversation ID
   * @param parentMessageId - ID of the message being replied to
   * @param title - Thread title
   */
  async createThread(
    userId: string,
    rootChatId: number,
    parentMessageId: string,
    title: string
  ): Promise<SavedChat | null> {
    const client = await Database.getClient()
    
    try {
      // Get parent chat to build thread path
      const parentResult = await client.query(
        'SELECT thread_path FROM saved_chats WHERE id = $1',
        [rootChatId]
      )

      let threadPath = '1'
      if (parentResult.rows.length > 0 && parentResult.rows[0].thread_path) {
        const parentPath = parentResult.rows[0].thread_path
        // Count existing threads at this level to get next sequence number
        const countResult = await client.query(
          `SELECT COUNT(*) as count 
           FROM saved_chats 
           WHERE parent_message_id = $1`,
          [parentMessageId]
        )
        const nextSequence = parseInt(countResult.rows[0].count) + 1
        threadPath = `${parentPath}.${nextSequence}`
      }

      // Create new thread chat
      const result = await client.query(
        `INSERT INTO saved_chats (
           user_id, title, messages, mode, folder, 
           parent_message_id, thread_path, is_thread, root_chat_id,
           created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         RETURNING id, title, messages, mode, created_at, updated_at, 
                   folder, share_id, is_shared, artifacts, tags, category,
                   parent_message_id, thread_path, is_thread, root_chat_id`,
        [
          userId,
          title,
          JSON.stringify([]), // Empty messages array initially
          'pro',
          'Threads',
          parentMessageId,
          threadPath,
          true,
          rootChatId
        ]
      )

      if (result.rows.length === 0) {
        return null
      }

      console.log(`[ThreadService] Thread created: ID ${result.rows[0].id}, Path: ${threadPath}`)
      return this.mapRowToSavedChat(result.rows[0])
    } catch (error) {
      console.error('[ThreadService] Failed to create thread:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Get thread breadcrumb path for navigation
   * @param chatId - Current chat ID
   * @param userId - User ID for authorization
   */
  async getThreadBreadcrumb(chatId: number, userId: string): Promise<BreadcrumbItem[]> {
    const client = await Database.getClient()
    
    try {
      // Get current chat
      const chatResult = await client.query(
        `SELECT id, title, thread_path, root_chat_id, is_thread
         FROM saved_chats
         WHERE id = $1 AND user_id = $2`,
        [chatId, userId]
      )

      if (chatResult.rows.length === 0 || !chatResult.rows[0].is_thread) {
        return []
      }

      const chat = chatResult.rows[0]
      const breadcrumbs: BreadcrumbItem[] = []

      // Add root chat
      if (chat.root_chat_id) {
        const rootResult = await client.query(
          'SELECT id, title FROM saved_chats WHERE id = $1',
          [chat.root_chat_id]
        )
        
        if (rootResult.rows.length > 0) {
          breadcrumbs.push({
            id: rootResult.rows[0].id,
            title: rootResult.rows[0].title,
            level: 0
          })
        }
      }

      // Parse thread path to find intermediate threads
      if (chat.thread_path) {
        const pathParts = chat.thread_path.split('.')
        
        // For each level in the path (except current), find the chat
        for (let i = 1; i < pathParts.length - 1; i++) {
          const partialPath = pathParts.slice(0, i + 1).join('.')
          const intermediateResult = await client.query(
            `SELECT id, title 
             FROM saved_chats 
             WHERE thread_path = $1 AND user_id = $2`,
            [partialPath, userId]
          )
          
          if (intermediateResult.rows.length > 0) {
            breadcrumbs.push({
              id: intermediateResult.rows[0].id,
              title: intermediateResult.rows[0].title,
              level: i
            })
          }
        }
      }

      // Add current chat
      breadcrumbs.push({
        id: chat.id,
        title: chat.title,
        level: breadcrumbs.length
      })

      return breadcrumbs
    } catch (error) {
      console.error('[ThreadService] Failed to get breadcrumb:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Count thread replies for a message
   * @param messageId - ID of the parent message
   * @param userId - User ID for authorization
   */
  async getThreadCount(messageId: string, userId: string): Promise<number> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT COUNT(*) as count
         FROM saved_chats
         WHERE user_id = $1 
           AND parent_message_id = $2
           AND is_thread = true`,
        [userId, messageId]
      )

      return parseInt(result.rows[0].count) || 0
    } catch (error) {
      console.error('[ThreadService] Failed to get thread count:', error)
      return 0
    } finally {
      client.release()
    }
  }

  /**
   * Map database row to SavedChat object
   */
  private mapRowToSavedChat(row: any): SavedChat {
    return {
      id: row.id,
      title: row.title,
      messages: typeof row.messages === 'string' ? JSON.parse(row.messages) : row.messages,
      mode: row.mode || 'pro',
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      folder: row.folder,
      shareId: row.share_id,
      isShared: row.is_shared,
      artifacts: typeof row.artifacts === 'string' ? JSON.parse(row.artifacts) : (row.artifacts || []),
      tags: typeof row.tags === 'string' ? JSON.parse(row.tags) : (row.tags || []),
      category: row.category
    }
  }
}

export const threadService = ThreadService.getInstance()
