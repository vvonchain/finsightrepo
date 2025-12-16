'use client'

import React, { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Artifact,
  ArtifactHeader,
  ArtifactTitle,
  ArtifactDescription,
  ArtifactActions,
  ArtifactAction,
  ArtifactContent
} from '@/components/ui/artifact'
import { 
  X, 
  Copy, 
  Download, 
  Share2, 
  Play,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Table2,
  BarChart3,
  Code2,
  FileDown,
  FileText,
  Image as ImageIcon,
  GripVertical,
  Sparkles
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ArtifactEvent } from '@/lib/types/streaming-events'
import dynamic from 'next/dynamic'
import Papa from 'papaparse'
import html2canvas from 'html2canvas'

const ArtifactRenderer = dynamic(() => import('@/components/artifacts/ArtifactRenderer').then(mod => mod.ArtifactRenderer), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-32" />,
  ssr: false
})

interface ArtifactPanelProps {
  artifacts: ArtifactEvent[]
  isCollapsed: boolean
  onToggle: () => void
  onClose: () => void
  className?: string
}

export function ArtifactPanel({
  artifacts,
  isCollapsed,
  onToggle,
  onClose,
  className
}: ArtifactPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [isFullScreen, setIsFullScreen] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [isDragged, setIsDragged] = useState(false)
  const chartRefs = useRef<{ [key: number]: HTMLDivElement | null }>({})
  const dragStart = useRef({ x: 0, y: 0 })

  // Load position from localStorage
  useEffect(() => {
    const savedPosition = localStorage.getItem('reports-panel-position')
    const savedDragged = localStorage.getItem('reports-panel-dragged')
    if (savedPosition) {
      setPosition(JSON.parse(savedPosition))
    }
    if (savedDragged === 'true') {
      setIsDragged(true)
    }
  }, [])

  // Drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    // Don't start drag if clicking on buttons
    if ((e.target as HTMLElement).closest('button')) return
    
    setIsDragging(true)
    dragStart.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y
    }
  }

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return
    const newX = e.clientX - dragStart.current.x
    const newY = e.clientY - dragStart.current.y
    setPosition({ x: newX, y: newY })
    if (!isDragged) setIsDragged(true)
  }

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false)
      // Only persist if actual dragging occurred
      if (isDragged) {
        localStorage.setItem('reports-panel-position', JSON.stringify(position))
        localStorage.setItem('reports-panel-dragged', 'true')
      }
    }
  }

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove)
      window.addEventListener('mouseup', handleMouseUp)
      return () => {
        window.removeEventListener('mousemove', handleMouseMove)
        window.removeEventListener('mouseup', handleMouseUp)
      }
    }
  }, [isDragging, position])

  const handleClose = () => {
    localStorage.removeItem('reports-panel-position')
    localStorage.removeItem('reports-panel-dragged')
    setIsDragged(false)
    setPosition({ x: 0, y: 0 })
    onClose()
  }

  // Group artifacts by type
  const groupedArtifacts = {
    summary: artifacts.filter(a => a.artifactType === 'summary'),
    reports: artifacts.filter(a => a.artifactType === 'report'),
    tables: artifacts.filter(a => a.artifactType === 'table'),
    charts: artifacts.filter(a => a.artifactType === 'chart'),
    code: artifacts.filter(a => a.artifactType === 'sql')
  }
  
  // Determine default tab based on available artifacts (Summary first if available)
  const defaultTab = groupedArtifacts.summary.length > 0 ? 'summary' :
                     groupedArtifacts.reports.length > 0 ? 'reports' : 
                     groupedArtifacts.tables.length > 0 ? 'tables' :
                     groupedArtifacts.charts.length > 0 ? 'charts' : 'code'

  // Download handlers
  const handleDownloadCSV = (artifact: ArtifactEvent) => {
    if (artifact.artifactType !== 'table' || !artifact.content) return
    
    const tableData = artifact.content as any
    const csv = Papa.unparse(tableData.data || [])
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `table-${Date.now()}.csv`
    link.click()
  }

  const handleDownloadChart = async (artifactIndex: number) => {
    const chartElement = chartRefs.current[artifactIndex]
    if (!chartElement) return

    try {
      const canvas = await html2canvas(chartElement, {
        backgroundColor: '#ffffff',
        scale: 2
      })
      const link = document.createElement('a')
      link.download = `chart-${Date.now()}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
    } catch (error) {
      console.error('Failed to download chart:', error)
    }
  }

  const handleDownloadSQL = (artifact: ArtifactEvent) => {
    if (artifact.artifactType !== 'sql' || !artifact.content) return
    
    const sqlContent = typeof artifact.content === 'string' 
      ? artifact.content 
      : (artifact.content as any).query || JSON.stringify(artifact.content, null, 2)
    
    const blob = new Blob([sqlContent], { type: 'text/plain;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `query-${Date.now()}.sql`
    link.click()
  }

  if (isCollapsed) {
    return (
      <div className="w-12 border-l bg-gray-50 flex flex-col items-center py-4 gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggle}
          className="h-8 w-8 p-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
      </div>
    )
  }

  return (
    <>
      {/* Full-screen backdrop */}
      {isFullScreen && (
        <div 
          className="fixed inset-0 bg-black/20 z-40 backdrop-blur-sm"
          onClick={() => setIsFullScreen(false)}
        />
      )}
      
      <div 
        className={cn(
          "bg-white flex flex-col transition-all duration-300 border rounded-lg shadow-lg",
          isFullScreen ? "fixed z-50 w-[95vw] h-[95vh] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" :
          isExpanded ? "w-[600px]" : "w-96",
          isDragged && !isFullScreen ? "fixed z-50" : !isFullScreen && "border-l h-full",
          isDragging && "cursor-grabbing",
          className
        )}
        style={isDragged && !isFullScreen ? {
          left: `${position.x}px`,
          top: `${position.y}px`,
          height: '80vh',
          maxHeight: '600px'
        } : undefined}
      >
      {/* Header */}
      <div 
        className={cn(
          "p-3 border-b flex items-center justify-between bg-gray-50 rounded-t-lg",
          !isDragging && "cursor-grab"
        )}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="h-4 w-4 text-gray-400" />
          <h3 className="text-sm font-semibold">Reports</h3>
          <span className="text-xs text-gray-500">({artifacts.length})</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              setIsFullScreen(!isFullScreen)
              if (!isFullScreen) {
                setIsExpanded(false) // Reset expand when going fullscreen
                setIsDragged(false) // Reset drag when going fullscreen
              }
            }}
            className="h-6 w-6 p-0"
            title={isFullScreen ? "Exit full screen" : "Full screen"}
          >
            {isFullScreen ? (
              <Minimize2 className="h-3 w-3" />
            ) : (
              <Maximize2 className="h-3 w-3" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              onToggle()
            }}
            className="h-6 w-6 p-0"
          >
            <ChevronRight className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation()
              handleClose()
            }}
            className="h-6 w-6 p-0"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        {artifacts.length === 0 ? (
          <div className="flex items-center justify-center h-full p-8 text-center">
            <div className="text-sm text-gray-500">
              <p className="font-medium mb-1">No reports yet</p>
              <p className="text-xs">Reports will appear here when generated</p>
            </div>
          </div>
        ) : (
          <Tabs defaultValue={defaultTab} className="w-full h-full flex flex-col">
            <TabsList className="w-full justify-start border-b rounded-none p-0 h-auto bg-transparent shrink-0">
              {groupedArtifacts.summary.length > 0 && (
                <TabsTrigger
                  value="summary"
                  className="text-xs px-4 py-2.5 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-blue-50/50 gap-2"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Summary
                </TabsTrigger>
              )}
              {groupedArtifacts.reports.length > 0 && (
                <TabsTrigger
                  value="reports"
                  className="text-xs px-4 py-2.5 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-blue-50/50 gap-2"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Reports ({groupedArtifacts.reports.length})
                </TabsTrigger>
              )}
              {groupedArtifacts.tables.length > 0 && (
                <TabsTrigger
                  value="tables"
                  className="text-xs px-4 py-2.5 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-blue-50/50 gap-2"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Data ({groupedArtifacts.tables.length})
                </TabsTrigger>
              )}
              {groupedArtifacts.charts.length > 0 && (
                <TabsTrigger
                  value="charts"
                  className="text-xs px-4 py-2.5 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-blue-50/50 gap-2"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Charts ({groupedArtifacts.charts.length})
                </TabsTrigger>
              )}
              {groupedArtifacts.code.length > 0 && (
                <TabsTrigger
                  value="code"
                  className="text-xs px-4 py-2.5 rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-blue-50/50 gap-2"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Code ({groupedArtifacts.code.length})
                </TabsTrigger>
              )}
            </TabsList>

            {/* Summary Tab */}
            {groupedArtifacts.summary.length > 0 && (
              <TabsContent value="summary" className="flex-1 p-4 mt-0">
                {groupedArtifacts.summary.map((artifact, idx) => (
                  <div key={idx}>
                    <ArtifactRenderer artifact={artifact} />
                  </div>
                ))}
              </TabsContent>
            )}

            {/* Reports Tab */}
            {groupedArtifacts.reports.length > 0 && (
              <TabsContent value="reports" className="flex-1 p-4 mt-0 space-y-4">
                {groupedArtifacts.reports.map((artifact, idx) => (
                  <div key={idx}>
                    <ArtifactRenderer artifact={artifact} />
                  </div>
                ))}
              </TabsContent>
            )}

            {/* Tables Tab */}
            {groupedArtifacts.tables.length > 0 && (
              <TabsContent value="tables" className="flex-1 p-4 mt-0 space-y-4">
                {groupedArtifacts.tables.map((artifact, idx) => (
                  <Artifact key={idx}>
                    <ArtifactHeader>
                      <div>
                        <ArtifactTitle>Data Table {idx + 1}</ArtifactTitle>
                        <ArtifactDescription>
                          {(artifact.content as any)?.data?.length || 0} rows
                        </ArtifactDescription>
                      </div>
                      <ArtifactActions>
                        <ArtifactAction
                          tooltip="Copy"
                          label="Copy table data"
                          icon={Copy}
                          onClick={() => {
                            if (artifact.content) {
                              navigator.clipboard.writeText(
                                JSON.stringify(artifact.content, null, 2)
                              )
                            }
                          }}
                        />
                        <ArtifactAction
                          tooltip="Download CSV"
                          label="Download as CSV"
                          icon={FileDown}
                          onClick={() => handleDownloadCSV(artifact)}
                        />
                        <ArtifactAction
                          tooltip="Share"
                          label="Share table"
                          icon={Share2}
                        />
                      </ArtifactActions>
                    </ArtifactHeader>
                    <ArtifactContent>
                      <ArtifactRenderer artifact={artifact} />
                    </ArtifactContent>
                  </Artifact>
                ))}
              </TabsContent>
            )}

            {/* Charts Tab */}
            {groupedArtifacts.charts.length > 0 && (
              <TabsContent value="charts" className="flex-1 p-4 mt-0 space-y-4">
                {groupedArtifacts.charts.map((artifact, idx) => {
                  const globalIdx = artifacts.findIndex(a => a === artifact)
                  return (
                    <Artifact key={idx}>
                      <ArtifactHeader>
                        <div>
                          <ArtifactTitle>
                            {(artifact.content as any)?.chartType || 'Chart'} {idx + 1}
                          </ArtifactTitle>
                          <ArtifactDescription>
                            Visualization
                          </ArtifactDescription>
                        </div>
                        <ArtifactActions>
                          <ArtifactAction
                            tooltip="Copy"
                            label="Copy chart data"
                            icon={Copy}
                            onClick={() => {
                              if (artifact.content) {
                                navigator.clipboard.writeText(
                                  JSON.stringify(artifact.content, null, 2)
                                )
                              }
                            }}
                          />
                          <ArtifactAction
                            tooltip="Download PNG"
                            label="Download as image"
                            icon={ImageIcon}
                            onClick={() => handleDownloadChart(globalIdx)}
                          />
                          <ArtifactAction
                            tooltip="Share"
                            label="Share chart"
                            icon={Share2}
                          />
                        </ArtifactActions>
                      </ArtifactHeader>
                      <ArtifactContent>
                        <div ref={(el) => { chartRefs.current[globalIdx] = el; }}>
                          <ArtifactRenderer artifact={artifact} />
                        </div>
                      </ArtifactContent>
                    </Artifact>
                  )
                })}
              </TabsContent>
            )}

            {/* Code Tab */}
            {groupedArtifacts.code.length > 0 && (
              <TabsContent value="code" className="flex-1 p-4 mt-0 space-y-4">
                {groupedArtifacts.code.map((artifact, idx) => (
                  <Artifact key={idx}>
                    <ArtifactHeader>
                      <div>
                        <ArtifactTitle>SQL Query {idx + 1}</ArtifactTitle>
                        <ArtifactDescription>
                          Database query
                        </ArtifactDescription>
                      </div>
                      <ArtifactActions>
                        <ArtifactAction
                          tooltip="Copy"
                          label="Copy SQL"
                          icon={Copy}
                          onClick={() => {
                            const sqlContent = typeof artifact.content === 'string' 
                              ? artifact.content 
                              : (artifact.content as any)?.query || JSON.stringify(artifact.content, null, 2)
                            navigator.clipboard.writeText(sqlContent)
                          }}
                        />
                        <ArtifactAction
                          tooltip="Download SQL"
                          label="Download as SQL file"
                          icon={FileDown}
                          onClick={() => handleDownloadSQL(artifact)}
                        />
                        <ArtifactAction
                          tooltip="Share"
                          label="Share query"
                          icon={Share2}
                        />
                      </ArtifactActions>
                    </ArtifactHeader>
                    <ArtifactContent>
                      <ArtifactRenderer artifact={artifact} />
                    </ArtifactContent>
                  </Artifact>
                ))}
              </TabsContent>
            )}
          </Tabs>
        )}
      </ScrollArea>
    </div>
    </>
  )
}
