import { Insight } from '@/lib/types/insights'
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime'

export function handleDeepDive(insight: Insight, router: AppRouterInstance): void {
  const keyFindingsBullets = insight.keyFindings
    .map(finding => `• ${finding}`)
    .join('\n')

  const message = `Analyze ${insight.title} in detail.

Context: ${insight.summary}

Key findings I've observed:
${keyFindingsBullets}

Please provide a comprehensive executive analysis including:
- Root cause analysis of these patterns
- Financial impact assessment
- Risk factors and mitigation strategies
- Strategic recommendations for leadership
- Implementation roadmap

Focus on actionable insights for manufacturing overhead optimization at our Asheville NC facility.`

  const encodedMessage = encodeURIComponent(message)
  
  router.push(`/chat?persona=executive&message=${encodedMessage}&auto_submit=true`)
}
