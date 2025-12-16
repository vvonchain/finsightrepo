'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { BarChart3, Table2, FileText, Database, ChevronRight, Layers } from 'lucide-react'
import type { ArtifactEvent } from '@/lib/types/streaming-events'

interface ArtifactNavigationProps {
  artifacts: ArtifactEvent[]
  onArtifactClick?: (artifactIndex: number) => void
  collapsed: boolean
  onToggleCollapse: () => void
}

export function ArtifactNavigation({ artifacts, onArtifactClick, collapsed, onToggleCollapse }: ArtifactNavigationProps) {
  // Group artifacts by type
  const artifactsByType = artifacts.reduce((acc, artifact, index) => {
    const type = artifact.artifactType
    if (!acc[type]) {
      acc[type] = []
    }
    acc[type].push({ artifact, index })
    return acc
  }, {} as Record<string, Array<{ artifact: ArtifactEvent; index: number }>>)

  const getIcon = (type: string) => {
    switch (type) {
      case 'table':
        return <Table2 className="h-4 w-4" />
      case 'chart':
        return <BarChart3 className="h-4 w-4" />
      case 'report':
      case 'summary':
        return <FileText className="h-4 w-4" />
      case 'evidence':
        return <Database className="h-4 w-4" />
      case 'sql':
      case 'sql_evidence':
        return <Database className="h-4 w-4" />
      default:
        return <Layers className="h-4 w-4" />
    }
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'table':
        return 'Data Tables'
      case 'chart':
        return 'Charts'
      case 'report':
        return 'Reports'
      case 'summary':
        return 'Summaries'
      case 'evidence':
        return 'Evidence'
      case 'sql':
      case 'sql_evidence':
        return 'SQL Queries'
      default:
        return type.charAt(0).toUpperCase() + type.slice(1)
    }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'table':
        return 'bg-blue-50 text-blue-700 border-blue-200'
      case 'chart':
        return 'bg-purple-50 text-purple-700 border-purple-200'
      case 'report':
        return 'bg-green-50 text-green-700 border-green-200'
      case 'summary':
        return 'bg-yellow-50 text-yellow-700 border-yellow-200'
      case 'evidence':
        return 'bg-gray-50 text-gray-700 border-gray-200'
      case 'sql':
      case 'sql_evidence':
        return 'bg-amber-50 text-amber-700 border-amber-200'
      default:
        return 'bg-gray-50 text-gray-700 border-gray-200'
    }
  }

  if (collapsed) {
    return (
      <div className="border-l border-gray-200 bg-gray-50 w-12 flex-shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleCollapse}
          className="h-12 w-12 p-0 m-0"
        >
          <Layers className="h-4 w-4" />
        </Button>
        <div className="flex items-center justify-center py-4">
          <div className="transform -rotate-90 whitespace-nowrap text-xs font-semibold text-gray-600">
            Artifacts
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="w-80 border-l border-gray-200 bg-gray-50 overflow-hidden flex-shrink-0 flex flex-col">
      <div className="p-4 border-b border-gray-200 bg-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Artifacts</h3>
          <Badge variant="secondary" className="text-xs">
            {artifacts.length}
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleCollapse}
          className="h-8 w-8 p-0"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {artifacts.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-500">
              <Layers className="h-12 w-12 mx-auto mb-3 text-gray-300" />
              <p className="font-medium mb-1">No artifacts yet</p>
              <p className="text-xs">Ask questions to generate data tables, charts, and reports</p>
            </div>
          ) : (
            Object.entries(artifactsByType).map(([type, items]) => (
              <div key={type} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  {getIcon(type)}
                  <span>{getTypeLabel(type)}</span>
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    {items.length}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  {items.map(({ artifact, index }) => (
                    <button
                      key={index}
                      onClick={() => onArtifactClick?.(index)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-all hover:shadow-sm ${getTypeColor(type)}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium line-clamp-2">
                            {(artifact.content && typeof artifact.content === 'object' && 'title' in artifact.content && artifact.content.title) || 
                             `${getTypeLabel(type)} #${index + 1}`}
                          </p>
                          {artifact.metadata && typeof artifact.metadata === 'object' && 'displayType' in artifact.metadata && (
                            <p className="text-[10px] text-gray-500 line-clamp-1 mt-0.5">
                              {String(artifact.metadata.displayType).replace(/_/g, ' ')}
                            </p>
                          )}
                        </div>
                        <ChevronRight className="h-3 w-3 flex-shrink-0 mt-0.5 opacity-50" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  )
}
