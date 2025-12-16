/**
 * Database Chat Storage Service
 * 
 * PostgreSQL-backed chat storage using the saved_chats table
 * Replaces localStorage with persistent database storage
 */

import Database from '@/lib/database'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  persona?: 'quick' | 'pro'
  artifacts?: any[]
  citations?: any[]
  metadata?: any
}

export interface SavedChat {
  id: number
  title: string
  messages: ChatMessage[]
  mode: string
  createdAt: Date
  updatedAt: Date
  folder?: string
  shareId?: string
  isShared?: boolean
  artifacts?: any[]
  tags?: string[]
  category?: string
}

export class DatabaseChatStorageService {
  private static instance: DatabaseChatStorageService

  private constructor() {}

  static getInstance(): DatabaseChatStorageService {
    if (!DatabaseChatStorageService.instance) {
      DatabaseChatStorageService.instance = new DatabaseChatStorageService()
    }
    return DatabaseChatStorageService.instance
  }

  /**
   * Save or update a chat conversation
   * @param userId - User ID for ownership and authorization
   */
  async saveChat(
    userId: string,
    title: string,
    messages: ChatMessage[],
    mode: string = 'pro',
    options?: {
      folder?: string
      artifacts?: any[]
      tags?: string[]
      category?: string
    }
  ): Promise<SavedChat | null> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `INSERT INTO saved_chats (user_id, title, messages, mode, folder, artifacts, tags, category, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
         RETURNING id, title, messages, mode, created_at, updated_at, folder, share_id, is_shared, artifacts, tags, category`,
        [
          userId,
          title,
          JSON.stringify(messages),
          mode,
          options?.folder || 'Uncategorized',
          JSON.stringify(options?.artifacts || []),
          JSON.stringify(options?.tags || []),
          options?.category || null
        ]
      )

      if (result.rows.length === 0) {
        return null
      }

      const row = result.rows[0]
      console.log(`[DatabaseChatStorage] Chat saved for user ${userId}, ID: ${row.id}`)
      return this.mapRowToSavedChat(row)
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to save chat:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Update an existing chat
   * @param userId - User ID for authorization
   */
  async updateChat(
    chatId: number,
    userId: string,
    updates: {
      title?: string
      messages?: ChatMessage[]
      mode?: string
      folder?: string
      artifacts?: any[]
      tags?: string[]
    }
  ): Promise<SavedChat | null> {
    const client = await Database.getClient()
    
    try {
      const setClauses: string[] = ['updated_at = NOW()']
      const values: any[] = []
      let paramIndex = 1

      if (updates.title !== undefined) {
        setClauses.push(`title = $${paramIndex++}`)
        values.push(updates.title)
      }
      if (updates.messages !== undefined) {
        setClauses.push(`messages = $${paramIndex++}`)
        values.push(JSON.stringify(updates.messages))
      }
      if (updates.mode !== undefined) {
        setClauses.push(`mode = $${paramIndex++}`)
        values.push(updates.mode)
      }
      if (updates.folder !== undefined) {
        setClauses.push(`folder = $${paramIndex++}`)
        values.push(updates.folder)
      }
      if (updates.artifacts !== undefined) {
        setClauses.push(`artifacts = $${paramIndex++}`)
        values.push(JSON.stringify(updates.artifacts))
      }
      if (updates.tags !== undefined) {
        setClauses.push(`tags = $${paramIndex++}`)
        values.push(JSON.stringify(updates.tags))
      }

      values.push(chatId)
      values.push(userId)

      const result = await client.query(
        `UPDATE saved_chats 
         SET ${setClauses.join(', ')}
         WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
         RETURNING id, title, messages, mode, created_at, updated_at, folder, share_id, is_shared, artifacts, tags, category`,
        values
      )

      if (result.rows.length === 0) {
        return null
      }

      return this.mapRowToSavedChat(result.rows[0])
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to update chat:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Get all chats for a user, optionally filtered by folder
   * @param userId - User ID for authorization
   */
  async getAllChats(userId: string, options?: {
    folder?: string
    limit?: number
    offset?: number
  }): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const { folder, limit = 50, offset = 0 } = options || {}
      
      let query = `
        SELECT id, title, messages, mode, created_at, updated_at, 
               folder, share_id, is_shared, artifacts, tags, category
        FROM saved_chats
        WHERE user_id = $1
      `
      const values: any[] = [userId]
      
      if (folder) {
        query += ` AND folder = $2`
        values.push(folder)
        query += ` ORDER BY updated_at DESC LIMIT $3 OFFSET $4`
        values.push(limit, offset)
      } else {
        query += ` ORDER BY updated_at DESC LIMIT $2 OFFSET $3`
        values.push(limit, offset)
      }

      const result = await client.query(query, values)
      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get chats:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Get a single chat by ID
   * @param userId - User ID for authorization
   */
  async getChatById(chatId: number, userId: string): Promise<SavedChat | null> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, title, messages, mode, created_at, updated_at, 
                folder, share_id, is_shared, artifacts, tags, category
         FROM saved_chats
         WHERE id = $1 AND user_id = $2`,
        [chatId, userId]
      )

      if (result.rows.length === 0) {
        return null
      }

      return this.mapRowToSavedChat(result.rows[0])
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get chat:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Delete a chat
   * @param userId - User ID for authorization
   */
  async deleteChat(chatId: number, userId: string): Promise<boolean> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        'DELETE FROM saved_chats WHERE id = $1 AND user_id = $2',
        [chatId, userId]
      )

      return result.rowCount !== null && result.rowCount > 0
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to delete chat:', error)
      return false
    } finally {
      client.release()
    }
  }

  /**
   * Get folder list with chat counts for a user
   * @param userId - User ID for authorization
   */
  async getFolders(userId: string): Promise<Array<{ name: string; count: number }>> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT folder as name, COUNT(*) as count
         FROM saved_chats
         WHERE user_id = $1
         GROUP BY folder
         ORDER BY count DESC`,
        [userId]
      )

      return result.rows.map(row => ({
        name: row.name || 'Uncategorized',
        count: parseInt(row.count)
      }))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get folders:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Search chats by title or content for a user
   * @param userId - User ID for authorization
   */
  async searchChats(query: string, userId: string, limit: number = 20): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, title, messages, mode, created_at, updated_at, 
                folder, share_id, is_shared, artifacts, tags, category
         FROM saved_chats
         WHERE user_id = $1
           AND (title ILIKE $2 OR messages::text ILIKE $2)
         ORDER BY updated_at DESC
         LIMIT $3`,
        [userId, `%${query}%`, limit]
      )

      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to search chats:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Advanced full-text search with filters
   * @param userId - User ID for authorization
   * @param searchQuery - Search text (searches title and message content)
   * @param options - Advanced filter options
   */
  async searchChatsFullText(
    userId: string,
    searchQuery: string,
    options?: {
      folder?: string
      mode?: string
      dateFrom?: Date
      dateTo?: Date
      sortBy?: 'recent' | 'oldest' | 'alphabetical' | 'messages' | 'relevant'
      limit?: number
    }
  ): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const { folder, mode, dateFrom, dateTo, sortBy = 'recent', limit = 50 } = options || {}
      
      const whereClauses: string[] = ['user_id = $1']
      const values: any[] = [userId]
      let paramIndex = 2

      if (searchQuery.trim()) {
        whereClauses.push(`(title ILIKE $${paramIndex} OR messages::text ILIKE $${paramIndex})`)
        values.push(`%${searchQuery}%`)
        paramIndex++
      }

      if (folder && folder !== 'all') {
        whereClauses.push(`folder = $${paramIndex}`)
        values.push(folder)
        paramIndex++
      }

      if (mode && mode !== 'all') {
        whereClauses.push(`mode = $${paramIndex}`)
        values.push(mode)
        paramIndex++
      }

      if (dateFrom) {
        whereClauses.push(`created_at >= $${paramIndex}`)
        values.push(dateFrom)
        paramIndex++
      }

      if (dateTo) {
        whereClauses.push(`created_at <= $${paramIndex}`)
        values.push(dateTo)
        paramIndex++
      }

      let orderByClause = 'ORDER BY updated_at DESC'
      
      switch (sortBy) {
        case 'oldest':
          orderByClause = 'ORDER BY created_at ASC'
          break
        case 'alphabetical':
          orderByClause = 'ORDER BY title ASC'
          break
        case 'messages':
          orderByClause = 'ORDER BY jsonb_array_length(messages) DESC'
          break
        case 'relevant':
          if (searchQuery.trim()) {
            orderByClause = `ORDER BY 
              CASE 
                WHEN title ILIKE $${values.length + 1} THEN 1
                ELSE 2
              END,
              updated_at DESC`
            values.push(`%${searchQuery}%`)
          } else {
            orderByClause = 'ORDER BY updated_at DESC'
          }
          break
        case 'recent':
        default:
          orderByClause = 'ORDER BY updated_at DESC'
          break
      }

      const query = `
        SELECT id, title, messages, mode, created_at, updated_at, 
               folder, share_id, is_shared, artifacts, tags, category
        FROM saved_chats
        WHERE ${whereClauses.join(' AND ')}
        ${orderByClause}
        LIMIT $${values.length + 1}
      `
      values.push(limit)

      const result = await client.query(query, values)
      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to search chats with filters:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Generate a smart title from the first user message
   */
  generateTitle(messages: ChatMessage[]): string {
    const firstUserMessage = messages.find(m => m.role === 'user')
    if (!firstUserMessage) {
      return 'New Chat'
    }

    const content = firstUserMessage.content.trim()
    
    // Truncate to 60 characters and add ellipsis if needed
    if (content.length > 60) {
      return content.substring(0, 57) + '...'
    }
    
    return content
  }

  /**
   * Move a chat to a different folder
   * @param chatId - Chat ID to move
   * @param folderName - Target folder name (or null for "Uncategorized")
   * @param userId - User ID for authorization
   */
  async moveChatToFolder(
    chatId: number,
    folderName: string | null,
    userId: string
  ): Promise<boolean> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `UPDATE saved_chats 
         SET folder = $1, updated_at = NOW()
         WHERE id = $2 AND user_id = $3`,
        [folderName || 'Uncategorized', chatId, userId]
      )

      return result.rowCount !== null && result.rowCount > 0
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to move chat to folder:', error)
      return false
    } finally {
      client.release()
    }
  }

  /**
   * Get all chats in a specific folder
   * @param userId - User ID for authorization
   * @param folderName - Folder name (or null for "Uncategorized")
   */
  async getChatsByFolder(
    userId: string,
    folderName: string | null
  ): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, title, messages, mode, created_at, updated_at, 
                folder, share_id, is_shared, artifacts, tags, category
         FROM saved_chats
         WHERE user_id = $1 AND folder = $2
         ORDER BY updated_at DESC`,
        [userId, folderName || 'Uncategorized']
      )

      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get chats by folder:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Create a thread chat with thread metadata
   * @param userId - User ID for ownership
   * @param title - Thread title
   * @param threadMetadata - Thread metadata (parent, path, root)
   */
  async createThreadChat(
    userId: string,
    title: string,
    messages: ChatMessage[],
    threadMetadata: {
      parentMessageId: string
      threadPath: string
      rootChatId: number
    }
  ): Promise<SavedChat | null> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `INSERT INTO saved_chats (
           user_id, title, messages, mode, folder, 
           parent_message_id, thread_path, is_thread, root_chat_id,
           created_at, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         RETURNING id, title, messages, mode, created_at, updated_at, 
                   folder, share_id, is_shared, artifacts, tags, category`,
        [
          userId,
          title,
          JSON.stringify(messages),
          'pro',
          'Threads',
          threadMetadata.parentMessageId,
          threadMetadata.threadPath,
          true,
          threadMetadata.rootChatId
        ]
      )

      if (result.rows.length === 0) {
        return null
      }

      console.log(`[DatabaseChatStorage] Thread chat created for user ${userId}, ID: ${result.rows[0].id}`)
      return this.mapRowToSavedChat(result.rows[0])
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to create thread chat:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Get all threads for a specific message
   * @param messageId - Parent message ID
   * @param userId - User ID for authorization
   */
  async getThreads(messageId: string, userId: string): Promise<SavedChat[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, title, messages, mode, created_at, updated_at, 
                folder, share_id, is_shared, artifacts, tags, category
         FROM saved_chats
         WHERE user_id = $1 
           AND parent_message_id = $2
           AND is_thread = true
         ORDER BY created_at DESC`,
        [userId, messageId]
      )

      return result.rows.map(row => this.mapRowToSavedChat(row))
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get threads:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Get thread breadcrumb for navigation
   * @param chatId - Current chat ID
   * @param userId - User ID for authorization
   */
  async getThreadBreadcrumb(chatId: number, userId: string): Promise<Array<{ id: number; title: string; level: number }>> {
    const client = await Database.getClient()
    
    try {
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
      const breadcrumbs: Array<{ id: number; title: string; level: number }> = []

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

      breadcrumbs.push({
        id: chat.id,
        title: chat.title,
        level: breadcrumbs.length
      })

      return breadcrumbs
    } catch (error) {
      console.error('[DatabaseChatStorage] Failed to get thread breadcrumb:', error)
      return []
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

export const databaseChatStorage = DatabaseChatStorageService.getInstance()
