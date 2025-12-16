import Database from '@/lib/database'
import { z } from 'zod'

// Artifact schema for type safety
export const ArtifactSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  type: z.enum(['data_table', 'sql_query', 'chart', 'summary', 'evidence']),
  title: z.string(),
  data: z.any(),
  metadata: z.object({
    query: z.string(),
    persona: z.enum(['quick', 'pro']),
    generatedAt: z.string(),
    recordCount: z.number().optional(),
    dataSource: z.string().optional(),
  }),
  createdAt: z.string(),
  expiresAt: z.string(),
})

export type Artifact = z.infer<typeof ArtifactSchema>

export class ArtifactStorage {
  private ttlDays: number = 30

  constructor(ttlDays?: number) {
    if (ttlDays) this.ttlDays = ttlDays
  }

  /**
   * Generate unique artifact ID
   */
  private generateId(): string {
    return `art_${Date.now()}_${Math.random().toString(36).substring(7)}`
  }

  /**
   * Calculate expiration timestamp (30 days from now)
   */
  private getExpirationDate(): string {
    const expiresAt = new Date()
    expiresAt.setDate(expiresAt.getDate() + this.ttlDays)
    return expiresAt.toISOString()
  }

  /**
   * Save artifact to PostgreSQL
   */
  async save(artifact: Omit<Artifact, 'id' | 'createdAt' | 'expiresAt'>): Promise<string> {
    const artifactId = this.generateId()
    const createdAt = new Date().toISOString()
    const expiresAt = this.getExpirationDate()

    const fullArtifact: Artifact = {
      ...artifact,
      id: artifactId,
      createdAt,
      expiresAt,
    }

    try {
      // Store artifact in PostgreSQL artifacts table
      await Database.query(
        `INSERT INTO artifacts (id, conversation_id, type, title, data, metadata, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          artifactId,
          artifact.conversationId,
          artifact.type,
          artifact.title,
          JSON.stringify(artifact.data),
          JSON.stringify(artifact.metadata),
          createdAt,
          expiresAt,
        ]
      )

      console.log(`[ArtifactStorage] Saved artifact ${artifactId} (expires ${expiresAt})`)
      return artifactId
    } catch (error) {
      console.error('[ArtifactStorage] Save error:', error)
      throw new Error('Failed to save artifact')
    }
  }

  /**
   * Retrieve artifact by ID
   */
  async get(artifactId: string): Promise<Artifact | null> {
    try {
      const result = await Database.query(
        `SELECT * FROM artifacts WHERE id = $1 AND expires_at > NOW()`,
        [artifactId]
      )

      if (result.rowCount === 0) {
        return null
      }

      const row: any = result.rows[0]
      return {
        id: row.id,
        conversationId: row.conversation_id,
        type: row.type,
        title: row.title,
        data: typeof row.data === 'string' ? JSON.parse(row.data) : row.data,
        metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      }
    } catch (error) {
      console.error('[ArtifactStorage] Get error:', error)
      return null
    }
  }

  /**
   * Get all artifacts for a conversation
   */
  async getByConversation(conversationId: string): Promise<Artifact[]> {
    try {
      const result = await Database.query(
        `SELECT * FROM artifacts 
         WHERE conversation_id = $1 AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [conversationId]
      )

      return result.rows.map((row: any) => ({
        id: row.id,
        conversationId: row.conversation_id,
        type: row.type,
        title: row.title,
        data: typeof row.data === 'string' ? JSON.parse(row.data) : row.data,
        metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      }))
    } catch (error) {
      console.error('[ArtifactStorage] GetByConversation error:', error)
      return []
    }
  }

  /**
   * Delete expired artifacts (called by cron job)
   */
  async deleteExpired(): Promise<number> {
    try {
      const result = await Database.query(
        `DELETE FROM artifacts WHERE expires_at < NOW() RETURNING id`
      )

      const deletedCount = result.rowCount || 0
      if (deletedCount > 0) {
        console.log(`[ArtifactStorage] Deleted ${deletedCount} expired artifacts`)
      }

      return deletedCount
    } catch (error) {
      console.error('[ArtifactStorage] DeleteExpired error:', error)
      return 0
    }
  }

  /**
   * Delete artifact by ID
   */
  async delete(artifactId: string): Promise<boolean> {
    try {
      const result = await Database.query(
        `DELETE FROM artifacts WHERE id = $1`,
        [artifactId]
      )

      return (result.rowCount || 0) > 0
    } catch (error) {
      console.error('[ArtifactStorage] Delete error:', error)
      return false
    }
  }
}

// Singleton instance
export const artifactStorage = new ArtifactStorage()
