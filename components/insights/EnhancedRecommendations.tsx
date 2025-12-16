'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Lightbulb, AlertTriangle, TrendingUp, Clock } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface Recommendation {
  text: string
  priority?: 'high' | 'medium' | 'low'
  category?: string
}

interface EnhancedRecommendationsProps {
  recommendations: (string | Recommendation)[]
  maxItems?: number
}

const priorityConfig = {
  high: { 
    color: 'bg-red-100 text-red-800 border-red-200', 
    icon: AlertTriangle, 
    label: 'High Priority',
    border: 'border-l-red-500'
  },
  medium: { 
    color: 'bg-amber-100 text-amber-800 border-amber-200', 
    icon: TrendingUp, 
    label: 'Medium Priority',
    border: 'border-l-amber-500'
  },
  low: { 
    color: 'bg-blue-100 text-blue-800 border-blue-200', 
    icon: Clock, 
    label: 'Low Priority',
    border: 'border-l-blue-500'
  }
}

function inferPriority(text: string): 'high' | 'medium' | 'low' {
  const lowerText = text.toLowerCase()
  if (lowerText.includes('immediate') || lowerText.includes('urgent') || lowerText.includes('critical') || lowerText.includes('significant savings')) {
    return 'high'
  }
  if (lowerText.includes('consider') || lowerText.includes('evaluate') || lowerText.includes('review')) {
    return 'medium'
  }
  return 'low'
}

export function EnhancedRecommendations({ recommendations, maxItems = 5 }: EnhancedRecommendationsProps) {
  const normalizedRecs: Recommendation[] = recommendations.slice(0, maxItems).map(rec => {
    if (typeof rec === 'string') {
      return { text: rec, priority: inferPriority(rec) }
    }
    return { ...rec, priority: rec.priority || inferPriority(rec.text) }
  })
  
  const sortedRecs = [...normalizedRecs].sort((a, b) => {
    const priorityOrder = { high: 0, medium: 1, low: 2 }
    return (priorityOrder[a.priority || 'low']) - (priorityOrder[b.priority || 'low'])
  })
  
  if (!sortedRecs || sortedRecs.length === 0) {
    return null
  }
  
  return (
    <Card className="border-green-200 bg-green-50/30">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-xl">
          <Lightbulb className="h-5 w-5 text-green-600" />
          Strategic Recommendations
        </CardTitle>
        <p className="text-sm text-gray-500 mt-1">Prioritized by potential impact and urgency</p>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {sortedRecs.map((rec, index) => {
            const config = priorityConfig[rec.priority || 'low']
            const IconComponent = config.icon
            
            return (
              <div 
                key={index} 
                className={`flex gap-3 p-3 rounded-lg bg-white border border-l-4 ${config.border} shadow-sm`}
              >
                <div className="flex-shrink-0 mt-0.5">
                  <Badge variant="outline" className={`${config.color} text-xs px-2 py-0.5 flex items-center gap-1`}>
                    <IconComponent className="h-3 w-3" />
                    {config.label}
                  </Badge>
                </div>
                <div className="flex-1 text-gray-700 leading-relaxed prose prose-sm max-w-none prose-strong:text-green-700 prose-strong:font-semibold">
                  <ReactMarkdown 
                    remarkPlugins={[remarkGfm]}
                    components={{
                      strong: ({ children }) => (
                        <strong className="text-green-700 font-semibold">{children}</strong>
                      ),
                      p: ({ children }) => <span>{children}</span>
                    }}
                  >
                    {rec.text}
                  </ReactMarkdown>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
