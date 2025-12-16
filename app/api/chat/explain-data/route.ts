import { NextRequest, NextResponse } from 'next/server'
import { OpenAI } from 'openai'
import { requireAuth } from '@/lib/dal'
import Database from '@/lib/database'

const openai = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: process.env.OPENROUTER_API_KEY,
})

export async function POST(req: NextRequest) {
  try {
    // Authentication check
    let session
    try {
      session = await requireAuth()
    } catch (authError) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const userId = session.user.id
    
    const { messageId } = await req.json()

    if (!messageId) {
      return NextResponse.json(
        { error: 'Message ID is required' },
        { status: 400 }
      )
    }

    // SECURITY FIX: Fetch message from database with user ownership validation
    const result = await Database.query(
      'SELECT content FROM chat_messages WHERE message_id = $1 AND user_id = $2',
      [messageId, userId]
    )

    if (!result.rows || result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Message not found or unauthorized' },
        { status: 404 }
      )
    }

    const messageContent = result.rows[0].content

    const systemPrompt = `You are a senior data analyst explaining the data foundation behind financial analyses. Your role is to provide clear, CFO-grade explanations of:

1. **Data Sources**: Which tables and systems were used (e.g., baanspending, procurement_to_pay, coupaspending, fact tables)
2. **Schema Information**: Key columns, data types, and their business meaning
3. **Data Quality**: Any filters, conditions, or data cleaning applied
4. **Time Periods**: Date ranges and fiscal periods covered
5. **Assumptions**: Any assumptions made in data selection or aggregation
6. **Methodology**: How the data was joined, aggregated, or transformed

Keep explanations:
- **Concise but comprehensive** (CFO-grade detail)
- **Structured** with clear sections
- **Technical but accessible** (explain technical terms)
- **Focused on traceability** (executives need to trust the data)

Format your response in clean markdown with headings, bullet points, and tables where appropriate.`

    const userPrompt = `Explain the data sources, schema, and methodology behind this analysis:

${messageContent}

Provide a clear explanation of:
- Which tables were queried
- What columns and fields were used
- Time periods and filters applied
- Any assumptions or data quality considerations
- How the data supports the conclusions drawn`

    const response = await openai.chat.completions.create({
      model: 'google/gemini-flash-1.5',
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: userPrompt
        }
      ],
      temperature: 0.3,
      max_tokens: 2000,
    })

    const explanation = response.choices[0]?.message?.content || 'Unable to generate explanation.'

    return NextResponse.json({ explanation })
  } catch (error) {
    console.error('[ExplainData] Error:', error)
    return NextResponse.json(
      { error: 'Failed to generate explanation' },
      { status: 500 }
    )
  }
}
