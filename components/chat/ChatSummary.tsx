'use client'

import React, { useState } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { 
  ChevronDown, 
  ChevronUp, 
  TrendingUp, 
  DollarSign, 
  AlertTriangle,
  CheckCircle2,
  FileText
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: any[]
  followUpQuestions?: any
}

interface ChatSummaryProps {
  messages: Message[]
  className?: string
}

export function ChatSummary({ messages, className }: ChatSummaryProps) {
  const [isExpanded, setIsExpanded] = useState(true)

  // Extract key metrics and findings from messages
  const extractMetrics = () => {
    const metrics: string[] = []
    const findings: string[] = []
    const recommendations: string[] = []
    
    messages.forEach(msg => {
      if (msg.role === 'assistant') {
        // Extract dollar amounts
        const dollarMatches = msg.content.match(/\$[\d,]+(?:\.\d{2})?/g)
        if (dollarMatches) {
          dollarMatches.slice(0, 3).forEach(match => {
            if (!metrics.includes(match)) metrics.push(match)
          })
        }
        
        // Extract percentages
        const percentMatches = msg.content.match(/\d+\.?\d*%/g)
        if (percentMatches) {
          percentMatches.slice(0, 2).forEach(match => {
            if (!metrics.includes(match)) metrics.push(match)
          })
        }
        
        // Extract sentences with "finding", "shows", "indicates"
        const sentences = msg.content.split(/[.!?]+/)
        sentences.forEach(sentence => {
          if (sentence.match(/\b(finding|shows|indicates|reveals)\b/i) && findings.length < 3) {
            findings.push(sentence.trim())
          }
          if (sentence.match(/\b(recommend|should|suggest)\b/i) && recommendations.length < 2) {
            recommendations.push(sentence.trim())
          }
        })
      }
    })
    
    return { metrics: metrics.slice(0, 5), findings: findings.slice(0, 3), recommendations: recommendations.slice(0, 3) }
  }

  const { metrics, findings, recommendations } = extractMetrics()
  
  // Don't show summary if there's no content
  if (messages.length === 0 || (metrics.length === 0 && findings.length === 0 && recommendations.length === 0)) {
    return null
  }

  return (
    <Card className={cn("border-l-4 border-l-blue-600 mb-4", className)}>
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-gray-900">Conversation Summary</h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="h-6 w-6 p-0"
          >
            {isExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </Button>
        </div>

        {isExpanded && (
          <div className="space-y-3">
            {/* Key Metrics */}
            {metrics.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                  <h4 className="text-xs font-medium text-gray-700">Key Metrics</h4>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {metrics.map((metric, idx) => (
                    <Badge key={idx} variant="secondary" className="text-xs font-mono">
                      {metric}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Key Findings */}
            {findings.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <TrendingUp className="h-3.5 w-3.5 text-blue-600" />
                  <h4 className="text-xs font-medium text-gray-700">Key Findings</h4>
                </div>
                <ul className="space-y-1">
                  {findings.map((finding, idx) => (
                    <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
                      <CheckCircle2 className="h-3 w-3 text-blue-500 mt-0.5 flex-shrink-0" />
                      <span>{finding}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Recommendations */}
            {recommendations.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <h4 className="text-xs font-medium text-gray-700">Recommendations</h4>
                </div>
                <ul className="space-y-1">
                  {recommendations.map((rec, idx) => (
                    <li key={idx} className="text-xs text-gray-600 flex items-start gap-1.5">
                      <span className="text-amber-600 mt-0.5">•</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}
