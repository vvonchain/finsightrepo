'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Loader2, Download, Copy, CheckCircle2 } from 'lucide-react'
import { SAMPLE_QUERIES } from '@/lib/config/sample-queries'

export default function PreviewResponsesPage() {
  const [generating, setGenerating] = useState(false)
  const [markdown, setMarkdown] = useState('')
  const [copied, setCopied] = useState(false)
  const [progress, setProgress] = useState({ current: 0, total: 12 })

  const generateAllResponses = async () => {
    setGenerating(true)
    setMarkdown('')
    
    let fullMarkdown = '# Pro Mode Sample Query Responses\n\n'
    fullMarkdown += `Generated: ${new Date().toLocaleString()}\n\n`
    fullMarkdown += `Total Queries: ${SAMPLE_QUERIES.length}\n\n`
    fullMarkdown += '---\n\n'
    
    for (let i = 0; i < SAMPLE_QUERIES.length; i++) {
      const sample = SAMPLE_QUERIES[i]
      setProgress({ current: i + 1, total: SAMPLE_QUERIES.length })
      
      try {
        fullMarkdown += `## Query ${i + 1}: ${sample.query}\n\n`
        fullMarkdown += `**Category:** ${sample.category}\n\n`
        fullMarkdown += `**Mode:** Pro (Insights Mode)\n\n`
        
        const response = await fetch('/api/chat/analyst', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: [
              {
                role: 'user',
                content: sample.query
              }
            ],
            persona: 'pro',
            action: 'regenerate'
          })
        })
        
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }
        
        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        let content = ''
        let buffer = ''
        
        if (reader) {
          try {
            while (true) {
              const { done, value } = await reader.read()
              if (done) break
              
              buffer += decoder.decode(value, { stream: true })
              const lines = buffer.split('\n')
              
              // Keep the last incomplete line in the buffer
              buffer = lines.pop() || ''
              
              for (const line of lines) {
                // Server-Sent Events format: "data: {...}"
                if (line.trim().startsWith('data:')) {
                  try {
                    const jsonStr = line.slice(5).trim() // Remove "data:" prefix
                    const data = JSON.parse(jsonStr)
                    
                    // Extract content from streaming chunks
                    if (data.type === 'text' && data.content) {
                      content += data.content
                    } else if (data.content) {
                      content += data.content
                    }
                  } catch (e) {
                    // Skip malformed lines
                    console.error('Failed to parse SSE line:', line, e)
                  }
                }
              }
            }
            
            // Process any remaining buffer
            if (buffer.trim().startsWith('data:')) {
              try {
                const jsonStr = buffer.slice(5).trim()
                const data = JSON.parse(jsonStr)
                if (data.type === 'text' && data.content) {
                  content += data.content
                } else if (data.content) {
                  content += data.content
                }
              } catch (e) {
                // Skip malformed final line
              }
            }
          } finally {
            reader.releaseLock()
          }
        }
        
        if (content) {
          fullMarkdown += '### Response:\n\n'
          fullMarkdown += content + '\n\n'
        } else {
          fullMarkdown += '### Response:\n\n'
          fullMarkdown += '*No response generated*\n\n'
        }
        
        fullMarkdown += '---\n\n'
        
        setMarkdown(fullMarkdown)
        
        await new Promise(resolve => setTimeout(resolve, 1000))
        
      } catch (error) {
        fullMarkdown += '### Response:\n\n'
        fullMarkdown += `*Error: ${error instanceof Error ? error.message : 'Unknown error'}*\n\n`
        fullMarkdown += '---\n\n'
        setMarkdown(fullMarkdown)
      }
    }
    
    setGenerating(false)
    setProgress({ current: 12, total: 12 })
  }

  const copyToClipboard = () => {
    navigator.clipboard.writeText(markdown)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const downloadMarkdown = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pro-mode-responses-${new Date().toISOString().split('T')[0]}.md`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-4xl font-bold text-slate-900">Preview Pro Mode Responses</h1>
          <p className="text-slate-600 mt-2">Generate and preview all 12 sample query responses in Pro (Insights) mode</p>
        </div>

        <Card>
          <CardHeader className="bg-gradient-to-r from-purple-50 to-purple-100">
            <CardTitle>Generate Responses</CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="flex gap-3">
                <Button 
                  onClick={generateAllResponses}
                  disabled={generating}
                  size="lg"
                  className="bg-purple-600 hover:bg-purple-700"
                >
                  {generating ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Generating {progress.current}/{progress.total}...
                    </>
                  ) : (
                    'Generate All 12 Pro Mode Responses'
                  )}
                </Button>

                {markdown && !generating && (
                  <>
                    <Button 
                      onClick={copyToClipboard}
                      variant="outline"
                      size="lg"
                    >
                      {copied ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4 mr-2" />
                          Copy Markdown
                        </>
                      )}
                    </Button>

                    <Button 
                      onClick={downloadMarkdown}
                      variant="outline"
                      size="lg"
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Download .md File
                    </Button>
                  </>
                )}
              </div>

              {generating && (
                <div className="bg-blue-50 border border-blue-200 rounded p-4">
                  <p className="text-sm text-blue-700">
                    Generating responses... This may take 2-3 minutes. Responses will appear below as they're generated.
                  </p>
                </div>
              )}

              {!generating && progress.current === 12 && markdown && (
                <div className="bg-green-50 border border-green-200 rounded p-4">
                  <p className="text-sm text-green-700">
                    <CheckCircle2 className="h-4 w-4 inline mr-2" />
                    All 12 Pro mode responses generated successfully!
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {markdown && (
          <Card>
            <CardHeader>
              <CardTitle>Generated Markdown Preview</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-slate-900 text-slate-100 p-6 rounded-lg overflow-auto max-h-[800px] font-mono text-sm">
                <pre className="whitespace-pre-wrap">{markdown}</pre>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
