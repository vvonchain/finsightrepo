import Database from '@/lib/database'

export interface ClarificationState {
  originalQuery: string
  detectedParams: Record<string, string>
  missingParams: string[]
  awaitingClarification: boolean
  questions: string[]
  createdAt: Date
}

export class ClarificationStateService {
  private static instance: ClarificationStateService

  private constructor() {}

  static getInstance(): ClarificationStateService {
    if (!ClarificationStateService.instance) {
      ClarificationStateService.instance = new ClarificationStateService()
    }
    return ClarificationStateService.instance
  }

  /**
   * Store clarification state for a conversation thread
   */
  async storeClarificationState(
    threadId: string,
    state: ClarificationState
  ): Promise<void> {
    if (!threadId) return

    const client = await Database.getClient()
    try {
      await client.query(
        `INSERT INTO conversation_context 
         (thread_id, session_id, entity_type, entity_value, mentioned_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (thread_id, entity_type) 
         DO UPDATE SET entity_value = $4, mentioned_at = NOW()`,
        [
          threadId,
          threadId,
          'clarification_state',
          JSON.stringify(state)
        ]
      )
      console.log(`[ClarificationState] Stored clarification state for thread ${threadId}`)
    } catch (error) {
      console.error('[ClarificationState] Failed to store state:', error)
    } finally {
      client.release()
    }
  }

  /**
   * Retrieve clarification state for a conversation thread
   */
  async getClarificationState(threadId: string): Promise<ClarificationState | null> {
    if (!threadId) return null

    const client = await Database.getClient()
    try {
      const result = await client.query(
        `SELECT entity_value 
         FROM conversation_context 
         WHERE thread_id = $1 AND entity_type = $2
         ORDER BY mentioned_at DESC 
         LIMIT 1`,
        [threadId, 'clarification_state']
      )

      if (result.rows.length === 0) {
        return null
      }

      const state = JSON.parse(result.rows[0].entity_value)
      console.log(`[ClarificationState] Retrieved state for thread ${threadId}`)
      return state
    } catch (error) {
      console.error('[ClarificationState] Failed to retrieve state:', error)
      return null
    } finally {
      client.release()
    }
  }

  /**
   * Clear clarification state for a conversation thread
   */
  async clearClarificationState(threadId: string): Promise<void> {
    if (!threadId) return

    const client = await Database.getClient()
    try {
      await client.query(
        `DELETE FROM conversation_context 
         WHERE thread_id = $1 AND entity_type = $2`,
        [threadId, 'clarification_state']
      )
      console.log(`[ClarificationState] Cleared state for thread ${threadId}`)
    } catch (error) {
      console.error('[ClarificationState] Failed to clear state:', error)
    } finally {
      client.release()
    }
  }

  /**
   * Merge parameters from user response into existing clarification state
   * Returns updated state with merged parameters
   */
  mergeClarificationResponse(
    existingState: ClarificationState,
    userResponse: string,
    newDetectedParams: Record<string, string>
  ): ClarificationState {
    const mergedParams = {
      ...existingState.detectedParams,
      ...newDetectedParams
    }

    // Filter out missing params that have been provided
    const stillMissing = existingState.missingParams.filter(
      param => !newDetectedParams[param]
    )

    return {
      originalQuery: existingState.originalQuery,
      detectedParams: mergedParams,
      missingParams: stillMissing,
      awaitingClarification: stillMissing.length > 0,
      questions: existingState.questions,
      createdAt: existingState.createdAt
    }
  }
}

export const clarificationStateService = ClarificationStateService.getInstance()
