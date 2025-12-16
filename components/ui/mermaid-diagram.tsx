'use client'

import React, { useEffect, useRef, useState } from 'react'
import mermaid from 'mermaid'
import { Card } from '@/components/ui/card'
import { Loader2 } from 'lucide-react'

interface MermaidDiagramProps {
  chart: string
  className?: string
}

// Initialize mermaid once
if (typeof window !== 'undefined') {
  mermaid.initialize({
    startOnLoad: false,
    theme: 'default',
    securityLevel: 'loose',
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
  })
}

export function MermaidDiagram({ chart, className }: MermaidDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const renderDiagram = async () => {
      if (!containerRef.current) return

      try {
        setLoading(true)
        setError(null)

        // Generate unique ID for this diagram
        const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`

        // Render the diagram
        const { svg } = await mermaid.render(id, chart)

        // Insert the SVG into the container
        if (containerRef.current) {
          containerRef.current.innerHTML = svg
        }
      } catch (err: any) {
        console.error('[Mermaid] Rendering error:', err)
        setError(err.message || 'Failed to render diagram')
      } finally {
        setLoading(false)
      }
    }

    renderDiagram()
  }, [chart])

  if (error) {
    return (
      <Card className="p-4 border-red-200 bg-red-50">
        <div className="text-sm text-red-700">
          <strong>Diagram Error:</strong> {error}
        </div>
        <details className="mt-2">
          <summary className="text-xs cursor-pointer text-red-600 hover:text-red-800">
            View source
          </summary>
          <pre className="mt-2 text-xs bg-red-100 p-2 rounded overflow-x-auto">
            {chart}
          </pre>
        </details>
      </Card>
    )
  }

  return (
    <Card className={`p-4 bg-white ${className}`}>
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      )}
      <div 
        ref={containerRef} 
        className="mermaid-container flex items-center justify-center"
        style={{ minHeight: loading ? '100px' : 'auto' }}
      />
    </Card>
  )
}
