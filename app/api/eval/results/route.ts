import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams
    const batchId = searchParams.get('batchId')
    const category = searchParams.get('category')
    const verdict = searchParams.get('verdict')
    const limit = parseInt(searchParams.get('limit') || '100')
    const offset = parseInt(searchParams.get('offset') || '0')

    let sql = `
      SELECT *
      FROM eval_results
      WHERE 1=1
    `
    const params: (string | number)[] = []
    let paramIndex = 1

    if (batchId) {
      sql += ` AND batch_id = $${paramIndex++}`
      params.push(batchId)
    }

    if (category) {
      sql += ` AND category = $${paramIndex++}`
      params.push(category)
    }

    if (verdict) {
      sql += ` AND gemini_analysis->>'overallVerdict' = $${paramIndex++}`
      params.push(verdict)
    }

    sql += ` ORDER BY executed_at DESC, query_id ASC`
    sql += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`
    params.push(limit, offset)

    const results = await Database.query(sql, params)

    const countResult = await Database.query(`
      SELECT COUNT(*) as total FROM eval_results
    `)

    const latestBatchResult = await Database.query(`
      SELECT batch_id, COUNT(*) as count, MIN(executed_at) as started, MAX(executed_at) as completed
      FROM eval_results
      GROUP BY batch_id
      ORDER BY MAX(executed_at) DESC
      LIMIT 1
    `)

    return NextResponse.json({
      results: results.rows,
      total: parseInt(countResult.rows[0]?.total || '0'),
      latestBatch: latestBatchResult.rows[0] || null
    })
  } catch (error) {
    console.error('Failed to fetch eval results:', error)
    return NextResponse.json({
      error: 'Failed to fetch results',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams
    const batchId = searchParams.get('batchId')

    if (batchId) {
      await Database.query('DELETE FROM eval_results WHERE batch_id = $1', [batchId])
    } else {
      await Database.query('DELETE FROM eval_results')
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Failed to delete eval results:', error)
    return NextResponse.json({
      error: 'Failed to delete results',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}
