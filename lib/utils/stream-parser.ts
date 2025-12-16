import {
  StreamChunk,
  ThinkingEvent,
  TextEvent,
  ToolCallEvent,
  ArtifactEvent,
  CitationEvent,
  FinalEvent,
  DataEvent,
  FollowUpQuestionsEvent,
  ArtifactMetadataEvent,
} from '@/lib/types/streaming-events'

export interface ParsedStreamChunk {
  success: boolean
  event?: StreamChunk
  error?: string
}

export function parseStreamChunk(line: string): ParsedStreamChunk {
  try {
    if (!line || line.trim() === '') {
      return { success: false }
    }

    if (line.startsWith('data: ')) {
      const jsonData = line.slice(6).trim()
      
      if (jsonData === '[DONE]') {
        return { success: false }
      }

      const parsed = JSON.parse(jsonData)
      
      if (!parsed.type) {
        return {
          success: false,
          error: 'Missing event type in stream chunk',
        }
      }

      if (isValidStreamChunk(parsed)) {
        return {
          success: true,
          event: parsed,
        }
      }

      return {
        success: false,
        error: `Invalid event structure for type: ${parsed.type}`,
      }
    }

    return { success: false }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown parsing error',
    }
  }
}

function isValidStreamChunk(data: any): data is StreamChunk {
  switch (data.type) {
    case 'thinking':
      return isThinkingEvent(data)
    case 'text':
      return isTextEvent(data)
    case 'tool_call':
      return isToolCallEvent(data)
    case 'artifact':
      return isArtifactEvent(data)
    case 'citation':
      return isCitationEvent(data)
    case 'final':
      return isFinalEvent(data)
    case 'data':
      return isDataEvent(data)
    case 'followup_questions':
      return isFollowUpQuestionsEvent(data)
    case 'artifact_metadata':
      return isArtifactMetadataEvent(data)
    case 'keepalive':
      // Keepalive messages are valid but ignored (just to keep connection alive)
      return false
    default:
      return false
  }
}

function isThinkingEvent(data: any): data is ThinkingEvent {
  return (
    data.type === 'thinking' &&
    typeof data.step === 'string' &&
    typeof data.content === 'string' &&
    ['ANALYSIS', 'RETRIEVAL', 'VERIFICATION', 'GENERATION'].includes(data.phase)
  )
}

function isTextEvent(data: any): data is TextEvent {
  return (
    data.type === 'text' &&
    typeof data.content === 'string'
  )
}

function isToolCallEvent(data: any): data is ToolCallEvent {
  return (
    data.type === 'tool_call' &&
    typeof data.toolName === 'string' &&
    ['started', 'completed', 'failed'].includes(data.status) &&
    data.input !== undefined
  )
}

function isArtifactEvent(data: any): data is ArtifactEvent {
  return (
    data.type === 'artifact' &&
    ['sql', 'chart', 'table', 'summary', 'report', 'evidence', 'sql_evidence'].includes(data.artifactType) &&
    data.content !== undefined
  )
}

function isCitationEvent(data: any): data is CitationEvent {
  return (
    data.type === 'citation' &&
    typeof data.source === 'string' &&
    typeof data.recordId === 'number' &&
    typeof data.field === 'string' &&
    typeof data.relevanceScore === 'number'
  )
}

function isFinalEvent(data: any): data is FinalEvent {
  return (
    data.type === 'final' &&
    typeof data.answer === 'string' &&
    typeof data.confidence === 'number' &&
    typeof data.executionTime === 'number'
  )
}

function isDataEvent(data: any): data is DataEvent {
  return (
    data.type === 'data' &&
    typeof data.recordCount === 'number' &&
    typeof data.dataSource === 'string'
  )
}

function isFollowUpQuestionsEvent(data: any): data is FollowUpQuestionsEvent {
  return (
    data.type === 'followup_questions' &&
    Array.isArray(data.questions) &&
    typeof data.category === 'string'
  )
}

function isArtifactMetadataEvent(data: any): data is ArtifactMetadataEvent {
  return (
    data.type === 'artifact_metadata' &&
    typeof data.artifactId === 'string' &&
    typeof data.conversationId === 'string'
  )
}

export class StreamParser {
  private buffer: string = ''

  parse(chunk: string): ParsedStreamChunk[] {
    this.buffer += chunk
    const lines = this.buffer.split('\n')
    
    this.buffer = lines.pop() || ''
    
    const results: ParsedStreamChunk[] = []
    
    for (const line of lines) {
      const result = parseStreamChunk(line)
      if (result.success || result.error) {
        results.push(result)
      }
    }
    
    return results
  }

  reset() {
    this.buffer = ''
  }
}
