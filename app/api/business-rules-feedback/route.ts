import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { name, email, topic, message } = body
    
    if (!name || !email || !topic || !message) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }
    
    // Create feedback table if it doesn't exist
    await Database.query(`
      CREATE TABLE IF NOT EXISTS business_rules_feedback (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        topic VARCHAR(100) NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW(),
        status VARCHAR(50) DEFAULT 'pending'
      )
    `)
    
    // Insert feedback
    const result = await Database.query(
      `INSERT INTO business_rules_feedback (name, email, topic, message)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [name, email, topic, message]
    )
    
    return NextResponse.json({ 
      success: true, 
      id: result.rows[0].id 
    })
  } catch (error) {
    console.error('Error submitting feedback:', error)
    return NextResponse.json(
      { error: 'Failed to submit feedback', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const result = await Database.query(
      `SELECT id, name, email, topic, message, created_at, status
       FROM business_rules_feedback
       ORDER BY created_at DESC`
    )
    
    return NextResponse.json(result.rows)
  } catch (error) {
    console.error('Error fetching feedback:', error)
    return NextResponse.json(
      { error: 'Failed to fetch feedback' },
      { status: 500 }
    )
  }
}
