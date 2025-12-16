"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  FileText,
  Download,
  Code,
  BarChart3,
  Table as TableIcon,
  Mail,
  CheckCircle,
  AlertCircle,
  FileCode,
} from "lucide-react"
import { toast } from "sonner"

interface Artifact {
  type: string
  title: string
  content: any
  metadata?: any
  timestamp?: string
}

interface ArtifactViewerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  artifacts: Artifact[]
  chatTitle: string
  chatId: string
}

export function ArtifactViewerDialog({
  open,
  onOpenChange,
  artifacts,
  chatTitle,
  chatId,
}: ArtifactViewerDialogProps) {
  const [selectedArtifact, setSelectedArtifact] = useState<number>(0)
  const [downloading, setDownloading] = useState(false)
  const [emailing, setEmailing] = useState(false)

  if (!artifacts || artifacts.length === 0) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-600" />
              No Artifacts Available
            </DialogTitle>
            <DialogDescription>
              This conversation doesn't have any artifacts attached.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  }

  const getArtifactIcon = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'sql':
      case 'query':
        return <FileCode className="h-4 w-4" />
      case 'chart':
        return <BarChart3 className="h-4 w-4" />
      case 'table':
        return <TableIcon className="h-4 w-4" />
      default:
        return <FileText className="h-4 w-4" />
    }
  }

  const getArtifactBadgeColor = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'sql':
      case 'query':
        return "bg-blue-100 text-blue-700 border-blue-300"
      case 'chart':
        return "bg-purple-100 text-purple-700 border-purple-300"
      case 'table':
        return "bg-green-100 text-green-700 border-green-300"
      default:
        return "bg-gray-100 text-gray-700 border-gray-300"
    }
  }

  const handleDownloadAll = async () => {
    setDownloading(true)
    try {
      const response = await fetch(`/api/chat/artifacts/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId, artifacts })
      })

      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${chatTitle.replace(/[^a-z0-9]/gi, '_')}_artifacts.zip`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        window.URL.revokeObjectURL(url)
        toast.success('Artifacts downloaded successfully')
      } else {
        toast.error('Failed to download artifacts')
      }
    } catch (error) {
      console.error('Download error:', error)
      toast.error('Failed to download artifacts')
    } finally {
      setDownloading(false)
    }
  }

  const handleEmailArtifacts = async () => {
    setEmailing(true)
    try {
      const response = await fetch(`/api/chat/artifacts/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId, chatTitle, artifacts })
      })

      if (response.ok) {
        toast.success('Artifacts sent to your email')
      } else {
        const data = await response.json()
        toast.error(data.error || 'Failed to email artifacts')
      }
    } catch (error) {
      console.error('Email error:', error)
      toast.error('Failed to email artifacts')
    } finally {
      setEmailing(false)
    }
  }

  const renderArtifactContent = (artifact: Artifact) => {
    switch (artifact.type?.toLowerCase()) {
      case 'sql':
      case 'query':
        return (
          <div className="bg-gray-900 text-gray-100 p-4 rounded-lg font-mono text-sm overflow-x-auto">
            <pre className="whitespace-pre-wrap">{artifact.content}</pre>
          </div>
        )
      
      case 'table':
        if (Array.isArray(artifact.content)) {
          const data = artifact.content
          if (data.length === 0) {
            return <div className="text-gray-500 text-sm">No data available</div>
          }
          const headers = Object.keys(data[0])
          return (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    {headers.map((header, idx) => (
                      <th
                        key={idx}
                        className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {data.slice(0, 100).map((row, idx) => (
                    <tr key={idx}>
                      {headers.map((header, hIdx) => (
                        <td
                          key={hIdx}
                          className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap"
                        >
                          {row[header]?.toString() || '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.length > 100 && (
                <div className="text-xs text-gray-500 mt-2 px-4">
                  Showing first 100 of {data.length} rows
                </div>
              )}
            </div>
          )
        }
        return <div className="text-sm text-gray-700 whitespace-pre-wrap">{JSON.stringify(artifact.content, null, 2)}</div>
      
      case 'chart':
        return (
          <div className="p-4 bg-gray-50 rounded-lg">
            <div className="text-sm text-gray-600 mb-2">Chart configuration:</div>
            <pre className="bg-white p-3 rounded border text-xs overflow-x-auto">
              {JSON.stringify(artifact.content, null, 2)}
            </pre>
          </div>
        )
      
      default:
        return (
          <div className="text-sm text-gray-700 whitespace-pre-wrap">
            {typeof artifact.content === 'string' 
              ? artifact.content 
              : JSON.stringify(artifact.content, null, 2)
            }
          </div>
        )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <FileText className="h-5 w-5 text-violet-600" />
            Artifacts: {chatTitle}
          </DialogTitle>
          <DialogDescription>
            {artifacts.length} artifact{artifacts.length !== 1 ? 's' : ''} available for download or review
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-4 h-[60vh]">
          {/* Artifact List Sidebar */}
          <div className="w-64 border-r pr-4">
            <ScrollArea className="h-full">
              <div className="space-y-2">
                {artifacts.map((artifact, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedArtifact(idx)}
                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                      selectedArtifact === idx
                        ? 'border-violet-600 bg-violet-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className={`mt-1 ${selectedArtifact === idx ? 'text-violet-600' : 'text-gray-600'}`}>
                        {getArtifactIcon(artifact.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm truncate">
                          {artifact.title}
                        </div>
                        <Badge 
                          variant="outline" 
                          className={`text-xs mt-1 ${getArtifactBadgeColor(artifact.type)}`}
                        >
                          {artifact.type}
                        </Badge>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* Artifact Content Viewer */}
          <div className="flex-1">
            <ScrollArea className="h-full">
              <div className="pr-4">
                <div className="mb-4">
                  <h3 className="text-lg font-semibold mb-2">
                    {artifacts[selectedArtifact]?.title}
                  </h3>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={getArtifactBadgeColor(artifacts[selectedArtifact]?.type)}>
                      {getArtifactIcon(artifacts[selectedArtifact]?.type)}
                      <span className="ml-1">{artifacts[selectedArtifact]?.type}</span>
                    </Badge>
                    {artifacts[selectedArtifact]?.timestamp && (
                      <span className="text-xs text-gray-500">
                        {new Date(artifacts[selectedArtifact].timestamp).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                {renderArtifactContent(artifacts[selectedArtifact])}
              </div>
            </ScrollArea>
          </div>
        </div>

        <DialogFooter>
          <div className="flex items-center justify-between w-full">
            <div className="text-sm text-gray-500">
              Viewing {selectedArtifact + 1} of {artifacts.length}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={handleEmailArtifacts}
                disabled={emailing}
              >
                <Mail className="h-4 w-4 mr-2" />
                {emailing ? 'Sending...' : 'Email All'}
              </Button>
              <Button
                onClick={handleDownloadAll}
                disabled={downloading}
                className="bg-violet-600 hover:bg-violet-700"
              >
                <Download className="h-4 w-4 mr-2" />
                {downloading ? 'Preparing...' : 'Download All'}
              </Button>
            </div>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
