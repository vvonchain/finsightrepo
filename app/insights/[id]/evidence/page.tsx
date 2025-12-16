import { requireUser } from '@/lib/auth'
import { Database } from '@/lib/database'
import EvidenceClient from './evidence-client'
import { Sidebar } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import Link from 'next/link'

// Transform database row to match frontend Insight type
function transformInsight(row: any) {
  return {
    ...row,
    confidence: row.confidence || 'medium',
    priority: row.priority || 'medium',
    hfm_entity: row.hfm_entity || 'Not Specified',
    assigned_to: row.assigned_to || null,
    governance_status: row.governance_status || 'draft',
    source_data: typeof row.source_data === 'string' ? JSON.parse(row.source_data) : row.source_data,
    evidence_data_json: typeof row.evidence_data_json === 'string' ? JSON.parse(row.evidence_data_json) : row.evidence_data_json
  }
}

async function getInsight(id: string) {
  await requireUser()
  
  try {
    const result = await Database.query(
      'SELECT * FROM ai_insights WHERE id = $1',
      [parseInt(id)]
    )
    
    if (result.rows.length === 0) {
      return null
    }
    
    return transformInsight(result.rows[0])
  } catch (error) {
    console.error('Error fetching insight:', error)
    throw new Error('Failed to load insight data')
  }
}

async function getRawData(id: string, limit = 100, offset = 0) {
  await requireUser()
  
  const insight = await getInsight(id)
  if (!insight || !insight.evidence_sql) {
    return { data: [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } }
  }
  
  try {
    // Execute the evidence SQL with LIMIT and OFFSET
    const sql = insight.evidence_sql
    const countResult = await Database.query(`SELECT COUNT(*) FROM (${sql}) as subquery`)
    const totalRecords = parseInt(countResult.rows[0].count)
    
    const dataResult = await Database.query(`${sql} LIMIT $1 OFFSET $2`, [limit, offset])
    
    return {
      data: dataResult.rows,
      pagination: {
        currentPage: Math.floor(offset / limit) + 1,
        totalPages: Math.ceil(totalRecords / limit),
        totalRecords
      }
    }
  } catch (error) {
    console.error('Error fetching raw data:', error)
    // Return empty data instead of throwing to allow page to render
    return { data: [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } }
  }
}

export default async function EvidencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  
  let insight = null
  let initialData = { data: [], pagination: { currentPage: 1, totalPages: 1, totalRecords: 0 } }
  let error = null
  
  try {
    insight = await getInsight(id)
    if (insight) {
      initialData = await getRawData(id, 100, 0)
    }
  } catch (err: any) {
    error = err.message || 'Failed to load evidence data'
  }
  
  if (error || !insight) {
    return (
      <Sidebar>
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center max-w-md">
            <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold mb-2">
              {!insight ? 'Insight Not Found' : 'Error Loading Evidence'}
            </h1>
            <p className="text-slate-600 mb-4">
              {error || "The insight you're looking for doesn't exist."}
            </p>
            <Link href="/insights">
              <Button>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Insights
              </Button>
            </Link>
          </div>
        </div>
      </Sidebar>
    )
  }
  
  return (
    <EvidenceClient 
      insight={insight} 
      initialData={initialData.data} 
      initialPagination={initialData.pagination}
    />
  )
}
