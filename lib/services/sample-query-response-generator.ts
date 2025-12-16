import Database from '../database';
import { SAMPLE_QUERIES, Persona } from '../config/sample-queries';

export class SampleQueryResponseGenerator {
  
  static async generateAllResponses(): Promise<void> {
    console.log('\n🚀 Generating responses for all sample queries...\n');
    
    let count = 0;
    let total = SAMPLE_QUERIES.length * 2;
    
    for (const query of SAMPLE_QUERIES) {
      for (const persona of ['quick', 'pro'] as Persona[]) {
        count++;
        console.log(`\n[${count}/${total}] Generating: "${query.query}" (${persona})`);
        
        try {
          await this.generateAndStoreResponse(query.query, query.category, persona);
        } catch (error) {
          console.error(`❌ Failed to generate response: ${error}`);
        }
      }
    }
    
    console.log(`\n✅ Response generation complete! Generated ${count} responses\n`);
  }
  
  private static async generateAndStoreResponse(
    queryText: string,
    category: string,
    persona: Persona
  ): Promise<void> {
    const client = await Database.getClient();
    
    try {
      // Make internal API call to chat endpoint to generate response
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:5000';
      
      const response = await fetch(`${baseUrl}/api/chat/analyst`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Request': 'true'
        },
        body: JSON.stringify({
          messages: [
            {
              role: 'user',
              content: queryText
            }
          ],
          persona: persona,
          action: 'new'
        })
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`  ❌ API Error (${response.status}):`, errorText);
        throw new Error(`API call failed: ${response.status} - ${errorText}`);
      }
      
      // Parse streaming response
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body');
      }
      
      let responseContent = '';
      const artifacts: any[] = [];
      const followUpQuestions: string[] = [];
      
      const decoder = new TextDecoder();
      let buffer = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        
        // Keep the last incomplete line in the buffer
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const jsonStr = line.slice(6).trim();
              if (!jsonStr) continue;
              
              const data = JSON.parse(jsonStr);
              
              if (data.type === 'text' && data.content) {
                responseContent += data.content;
              } else if (data.type === 'artifact' && data.content) {
                artifacts.push(data.content);
              } else if (data.type === 'suggested_questions' && data.questions) {
                followUpQuestions.push(...data.questions);
              }
            } catch (e) {
              // Skip invalid JSON
              console.error('  ⚠️ Failed to parse SSE line:', line.substring(0, 100));
            }
          }
        }
      }
      
      // Process any remaining buffer
      if (buffer.trim().startsWith('data: ')) {
        try {
          const jsonStr = buffer.slice(6).trim();
          if (jsonStr) {
            const data = JSON.parse(jsonStr);
            if (data.type === 'text' && data.content) {
              responseContent += data.content;
            }
          }
        } catch (e) {
          // Skip
        }
      }
      
      console.log(`  📝 Captured ${responseContent.length} characters, ${artifacts.length} artifacts, ${followUpQuestions.length} follow-ups`);
      
      // Store in response review table
      await client.query(`
        INSERT INTO sample_query_responses 
        (query_text, category, persona, response_content, artifacts, follow_up_questions, approval_status)
        VALUES ($1, $2, $3, $4, $5, $6, 'pending')
        ON CONFLICT (query_text, persona) 
        DO UPDATE SET
          response_content = $4,
          artifacts = $5,
          follow_up_questions = $6,
          generated_at = NOW(),
          approval_status = 'pending'
      `, [
        queryText,
        category,
        persona,
        responseContent.trim(),
        JSON.stringify(artifacts),
        JSON.stringify(followUpQuestions)
      ]);
      
      console.log(`  ✓ Stored response for "${persona}" persona`);
      
    } finally {
      client.release();
    }
  }
  
  static async getPendingResponses() {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id,
          query_text,
          category,
          persona,
          response_content,
          artifacts,
          follow_up_questions,
          generated_at
        FROM sample_query_responses
        WHERE approval_status = 'pending'
        ORDER BY generated_at DESC
      `);
      
      return result.rows;
    } finally {
      client.release();
    }
  }
  
  static async approveResponse(responseId: number, userId: string) {
    const client = await Database.getClient();
    
    try {
      await client.query(`
        UPDATE sample_query_responses
        SET approval_status = 'approved',
            approved_by = $1,
            approved_at = NOW(),
            cached_at = NOW()
        WHERE id = $2
      `, [userId, responseId]);
      
      console.log(`✅ Response ${responseId} approved and cached`);
    } finally {
      client.release();
    }
  }
  
  static async rejectResponse(responseId: number, reason: string) {
    const client = await Database.getClient();
    
    try {
      await client.query(`
        UPDATE sample_query_responses
        SET approval_status = 'rejected',
            rejection_reason = $1
        WHERE id = $2
      `, [reason, responseId]);
      
      console.log(`✅ Response ${responseId} rejected`);
    } finally {
      client.release();
    }
  }
  
  static async moveApprovedToCache() {
    const client = await Database.getClient();
    
    try {
      // Get all approved responses
      const result = await client.query(`
        SELECT query_text, persona, response_content, artifacts, follow_up_questions
        FROM sample_query_responses
        WHERE approval_status = 'approved' AND cached_at IS NOT NULL
      `);
      
      console.log(`\n📦 Moving ${result.rows.length} approved responses to cache...\n`);
      
      // This would integrate with the SampleQueryCache service
      // For now, just log the count
      
      return result.rows.length;
    } finally {
      client.release();
    }
  }
}
