/**
 * Folder Service
 * 
 * Manages chat folder CRUD operations and organization
 */

import Database from '@/lib/database'

export interface ChatFolder {
  id: number
  userId: string
  name: string
  icon?: string
  color?: string
  position: number
  createdAt: Date
  updatedAt: Date
}

export class FolderService {
  private static instance: FolderService

  private constructor() {}

  static getInstance(): FolderService {
    if (!FolderService.instance) {
      FolderService.instance = new FolderService()
    }
    return FolderService.instance
  }

  /**
   * List all folders for a user, ordered by position
   */
  async listFolders(userId: string): Promise<ChatFolder[]> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT id, user_id, name, icon, color, position, created_at, updated_at
         FROM chat_folders
         WHERE user_id = $1
         ORDER BY position ASC, created_at ASC`,
        [userId]
      )

      return result.rows.map(row => this.mapRowToFolder(row))
    } catch (error) {
      console.error('[FolderService] Failed to list folders:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Create a new folder
   */
  async createFolder(
    userId: string,
    data: {
      name: string
      icon?: string
      color?: string
    }
  ): Promise<ChatFolder> {
    const client = await Database.getClient()
    
    try {
      // Get the next position
      const positionResult = await client.query(
        'SELECT COALESCE(MAX(position), -1) + 1 as next_position FROM chat_folders WHERE user_id = $1',
        [userId]
      )
      const nextPosition = positionResult.rows[0].next_position

      const result = await client.query(
        `INSERT INTO chat_folders (user_id, name, icon, color, position, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
         RETURNING id, user_id, name, icon, color, position, created_at, updated_at`,
        [userId, data.name, data.icon || '📁', data.color || '#3B82F6', nextPosition]
      )

      return this.mapRowToFolder(result.rows[0])
    } catch (error) {
      console.error('[FolderService] Failed to create folder:', error)
      throw new Error('Failed to create folder')
    } finally {
      client.release()
    }
  }

  /**
   * Update an existing folder
   */
  async updateFolder(
    id: number,
    userId: string,
    data: {
      name?: string
      icon?: string
      color?: string
      position?: number
    }
  ): Promise<ChatFolder> {
    const client = await Database.getClient()
    
    try {
      const setClauses: string[] = ['updated_at = NOW()']
      const values: any[] = []
      let paramIndex = 1

      if (data.name !== undefined) {
        setClauses.push(`name = $${paramIndex++}`)
        values.push(data.name)
      }
      if (data.icon !== undefined) {
        setClauses.push(`icon = $${paramIndex++}`)
        values.push(data.icon)
      }
      if (data.color !== undefined) {
        setClauses.push(`color = $${paramIndex++}`)
        values.push(data.color)
      }
      if (data.position !== undefined) {
        setClauses.push(`position = $${paramIndex++}`)
        values.push(data.position)
      }

      values.push(id)
      values.push(userId)

      const result = await client.query(
        `UPDATE chat_folders 
         SET ${setClauses.join(', ')}
         WHERE id = $${paramIndex} AND user_id = $${paramIndex + 1}
         RETURNING id, user_id, name, icon, color, position, created_at, updated_at`,
        values
      )

      if (result.rows.length === 0) {
        throw new Error('Folder not found or unauthorized')
      }

      return this.mapRowToFolder(result.rows[0])
    } catch (error) {
      console.error('[FolderService] Failed to update folder:', error)
      throw new Error('Failed to update folder')
    } finally {
      client.release()
    }
  }

  /**
   * Delete a folder and move its chats to "Uncategorized"
   */
  async deleteFolder(id: number, userId: string): Promise<void> {
    const client = await Database.getClient()
    
    try {
      await client.query('BEGIN')

      // First, verify the folder belongs to the user
      const folderCheck = await client.query(
        'SELECT id, name FROM chat_folders WHERE id = $1 AND user_id = $2',
        [id, userId]
      )

      if (folderCheck.rows.length === 0) {
        throw new Error('Folder not found or unauthorized')
      }

      const folderName = folderCheck.rows[0].name

      // Move all chats in this folder to "Uncategorized"
      await client.query(
        'UPDATE saved_chats SET folder = $1 WHERE folder = $2 AND user_id = $3',
        ['Uncategorized', folderName, userId]
      )

      // Delete the folder
      await client.query(
        'DELETE FROM chat_folders WHERE id = $1 AND user_id = $2',
        [id, userId]
      )

      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      console.error('[FolderService] Failed to delete folder:', error)
      throw new Error('Failed to delete folder')
    } finally {
      client.release()
    }
  }

  /**
   * Reorder folders by updating their positions
   */
  async reorderFolders(userId: string, folderIds: number[]): Promise<void> {
    const client = await Database.getClient()
    
    try {
      await client.query('BEGIN')

      // Update each folder's position based on its index in the array
      for (let i = 0; i < folderIds.length; i++) {
        await client.query(
          'UPDATE chat_folders SET position = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3',
          [i, folderIds[i], userId]
        )
      }

      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      console.error('[FolderService] Failed to reorder folders:', error)
      throw new Error('Failed to reorder folders')
    } finally {
      client.release()
    }
  }

  /**
   * Get folder with chat count
   */
  async getFolderWithCount(id: number, userId: string): Promise<ChatFolder & { chatCount: number } | null> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT 
           f.id, f.user_id, f.name, f.icon, f.color, f.position, f.created_at, f.updated_at,
           COUNT(c.id) as chat_count
         FROM chat_folders f
         LEFT JOIN saved_chats c ON c.folder = f.name AND c.user_id = f.user_id
         WHERE f.id = $1 AND f.user_id = $2
         GROUP BY f.id`,
        [id, userId]
      )

      if (result.rows.length === 0) {
        return null
      }

      const row = result.rows[0]
      return {
        ...this.mapRowToFolder(row),
        chatCount: parseInt(row.chat_count) || 0
      }
    } catch (error) {
      console.error('[FolderService] Failed to get folder with count:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Get all folders with chat counts
   */
  async getFoldersWithCounts(userId: string): Promise<Array<ChatFolder & { chatCount: number }>> {
    const client = await Database.getClient()
    
    try {
      const result = await client.query(
        `SELECT 
           f.id, f.user_id, f.name, f.icon, f.color, f.position, f.created_at, f.updated_at,
           COUNT(c.id) as chat_count
         FROM chat_folders f
         LEFT JOIN saved_chats c ON c.folder = f.name AND c.user_id = f.user_id
         WHERE f.user_id = $1
         GROUP BY f.id
         ORDER BY f.position ASC, f.created_at ASC`,
        [userId]
      )

      return result.rows.map(row => ({
        ...this.mapRowToFolder(row),
        chatCount: parseInt(row.chat_count) || 0
      }))
    } catch (error) {
      console.error('[FolderService] Failed to get folders with counts:', error)
      return []
    } finally {
      client.release()
    }
  }

  /**
   * Map database row to ChatFolder object
   */
  private mapRowToFolder(row: any): ChatFolder {
    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      icon: row.icon,
      color: row.color,
      position: row.position || 0,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at)
    }
  }
}

export const folderService = FolderService.getInstance()
