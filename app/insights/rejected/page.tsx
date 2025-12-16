import { requireUser } from '@/lib/auth'
import { Database } from '@/lib/database'
import { RejectedInsightsClient } from './RejectedInsightsClient'

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Rejected Insights | FinSight',
  description: 'View rejected procurement insights'
}

async function getRejectedInsights() {
  await requireUser()
  
  try {
    const result = await Database.query(
      "SELECT * FROM ai_insights WHERE review_status = 'Rejected' ORDER BY id DESC"
    )
    return result.rows
  } catch (error) {
    console.error('Error fetching rejected insights:', error)
    return []
  }
}

export default async function RejectedInsightsPage() {
  const insights = await getRejectedInsights()
  return <RejectedInsightsClient initialInsights={insights} />
}
