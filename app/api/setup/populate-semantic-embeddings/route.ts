import { NextRequest, NextResponse } from 'next/server'
import { SemanticEmbeddingPopulator } from '@/lib/services/semantic-embedding-populator'

export const maxDuration = 300 // 5 minutes

export async function POST(request: NextRequest) {
  try {
    console.log('🚀 Starting semantic embedding population...')
    
    const { dryRun = false } = await request.json().catch(() => ({}))
    
    if (dryRun) {
      return NextResponse.json({
        success: true,
        message: 'Dry run mode - no embeddings generated',
        note: 'Set dryRun to false to actually generate embeddings'
      })
    }
    
    const populator = new SemanticEmbeddingPopulator()
    const stats = await populator.populateAllEmbeddings()
    
    return NextResponse.json({
      success: true,
      message: 'Successfully populated all semantic embedding tables',
      statistics: stats,
      summary: {
        totalProcessed: stats.totalProcessed,
        errors: stats.errors,
        successRate: ((stats.totalProcessed - stats.errors) / stats.totalProcessed * 100).toFixed(2) + '%'
      }
    })
    
  } catch (error) {
    console.error('❌ Semantic embedding population failed:', error)
    
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred',
      details: error instanceof Error ? error.stack : undefined
    }, { status: 500 })
  }
}

export async function GET() {
  try {
    // Get statistics about existing embeddings
    const Database = (await import('@/lib/database')).default
    const client = await Database.getClient()
    
    try {
      // Check dimension_embeddings
      const dimStats = await client.query(`
        SELECT 
          dimension_type,
          COUNT(*) as count,
          COUNT(embedding) as embeddings_count
        FROM dimension_embeddings
        GROUP BY dimension_type
        ORDER BY dimension_type
      `)
      
      // Check accounting_terminology_embeddings
      const termStats = await client.query(`
        SELECT 
          category,
          COUNT(*) as count,
          COUNT(embedding) as embeddings_count
        FROM accounting_terminology_embeddings
        GROUP BY category
        ORDER BY category
      `)
      
      // Check fact_table_embeddings
      const factStats = await client.query(`
        SELECT 
          embedding_type,
          COUNT(*) as count,
          COUNT(embedding) as embeddings_count
        FROM fact_table_embeddings
        GROUP BY embedding_type
        ORDER BY embedding_type
      `)
      
      return NextResponse.json({
        success: true,
        statistics: {
          dimension_embeddings: dimStats.rows,
          accounting_terminology: termStats.rows,
          fact_tables: factStats.rows
        }
      })
      
    } finally {
      client.release()
    }
    
  } catch (error) {
    // Tables might not exist yet
    if (error instanceof Error && error.message.includes('does not exist')) {
      return NextResponse.json({
        success: true,
        message: 'Embedding tables not yet created',
        statistics: {
          dimension_embeddings: [],
          accounting_terminology: [],
          fact_tables: []
        }
      })
    }
    
    console.error('Error fetching embedding statistics:', error)
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error occurred'
    }, { status: 500 })
  }
}
