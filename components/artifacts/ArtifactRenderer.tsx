'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { ArtifactEvent } from '@/lib/types/streaming-events'

const SQLArtifact = dynamic(() => import('./SQLArtifact').then(mod => ({ default: mod.SQLArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-32" />,
  ssr: false
})

const ChartArtifact = dynamic(() => import('./ChartArtifact').then(mod => ({ default: mod.ChartArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-64" />,
  ssr: false
})

const TableArtifact = dynamic(() => import('./TableArtifact').then(mod => ({ default: mod.TableArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-48" />,
  ssr: false
})

const ReportArtifact = dynamic(() => import('./ReportArtifact').then(mod => ({ default: mod.ReportArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-64" />,
  ssr: false
})

const SummaryArtifact = dynamic(() => import('./SummaryArtifact').then(mod => ({ default: mod.SummaryArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-64" />,
  ssr: false
})

const EvidenceViewer = dynamic(() => import('@/components/chat/EvidenceViewer').then(mod => ({ default: mod.EvidenceViewer })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-48" />,
  ssr: false
})

const SimpleEvidenceTable = dynamic(() => import('@/components/chat/artifacts/SimpleEvidenceTable').then(mod => ({ default: mod.SimpleEvidenceTable })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-48" />,
  ssr: false
})

const SqlEvidenceArtifact = dynamic(() => import('./SqlEvidenceArtifact').then(mod => ({ default: mod.SqlEvidenceArtifact })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-24" />,
  ssr: false
})

const InlineSQLArtifact = dynamic(() => import('./InlineSQLArtifact').then(mod => ({ default: mod.InlineSQLArtifact })), {
  loading: () => <div className="animate-pulse bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4 h-16" />,
  ssr: false
})

const MultiTableChatViewer = dynamic(() => import('@/components/chat/MultiTableChatViewer').then(mod => ({ default: mod.MultiTableChatViewer })), {
  loading: () => <div className="animate-pulse bg-gray-100 rounded-lg p-4 h-48" />,
  ssr: false
})

interface ArtifactRendererProps {
  artifact: ArtifactEvent
  onQuestionClick?: (question: string) => void
  showSQLInline?: boolean
}

export function ArtifactRenderer({ artifact, onQuestionClick, showSQLInline = false }: ArtifactRendererProps) {
  switch (artifact.artifactType) {
    case 'sql':
    case 'sql_evidence':
      // Show inline SQL with accordion if requested, otherwise use side panel component
      if (showSQLInline) {
        return <InlineSQLArtifact artifact={artifact.content as any} metadata={artifact.metadata} defaultOpen={true} />
      }
      // For side panel and other surfaces, use the evidence artifact component
      return <SqlEvidenceArtifact artifact={artifact.content as any} metadata={artifact.metadata} />
    case 'chart':
      return <ChartArtifact artifact={artifact.content as any} metadata={artifact.metadata} />
    case 'table':
      const tableContent = artifact.content as any
      if (tableContent.data && Array.isArray(tableContent.data)) {
        return (
          <SimpleEvidenceTable 
            data={tableContent.data} 
            title={artifact.metadata?.persona ? `${artifact.metadata.persona} Analysis` : 'Data Table'}
            showRecommendedQueries={true}
            personaMode={artifact.metadata?.persona?.toLowerCase() === 'pro' ? 'pro' : 'quick'}
            rawTransactions={tableContent.rawTransactions}
            rawTransactionsSql={tableContent.rawTransactionsSql}
          />
        )
      }
      return <TableArtifact artifact={tableContent} metadata={artifact.metadata} />
    case 'report':
      return <ReportArtifact artifact={artifact.content as any} metadata={artifact.metadata} />
    case 'summary':
      return <SummaryArtifact artifact={artifact.content as any} metadata={artifact.metadata} />
    case 'evidence':
      const evidenceContent = artifact.content as any
      if (evidenceContent.data && Array.isArray(evidenceContent.data) && evidenceContent.data.length > 0) {
        return (
          <SimpleEvidenceTable 
            data={evidenceContent.data} 
            title="Evidence Data"
            showRecommendedQueries={true}
            personaMode={artifact.metadata?.persona?.toLowerCase() === 'pro' ? 'pro' : 'quick'}
          />
        )
      }
      return (
        <EvidenceViewer
          data={evidenceContent.data || []}
          columns={evidenceContent.columns || []}
          query={evidenceContent.query}
          metadata={{
            timestamp: artifact.metadata?.generated_at,
            filters: evidenceContent.filters,
            ...artifact.metadata
          }}
          defaultCollapsed={true}
        />
      )
    case 'multi_table':
      const multiTableContent = artifact.content as any
      if (multiTableContent.tables && Array.isArray(multiTableContent.tables)) {
        return (
          <MultiTableChatViewer
            tables={multiTableContent.tables}
            title={multiTableContent.title || artifact.metadata?.title || "Evidence Data"}
            compact={multiTableContent.compact !== false}
            maxRows={multiTableContent.maxRows || 50}
            allowExpand={true}
          />
        )
      }
      return (
        <div className="text-center text-gray-500 py-4">
          Invalid multi_table artifact format
        </div>
      )
    default:
      return (
        <div className="text-center text-gray-500 py-4">
          Unsupported artifact type: {artifact.artifactType}
        </div>
      )
  }
}
