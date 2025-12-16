import { requireUser } from '@/lib/auth'
import SettingsClient from './settings-client'

export const dynamic = 'force-dynamic';

async function getSettings() {
  await requireUser()
  
  return {
    chatPreferences: {
      analysisDepth: "Detailed",
      responseFormat: "Conversational",
      followUpSuggestions: true,
    },
    dataAnalytics: {
      showConfidenceScores: true,
    },
    userPersonalization: {
      compactMode: false,
      enableInsightAlerts: true,
    }
  }
}

export default async function SettingsPage() {
  const settings = await getSettings()
  return <SettingsClient initialSettings={settings} />
}
