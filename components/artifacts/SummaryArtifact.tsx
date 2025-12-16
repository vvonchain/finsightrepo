'use client'

import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

interface SummaryArtifactProps {
  artifact: {
    content: string
    persona: 'analyst' | 'executive'
  }
  metadata?: {
    generated_at: string
    persona?: string
  }
}

export function SummaryArtifact({ artifact, metadata }: SummaryArtifactProps) {
  const isExecutive = artifact.persona === 'executive'
  
  return (
    <div className={cn(
      "prose prose-sm max-w-none",
      isExecutive && "prose-headings:font-semibold prose-headings:tracking-tight"
    )}>
      <ReactMarkdown 
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold mt-6 mb-3 text-gray-900 border-b pb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-medium mt-4 mb-2 text-gray-800">
              {children}
            </h3>
          ),
          ul: ({ children }) => (
            <ul className="space-y-2 my-3">{children}</ul>
          ),
          li: ({ children }) => (
            <li className="text-gray-700 leading-relaxed">{children}</li>
          ),
          p: ({ children }) => (
            <p className="text-gray-700 leading-relaxed my-2">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-gray-900">{children}</strong>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto my-4">
              <table className="min-w-full divide-y divide-gray-200 border">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-gray-50">{children}</thead>
          ),
          tbody: ({ children }) => (
            <tbody className="bg-white divide-y divide-gray-200">{children}</tbody>
          ),
          th: ({ children }) => (
            <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2 text-sm text-gray-700">{children}</td>
          ),
          hr: () => (
            <hr className="my-6 border-gray-200" />
          ),
        }}
      >
        {artifact.content}
      </ReactMarkdown>
      
      {metadata?.generated_at && (
        <div className="mt-6 pt-4 border-t text-xs text-gray-500">
          Generated: {new Date(metadata.generated_at).toLocaleString()}
        </div>
      )}
    </div>
  )
}
