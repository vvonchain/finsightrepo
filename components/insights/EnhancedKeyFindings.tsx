'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Search } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface EnhancedKeyFindingsProps {
  findings: string[]
  maxItems?: number
}

export function EnhancedKeyFindings({ findings, maxItems = 5 }: EnhancedKeyFindingsProps) {
  const displayFindings = findings.slice(0, maxItems)
  
  if (!displayFindings || displayFindings.length === 0) {
    return null
  }
  
  return (
    <Card className="border-purple-200 bg-purple-50/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Search className="h-5 w-5 text-purple-600" />
          Key Findings
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-4 list-none">
          {displayFindings.map((finding, index) => (
            <li key={index} className="flex gap-3 text-base">
              <span className="text-purple-600 font-bold mt-0.5 flex-shrink-0 min-w-[24px]">{index + 1}.</span>
              <div className="flex-1 text-gray-700 leading-relaxed prose prose-base max-w-none prose-strong:text-purple-700 prose-strong:font-semibold">
                <ReactMarkdown 
                  remarkPlugins={[remarkGfm]}
                  components={{
                    strong: ({ children }) => (
                      <strong className="text-purple-700 font-semibold">{children}</strong>
                    ),
                    p: ({ children }) => <span>{children}</span>
                  }}
                >
                  {finding}
                </ReactMarkdown>
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
