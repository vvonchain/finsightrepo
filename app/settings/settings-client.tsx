'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Sidebar } from '@/components/ui/sidebar'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { authClient } from '@/lib/better-auth-client'
import { 
  Settings,
  LogOut,
  MessageSquare,
  Monitor,
  Save,
  Check
} from 'lucide-react'

interface SettingsClientProps {
  initialSettings: any
}

export default function SettingsClient({ initialSettings }: SettingsClientProps) {
  const router = useRouter()
  const [formData, setFormData] = useState({
    analysisDepth: initialSettings.chatPreferences?.analysisDepth || "Detailed",
    responseFormat: initialSettings.chatPreferences?.responseFormat || "Conversational",
    followUpSuggestions: initialSettings.chatPreferences?.followUpSuggestions ?? true,
    showConfidenceScores: initialSettings.dataAnalytics?.showConfidenceScores ?? true,
    compactMode: initialSettings.userPersonalization?.compactMode ?? false,
    enableInsightAlerts: initialSettings.userPersonalization?.enableInsightAlerts ?? true,
  })

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const [loading, setLoading] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')

  const handleSave = async () => {
    setLoading(true)
    setSaveMessage('')
    
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: 'preferences',
          data: formData
        })
      })
      
      if (!response.ok) {
        throw new Error('Failed to save settings')
      }
      
      setSaveMessage('Settings saved successfully!')
      setTimeout(() => setSaveMessage(''), 3000)
    } catch (error) {
      console.error('Failed to save settings:', error)
      setSaveMessage('Failed to save settings. Please try again.')
      setTimeout(() => setSaveMessage(''), 5000)
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await authClient.signOut({
        fetchOptions: {
          onSuccess: () => {
            router.push('/auth')
          },
          onError: (error) => {
            console.error('[Settings] Sign out error:', error)
            router.push('/auth')
          }
        },
      })
    } catch (error) {
      console.error('[Settings] Sign out exception:', error)
      router.push('/auth')
    }
  }

  return (
    <Sidebar>
      <div className="p-6 max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Settings className="h-6 w-6 text-blue-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
              <p className="text-gray-600 text-sm">Customize your experience</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {saveMessage && (
              <span className={`text-sm ${saveMessage.includes('success') ? 'text-green-600' : 'text-red-600'}`}>
                {saveMessage}
              </span>
            )}
            <Button 
              onClick={handleSave} 
              disabled={loading}
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {loading ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <MessageSquare className="h-5 w-5 text-blue-600" />
              Chat Preferences
            </CardTitle>
            <CardDescription>Configure how the AI assistant responds to your queries</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label>Analysis Depth</Label>
                <Select 
                  value={formData.analysisDepth} 
                  onValueChange={(value) => handleInputChange("analysisDepth", value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Quick">Quick - Fast, concise answers</SelectItem>
                    <SelectItem value="Detailed">Detailed - Thorough analysis</SelectItem>
                    <SelectItem value="Comprehensive">Comprehensive - Full deep-dive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Response Format</Label>
                <Select 
                  value={formData.responseFormat} 
                  onValueChange={(value) => handleInputChange("responseFormat", value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Conversational">Conversational - Natural language</SelectItem>
                    <SelectItem value="Structured">Structured - Bullet points and sections</SelectItem>
                    <SelectItem value="Mixed">Mixed - Combination of both</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <Label>Follow-up Suggestions</Label>
                  <p className="text-xs text-gray-500">Show suggested follow-up questions</p>
                </div>
                <Switch
                  checked={formData.followUpSuggestions}
                  onCheckedChange={(checked) => handleInputChange("followUpSuggestions", checked)}
                />
              </div>

              <div className="flex items-center justify-between py-2">
                <div>
                  <Label>Confidence Scores</Label>
                  <p className="text-xs text-gray-500">Display confidence indicators</p>
                </div>
                <Switch
                  checked={formData.showConfidenceScores}
                  onCheckedChange={(checked) => handleInputChange("showConfidenceScores", checked)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Monitor className="h-5 w-5 text-blue-600" />
              Display
            </CardTitle>
            <CardDescription>Interface and notification preferences</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between py-2">
              <div>
                <Label>Compact Mode</Label>
                <p className="text-xs text-gray-500">Reduce spacing for more content</p>
              </div>
              <Switch
                checked={formData.compactMode}
                onCheckedChange={(checked) => handleInputChange("compactMode", checked)}
              />
            </div>

            <div className="flex items-center justify-between py-2">
              <div>
                <Label>Insight Alerts</Label>
                <p className="text-xs text-gray-500">Notifications for new insights</p>
              </div>
              <Switch
                checked={formData.enableInsightAlerts}
                onCheckedChange={(checked) => handleInputChange("enableInsightAlerts", checked)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Account</CardTitle>
          </CardHeader>
          <CardContent>
            <Button 
              variant="outline" 
              onClick={handleLogout}
              className="w-full gap-2 text-red-600 border-red-200 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </Button>
          </CardContent>
        </Card>
      </div>
    </Sidebar>
  )
}
