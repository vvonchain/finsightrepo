'use client'

import { useState, useEffect, useRef } from 'react'
import { Sidebar } from '@/components/ui/sidebar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { DataTable } from '@/components/ui/data-table'
import { 
  ArrowLeft, 
  Download,
  Target,
  Lightbulb,
  TrendingUp,
  Search,
  Database,
  FileText,
  CheckCircle2,
  ArrowRight,
  User,
  Building2,
  Shield,
  AlertCircle,
  Loader2,
  Save
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Insight, EnhancedInsight } from '@/lib/types/insights'
import { GovernanceStatusBadge } from '@/components/insights/GovernanceStatusBadge'
import { InsightCopyToChatButton } from '@/components/insights/InsightCopyToChatButton'
import { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ContentQualityService } from '@/lib/services/content-quality-service'
import { VerificationSection } from '@/components/insights/VerificationSection'
import { MultiTableEvidenceViewer } from '@/components/insights/MultiTableEvidenceViewer'
import { EvidenceTabsViewer } from '@/components/insights/EvidenceTabsViewer'
import { PivotValidationCard } from '@/components/insights/PivotValidationCard'
import { DeepDiveModal } from '@/components/insights/DeepDiveModal'
import { EntityBreakdownTable } from '@/components/insights/HFMEntityContext'
import { HFMEntityContext as HFMEntityContextService, EntityBreakdown } from '@/lib/services/hfm-entity-context'
import { formatCurrency, formatPercentage } from '@/lib/utils/number-format'
import { cleanInsightTitle } from '@/lib/utils'
import { BoldNumbers } from '@/lib/utils/format-text'
import { getActiveFilters } from '@/lib/utils/evidence-filter'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { InsightBusinessContext } from '@/components/insights/InsightBusinessContext'
import { EnhancedKeyFindings } from '@/components/insights/EnhancedKeyFindings'
import { EnhancedRecommendations } from '@/components/insights/EnhancedRecommendations'
import { HierarchyTags } from '@/components/insights/HierarchyTags'
import { SQLEvidenceSection } from '@/components/insights/SQLEvidenceSection'

function calculateSimilarity(str1: string, str2: string): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).filter(Boolean)
  const set1 = new Set(normalize(str1))
  const set2 = new Set(normalize(str2))
  
  const intersection = new Set([...set1].filter(x => set2.has(x)))
  const union = new Set([...set1, ...set2])
  
  return union.size === 0 ? 0 : intersection.size / union.size
}

function isSubstringOf(shorter: string, longer: string): boolean {
  const normalizeShorter = shorter.toLowerCase().replace(/[^\w\s]/g, '')
  const normalizeLonger = longer.toLowerCase().replace(/[^\w\s]/g, '')
  return normalizeLonger.includes(normalizeShorter) && shorter.length < longer.length * 0.9
}

function extractCompleteSentences(text: string): string[] {
  const sentences: string[] = []
  let currentSentence = ''
  
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    currentSentence += char
    
    if (char === '.' || char === '!' || char === '?') {
      const nextChar = text[i + 1] || ''
      const prevChar = text[i - 1] || ''
      const restOfText = text.substring(i + 1)
      
      const nextNonSpace = restOfText.match(/^\s*(\S)/)
      const nextMeaningfulChar = nextNonSpace ? nextNonSpace[1] : ''
      
      const isDecimal = /\d/.test(prevChar) && /^\d/.test(restOfText)
      const isNumberFormat = /[\d$%]/.test(prevChar) && /^[KMB\d%]/.test(restOfText)
      const isAbbreviation = currentSentence.match(/\b[A-Z]\.(?:[A-Z]\.)*$/) !== null
      const isSingleChar = currentSentence.trim().length <= 2
      
      const isSentenceEnd = !isDecimal && !isNumberFormat && !isAbbreviation && !isSingleChar
      
      if (isSentenceEnd && (nextChar === ' ' || nextChar === '\n' || nextChar === '')) {
        const trimmed = currentSentence.trim()
        if (trimmed) {
          sentences.push(trimmed)
        }
        currentSentence = ''
      }
    }
  }
  
  if (currentSentence.trim()) {
    sentences.push(currentSentence.trim())
  }
  
  return sentences
}

interface ExecutiveSummarySection {
  heading: string
  content: string[]
  isParagraphSection: boolean  // True for Professional Summary, false for Methodology/Recommendations
}

function parseExecutiveSummary(text: string): { 
  headline: string
  sections: ExecutiveSummarySection[]
  fullText: string
} {
  // Split by newlines to detect section headings
  const lines = text.split('\n').map(line => line.trim()).filter(line => line.length > 0)
  
  if (lines.length === 0) {
    return {
      headline: text.substring(0, 120) + (text.length > 120 ? '...' : ''),
      sections: [],
      fullText: text
    }
  }
  
  // First line is the headline (if it's not a section heading)
  const firstLineIsHeading = lines[0].match(/^\*\*.*?:?\*\*:?$/)
  const headline = firstLineIsHeading ? '' : lines[0].replace(/\*\*/g, '')
  const startIndex = firstLineIsHeading ? 0 : 1
  
  // Detect sections with headings
  const sections: ExecutiveSummarySection[] = []
  let currentSection: ExecutiveSummarySection | null = null
  
  // Standard section names to recognize
  const knownSections = [
    'Professional Summary',
    'Methodology',
    'Recommendations',
    'Key Findings & Recommendations',
    'Financial Impact & Evidence',
    'Strategic Context',
    'Financial Impact',
    'Implementation Roadmap',
    'Evidence'
  ]
  
  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]
    
    // Check if line is a section heading (pattern: **Text:** or **Text**)
    const headingMatch = line.match(/^\*\*(.*?):\*\*$/) || line.match(/^\*\*(.*?)\*\*:?$/)
    
    // Improved section heading detection
    const isKnownSection = headingMatch && knownSections.some(section => 
      headingMatch[1].trim().toLowerCase().includes(section.toLowerCase()) ||
      section.toLowerCase().includes(headingMatch[1].trim().toLowerCase())
    )
    
    if (headingMatch && (line.length < 100 || isKnownSection)) {
      // This is a section heading
      if (currentSection) {
        sections.push(currentSection)
      }
      
      const sectionTitle = headingMatch[1].trim()
      // Professional Summary should preserve paragraphs, others use bullets
      const isParagraphSection = sectionTitle.toLowerCase().includes('professional summary')
      
      currentSection = {
        heading: sectionTitle,
        content: [],
        isParagraphSection
      }
    } else if (currentSection) {
      // This is content under current section
      // Check if line starts with bullet marker (●, •, -, *)
      const bulletMatch = line.match(/^[●•\-\*]\s*(.+)/)
      
      if (bulletMatch) {
        // This is already a bullet point
        const cleanSentence = bulletMatch[1].trim()
        if (cleanSentence.length > 0) {
          currentSection.content.push(cleanSentence)
        }
      } else if (currentSection.isParagraphSection) {
        // For Professional Summary, keep as full paragraphs (don't split into sentences)
        currentSection.content.push(line)
      } else {
        // For Methodology/Recommendations, split into bullet points by sentences
        const sentences = extractCompleteSentences(line)
        
        for (const sentence of sentences) {
          const cleanSentence = sentence.trim()
          if (cleanSentence.length > 0) {
            currentSection.content.push(cleanSentence)
          }
        }
      }
    }
  }
  
  // Always add last section, even if empty, to preserve section headings
  if (currentSection) {
    sections.push(currentSection)
  }
  
  return {
    headline,
    sections,
    fullText: text
  }
}

function formatBulletContent(bullet: string, index: number): JSX.Element {
  const trimmed = bullet.trim()
  
  // Detect sub-headings (lines ending with colon, but not numbered items or allocation lines)
  const isAllocationLine = trimmed.toLowerCase().includes('allocate to:') || 
                           trimmed.toLowerCase().includes('timeline:') ||
                           trimmed.toLowerCase().includes('expected outcome:') ||
                           trimmed.toLowerCase().includes('success criteria:') ||
                           trimmed.toLowerCase().includes('key milestones:')
  
  if (trimmed.endsWith(':') && !trimmed.match(/^\d+\./) && !isAllocationLine) {
    return (
      <div key={index} className="font-semibold text-gray-800 mt-4 mb-2 text-base">
        <BoldNumbers>{trimmed}</BoldNumbers>
      </div>
    )
  }
  
  // Detect numbered items (1., 2., 3.)
  const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)/)
  if (numberedMatch) {
    const [, number, text] = numberedMatch
    return (
      <li key={index} className="flex gap-3 text-base text-slate-700 leading-relaxed ml-0">
        <span className="font-bold text-blue-600 flex-shrink-0">{number}</span>
        <span className="flex-1">
          <BoldNumbers>{text}</BoldNumbers>
        </span>
      </li>
    )
  }
  
  // Detect secondary bullet points (indented bullets starting with -, •, *, or ○)
  const subBulletMatch = trimmed.match(/^[-•*○]\s+(.+)/)
  if (subBulletMatch) {
    const text = subBulletMatch[1]
    return (
      <li key={index} className="flex gap-3 text-sm text-slate-600 leading-relaxed ml-8">
        <span className="text-slate-400 flex-shrink-0 mt-0.5">•</span>
        <span className="flex-1">
          <BoldNumbers>{text}</BoldNumbers>
        </span>
      </li>
    )
  }
  
  // Default: main bullet point with filled circle
  return (
    <li key={index} className="flex gap-3 text-base text-slate-700 leading-relaxed">
      <span className="text-blue-600 mt-1.5 flex-shrink-0 font-bold">•</span>
      <span className="flex-1">
        <BoldNumbers>{trimmed}</BoldNumbers>
      </span>
    </li>
  )
}

function convertToCSV(data: any[]): string {
  if (!data || data.length === 0) return '';
  
  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];
  
  for (const row of data) {
    const values = headers.map(header => {
      const val = row[header];
      const escaped = ('' + val).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }
  
  return csvRows.join('\n');
}

function downloadCSV(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface InsightPageClientProps {
  insight: EnhancedInsight
}

export function InsightPageClient({ insight }: InsightPageClientProps) {
  const [downloading, setDownloading] = useState(false)
  const [reviewStatus, setReviewStatus] = useState(insight.review_status || 'draft')
  const [assignedTo, setAssignedTo] = useState(insight.assigned_to || 'unassigned')
  const [tempReviewStatus, setTempReviewStatus] = useState(insight.review_status || 'draft')
  const [tempAssignedTo, setTempAssignedTo] = useState(insight.assigned_to || 'unassigned')
  const [isSavingGovernance, setIsSavingGovernance] = useState(false)
  const [validationPivots, setValidationPivots] = useState<any[] | null>(null)
  const [loadingPivots, setLoadingPivots] = useState(false)
  const [showDeepDiveModal, setShowDeepDiveModal] = useState(false)
  const router = useRouter()
  const assignedToRef = useRef<HTMLDivElement>(null)
  
  // Check if there are unsaved changes
  const hasUnsavedChanges = tempReviewStatus !== reviewStatus || tempAssignedTo !== assignedTo
  
  // Handle #assign hash - scroll to and focus Assigned To dropdown
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#assign') {
      // Wait for component to render, then scroll and focus
      setTimeout(() => {
        if (assignedToRef.current) {
          assignedToRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
          // Find the select trigger button and click it to open dropdown
          const selectTrigger = assignedToRef.current.querySelector('button')
          if (selectTrigger) {
            selectTrigger.focus()
            selectTrigger.click()
          }
        }
      }, 300)
      
      // Clear the hash from URL
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  const handleDownloadPDF = async () => {
    if (!insight) return
    
    setDownloading(true)
    try {
      const response = await fetch(`/api/insights/${insight.id}/download-pdf`)
      
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to download PDF')
      }
      
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      
      const contentDisposition = response.headers.get('Content-Disposition')
      const filenameMatch = contentDisposition?.match(/filename="(.+)"/)
      const filename = filenameMatch ? filenameMatch[1] : `Insight-${insight.id}.pdf`
      
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.click()
      window.URL.revokeObjectURL(url)
      
      toast.success('PDF downloaded successfully')
    } catch (error: any) {
      console.error('PDF download failed:', error)
      toast.error(error.message || 'Failed to download PDF')
    } finally {
      setDownloading(false)
    }
  }

  const handleDownloadEvidenceZip = async () => {
    try {
      toast.loading('Generating evidence package...')
      
      const response = await fetch(`/api/insights/${insight.id}/evidence-zip`)
      
      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to download evidence zip')
      }
      
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      
      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('Content-Disposition')
      const filenameMatch = contentDisposition?.match(/filename="(.+)"/)
      const filename = filenameMatch ? filenameMatch[1] : `insight_${insight.id}_evidence.zip`
      
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      
      toast.dismiss()
      toast.success('Evidence package downloaded successfully!')
    } catch (error: any) {
      toast.dismiss()
      console.error('[InsightDetail] Error downloading evidence zip:', error)
      toast.error(error.message || 'Failed to download evidence package')
    }
  }

  // Load validation pivots
  const loadValidationPivots = async () => {
    if (validationPivots) return // Already loaded
    
    setLoadingPivots(true)
    try {
      const response = await fetch(`/api/insights/${insight.id}/validation-pivots`)
      
      if (!response.ok) {
        throw new Error('Failed to load validation pivots')
      }
      
      const data = await response.json()
      setValidationPivots(data.pivots)
    } catch (error: any) {
      console.error('[InsightDetail] Error loading validation pivots:', error)
      toast.error('Failed to load validation pivots')
    } finally {
      setLoadingPivots(false)
    }
  }

  const handleCopyToChat = () => {
    try {
      // Parse recommended actions first
      let recommendedActions: any[] = []
      try {
        if ((insight as any).recommended_actions) {
          recommendedActions = typeof (insight as any).recommended_actions === 'string'
            ? JSON.parse((insight as any).recommended_actions)
            : (insight as any).recommended_actions
        }
      } catch (e) {
        console.error('Error parsing recommended actions:', e)
      }

      // Build comprehensive insight context prompt
      const lowerBound = insight.savings_lower_bound || 0
      const upperBound = insight.savings_upper_bound || 0
      const savingsRange = lowerBound && upperBound 
        ? `$${Math.round(lowerBound).toLocaleString()}-$${Math.round(upperBound).toLocaleString()} annually (${insight.methodology_range || 'methodology range'})`
        : `$${Math.round(parseFloat(insight.savings_amount || '0')).toLocaleString()}`
      
      const insightContext = `I need help understanding Insight #${insight.id}: ${cleanInsightTitle(insight.title)}

**Category**: ${insight.category}
**Savings Opportunity**: ${savingsRange}

**Executive Summary**:
${(insight as any).executive_summary || insight.summary || insight.description || ''}

${recommendedActions?.length > 0 ? `
**Recommended Actions**:
${recommendedActions.slice(0, 3).map((rec, idx) => 
  `${idx + 1}. ${rec.action || rec.title || ''}${rec.timeline ? ` (Timeline: ${rec.timeline})` : ''}${rec.owner ? ` (Owner: ${rec.owner})` : ''}`
).join('\n')}
` : ''}

Can you help me understand this insight better and answer questions about implementation?`

      // Store in sessionStorage for chat page to pick up
      sessionStorage.setItem('chatInitialPrompt', insightContext)
      
      // Navigate to chat page
      router.push('/chat')
      
      toast.success('Insight context copied to chat!')
    } catch (error) {
      console.error('[InsightDetail] Error copying to chat:', error)
      toast.error('Failed to copy insight to chat')
    }
  }

  const handleSave = async () => {
    try {
      setIsSavingGovernance(true)
      
      // Prepare update payload with only changed fields
      const updates: any = {
        changed_by: 'Current User'
      }
      
      if (tempReviewStatus !== reviewStatus) {
        updates.review_status = tempReviewStatus
      }
      
      if (tempAssignedTo !== assignedTo) {
        updates.assigned_to = tempAssignedTo
      }
      
      const response = await fetch(`/api/insights/${insight.id}/governance`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      })
      
      if (!response.ok) {
        throw new Error('Failed to update governance')
      }
      
      // Update persisted state to match temp state
      setReviewStatus(tempReviewStatus)
      setAssignedTo(tempAssignedTo)
      
      toast.success('Governance settings saved successfully')
      
      // Refresh the page data to update the insights table
      router.refresh()
    } catch (error: any) {
      console.error('[InsightDetail] Error saving governance:', error)
      toast.error(error.message || 'Failed to save governance settings')
    } finally {
      setIsSavingGovernance(false)
    }
  }

  let dataPoints: any[] = []
  try {
    const evidenceData = (insight as any).evidence_data_json
    if (evidenceData) {
      if (typeof evidenceData === 'string') {
        dataPoints = JSON.parse(evidenceData)
      } else if (Array.isArray(evidenceData)) {
        dataPoints = evidenceData
      }
    }
    if (dataPoints.length === 0 && insight.source_data) {
      if (typeof insight.source_data === 'string') {
        dataPoints = JSON.parse(insight.source_data)
      } else if (Array.isArray(insight.source_data)) {
        dataPoints = insight.source_data
      }
    }
  } catch (e) {
    console.error('Error parsing evidence data:', e)
  }

  // Calculate baseline from evidence (most accurate source)
  const summaryMetrics = dataPoints.filter((row: any) => row._summary_row === true)
  const totalSpendFromEvidence = summaryMetrics.find((m: any) => m.metric === 'TOTAL_SPEND')?.value || 0
  
  // Parse calculation methodology for fallback baseline
  let calculationMethodology: any = null
  try {
    if ((insight as any).calculation_methodology) {
      calculationMethodology = typeof (insight as any).calculation_methodology === 'string'
        ? JSON.parse((insight as any).calculation_methodology)
        : (insight as any).calculation_methodology
    }
  } catch (e) {
    console.error('Error parsing calculation methodology:', e)
  }
  
  // Use calculated baseline from evidence as primary source (most accurate)
  const calculatedBaseline = totalSpendFromEvidence || 
                             calculationMethodology?.baseline_validation?.validated_baseline || 
                             parseFloat(insight.annualized_baseline) || 0

  const dataColumns: ColumnDef<any>[] = dataPoints.length > 0
    ? Object.keys(dataPoints[0]).map(key => ({
        accessorKey: key,
        header: key.replace(/_/g, ' ').toUpperCase(),
        cell: ({ row }: any) => {
          const value = row.getValue(key)
          if (typeof value === 'number') {
            return value.toLocaleString()
          }
          return value || '-'
        }
      }))
    : []

  // Parse structured executive summary fields (Business Context, Key Findings, Recommendations)
  // Helper function to parse text fields with bullet points into arrays
  const parseTextBullets = (text: string | null): string[] => {
    if (!text) return []
    
    const bullets: string[] = []
    
    // First, try to split by numbered patterns (1., 2., etc.) - common in recommendations
    // Look for patterns like "1. **Heading:**" or "1. Text"
    const numberedPattern = /(?:^|\n)\s*(\d+)\.\s+/g
    const hasNumberedItems = numberedPattern.test(text)
    
    if (hasNumberedItems) {
      // Split by numbered items, keeping the content after each number
      const parts = text.split(/(?:^|\n)\s*\d+\.\s+/).filter(p => p.trim())
      for (const part of parts) {
        const trimmed = part.trim()
        if (trimmed) {
          bullets.push(trimmed)
        }
      }
      if (bullets.length > 0) return bullets
    }
    
    // Fallback: Split by double newlines to separate bullet points (each recommendation is a paragraph)
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim())
    
    for (const paragraph of paragraphs) {
      const trimmed = paragraph.trim()
      if (!trimmed) continue
      
      // Check if it's a bullet point (starting with - or •, but NOT * which is markdown bold)
      // IMPORTANT: Don't strip * because it's used for markdown bold (**PRIORITY**)
      const bulletMatch = trimmed.match(/^[-•]\s*(.+)/s)
      if (bulletMatch) {
        bullets.push(bulletMatch[1].trim())
      } else {
        // Keep the full paragraph including any **bold** markdown
        // This preserves PRIORITY headings and their content
        bullets.push(trimmed)
      }
    }
    
    return bullets
  }
  
  // Parse executive summary (numbers will be highlighted by BoldNumbers component)
  const executiveSummary = parseExecutiveSummary(
    (insight as any).executive_summary || insight.summary || insight.description || ''
  )
  
  // Parse structured fields from database (text format with bullets)
  const businessContextBullets = parseTextBullets((insight as any).business_context)
  const keyFindingsBullets = parseTextBullets((insight as any).key_findings)
  const recommendationsBullets = parseTextBullets((insight as any).recommendations)
  
  // Use database-backed Deep Dive Questions and Recommended Actions
  let deepDiveQuestions: string[] = []
  let recommendedActions: any[] = []
  let impactBullets: string[]
  let assumptions: any = null
  
  try {
    // Parse deep_dive_questions from database
    if ((insight as any).deep_dive_questions) {
      deepDiveQuestions = typeof (insight as any).deep_dive_questions === 'string' 
        ? JSON.parse((insight as any).deep_dive_questions)
        : (insight as any).deep_dive_questions
    }
    
    // Parse recommended_actions from database
    if ((insight as any).recommended_actions) {
      recommendedActions = typeof (insight as any).recommended_actions === 'string'
        ? JSON.parse((insight as any).recommended_actions)
        : (insight as any).recommended_actions
    }
    
    // Parse assumptions if available
    if ((insight as any).assumptions) {
      assumptions = typeof (insight as any).assumptions === 'string'
        ? JSON.parse((insight as any).assumptions)
        : (insight as any).assumptions
    }
    
    // Flatten sections into bullets for backward compatibility
    impactBullets = executiveSummary.sections.flatMap(section => section.content)
  } catch (e) {
    console.error('Error parsing insight data:', e)
    deepDiveQuestions = []
    recommendedActions = []
    impactBullets = []
  }

  const prepareEvidenceTables = (insight: EnhancedInsight) => {
    const evidenceTables = (insight as any).evidence_tables || {}
    
    // ALWAYS create all 6 table descriptors for executive-level audit trail compliance
    // Empty tables are shown with "No data available" to maintain transparency
    
    const tables = [
      // 1. Baan transactions - raw ERP invoice data
      {
        name: 'baan-transactions',
        label: 'Baan Transactions',
        description: 'Raw invoice records from Baan ERP showing supplier spend, commodities, purchase orders, and transaction dates. These transactions form the baseline for calculating historical spend patterns and identifying consolidation opportunities.',
        whyNeeded: 'Provides authoritative source data for all spend analytics and validates historical trends.',
        data: evidenceTables.baan_raw?.data || [],
        rowCount: evidenceTables.baan_raw?.data?.length || 0,
        isEmpty: !evidenceTables.baan_raw?.data?.length,
        emptyReason: !evidenceTables.baan_raw?.data?.length ? 'This insight may not require Baan ERP transaction data, or the data may not be available for the specified scope.' : undefined
      },
      
      // 2. Coupa transactions - procurement system data
      {
        name: 'coupa-transactions',
        label: 'Coupa Transactions',
        description: 'Procurement records from Coupa showing requisitions, purchase orders, invoices, and supplier information. This data validates spend volumes, contract compliance, and provides real-time visibility into current procurement activities.',
        whyNeeded: 'Validates current procurement activities and provides contract compliance verification.',
        data: evidenceTables.coupa_raw?.data || [],
        rowCount: evidenceTables.coupa_raw?.data?.length || 0,
        isEmpty: !evidenceTables.coupa_raw?.data?.length,
        emptyReason: !evidenceTables.coupa_raw?.data?.length ? 'This insight may not require Coupa procurement data, or the data may not be available for the specified scope.' : undefined
      },
      
      // 3. P2P combined - cross-system reconciliation
      {
        name: 'p2p-combined',
        label: 'Procure-to-Pay (Combined)',
        description: 'Unified view combining Baan and Coupa transaction data through entity matching. This reconciled dataset enables cross-system validation, eliminates duplicates, and provides complete spend visibility across the entire procurement lifecycle.',
        whyNeeded: 'Enables cross-system validation and complete procurement lifecycle visibility.',
        data: (evidenceTables.p2p_combined?.data || evidenceTables.p2p_matched?.data || []),
        rowCount: (evidenceTables.p2p_combined?.data?.length || evidenceTables.p2p_matched?.data?.length || 0),
        isEmpty: !(evidenceTables.p2p_combined?.data?.length || evidenceTables.p2p_matched?.data?.length),
        emptyReason: !(evidenceTables.p2p_combined?.data?.length || evidenceTables.p2p_matched?.data?.length) ? 'This insight may not require cross-system reconciliation, or the P2P join has not been executed for this analysis.' : undefined
      },
      
      // 4. Aggregated metrics - summary statistics
      {
        name: 'aggregated-metrics',
        label: 'Aggregated Metrics',
        description: 'Pre-calculated summary statistics including total spend by supplier, commodity, cost center, and time period. These aggregations support high-level trend analysis and enable quick identification of concentration risks and optimization opportunities.',
        whyNeeded: 'Provides summary statistics for trend analysis and concentration risk identification.',
        data: evidenceTables.aggregated_metrics?.data || [],
        rowCount: evidenceTables.aggregated_metrics?.data?.length || 0,
        isEmpty: !evidenceTables.aggregated_metrics?.data?.length,
        emptyReason: !evidenceTables.aggregated_metrics?.data?.length ? 'This insight may be based on transaction-level analysis rather than pre-aggregated metrics.' : undefined
      },
      
      // 5. Temporal analysis - time-series trends
      {
        name: 'temporal-analysis',
        label: 'Temporal Analysis',
        description: 'Time-series data showing spend trends, seasonality patterns, and year-over-year comparisons. This temporal view identifies spending anomalies, validates growth assumptions, and supports forecasting for savings projections.',
        whyNeeded: 'Identifies temporal trends, seasonality, and validates growth/decline assumptions.',
        data: evidenceTables.temporal_analysis?.data || [],
        rowCount: evidenceTables.temporal_analysis?.data?.length || 0,
        isEmpty: !evidenceTables.temporal_analysis?.data?.length,
        emptyReason: !evidenceTables.temporal_analysis?.data?.length ? 'This insight may be based on point-in-time analysis rather than temporal trend analysis.' : undefined
      },
      
      // 6. Calculation steps - savings methodology traceability
      {
        name: 'calculation-steps',
        label: 'Calculation Steps',
        description: 'Step-by-step breakdown of the savings calculation methodology, including baseline spend, applied rates/discounts, assumptions, and final savings amounts. This provides full traceability and auditability of how each savings figure was derived.',
        whyNeeded: 'Ensures full auditability and traceability of all savings calculations.',
        data: evidenceTables.calculation_steps?.data || [],
        rowCount: evidenceTables.calculation_steps?.data?.length || 0,
        isEmpty: !evidenceTables.calculation_steps?.data?.length,
        emptyReason: !evidenceTables.calculation_steps?.data?.length ? 'Detailed calculation steps may not have been generated for this insight, or the insight may not involve financial calculations.' : undefined
      }
    ]
    
    return tables
  }

  return (
    <Sidebar>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-8 space-y-8">
          
          <div className="flex items-center justify-between gap-4">
            <Button
              asChild
              size="sm"
              className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Link href="/insights">
                <ArrowLeft className="w-4 h-4" />
                Back to Insights Center
              </Link>
            </Button>

            <div className="flex gap-3">
              <InsightCopyToChatButton 
                insightId={insight.id} 
                insightTitle={cleanInsightTitle(insight.title)}
              />

              <Button
                onClick={handleDownloadPDF}
                disabled={downloading}
                size="sm"
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Generating PDF...' : 'Download PDF'}
              </Button>

              <Button
                onClick={handleDownloadEvidenceZip}
                size="sm"
                className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Download className="w-4 h-4" />
                Download Evidence Zip
              </Button>
            </div>
          </div>

          <div className="bg-white rounded-xl border shadow-sm p-8">
            <div className="flex items-center gap-3 flex-wrap mb-4">
              <Badge className="bg-slate-100 text-slate-800 border-slate-300 text-base font-mono">
                Insight #{insight.id}
              </Badge>
            </div>
            <h1 className="text-4xl font-bold text-gray-900 leading-tight">
              {cleanInsightTitle(insight.title)}
            </h1>
            
            {/* Hierarchy Tags - Organizational Scope Visualization */}
            <div className="mt-6">
              <HierarchyTags 
                hfmEntities={(() => {
                  if (Array.isArray(insight.hfm_entities)) return insight.hfm_entities
                  if (typeof insight.hfm_entities === 'string') {
                    try { return JSON.parse(insight.hfm_entities) } catch { return [] }
                  }
                  return []
                })()}
                hfmCostGroups={(() => {
                  if (Array.isArray(insight.hfm_cost_groups)) return insight.hfm_cost_groups
                  if (typeof insight.hfm_cost_groups === 'string') {
                    try { return JSON.parse(insight.hfm_cost_groups) } catch { return [] }
                  }
                  return []
                })()}
                commodities={(() => {
                  const raw = (insight as any).commodities
                  if (Array.isArray(raw)) return raw
                  if (typeof raw === 'string') {
                    try { return JSON.parse(raw) } catch { return [] }
                  }
                  return []
                })()}
                suppliers={(() => {
                  const raw = (insight as any).suppliers
                  if (Array.isArray(raw)) return raw
                  if (typeof raw === 'string') {
                    try { return JSON.parse(raw) } catch { return [] }
                  }
                  return []
                })()}
                costCenters={(() => {
                  const metadata = insight.filter_metadata
                  if (!metadata) return []
                  const costCenters = (metadata as any).cost_centers
                  if (Array.isArray(costCenters)) return costCenters
                  if (typeof costCenters === 'string') {
                    try { return JSON.parse(costCenters) } catch { return [] }
                  }
                  return []
                })()}
                accounts={(() => {
                  const metadata = insight.filter_metadata
                  if (!metadata) return []
                  const accounts = (metadata as any).accounts
                  if (Array.isArray(accounts)) return accounts
                  if (typeof accounts === 'string') {
                    try { return JSON.parse(accounts) } catch { return [] }
                  }
                  return []
                })()}
                timePeriod={(() => {
                  const years = insight.time_period_years
                  const yearsArray = Array.isArray(years) ? years : (typeof years === 'string' ? (
                    (() => { try { return JSON.parse(years) } catch { return [] } })()
                  ) : [])
                  
                  if (yearsArray.length === 1) return `FY${yearsArray[0]}`
                  if (yearsArray.length > 1) return `FY${Math.min(...yearsArray)}-${Math.max(...yearsArray)}`
                  return 'FY2023-2024'
                })()}
              />
            </div>
            
            {/* Notice Banner */}
            <div className="mt-6 bg-yellow-50 border border-yellow-200 p-4 rounded-lg">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-yellow-900">Notice</h3>
                  <p className="text-sm text-yellow-800 mt-1">
                    Please review the evidence data and verify findings independently before taking action.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Card className="border-slate-200 bg-gradient-to-br from-slate-50 to-white">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-gray-900">
                <Shield className="w-5 h-5" />
                Governance & Status
              </CardTitle>
              <CardDescription>Review status and assignment information</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Review Status Dropdown */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Review Status
                  </label>
                  <Select
                    value={tempReviewStatus}
                    onValueChange={setTempReviewStatus}
                    disabled={isSavingGovernance}
                  >
                    <SelectTrigger className="w-full border-2 border-blue-500 focus:border-blue-600">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="under_review">Under Review</SelectItem>
                      <SelectItem value="approved">Approved</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                {/* Assigned To Dropdown */}
                <div ref={assignedToRef}>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Assigned To
                  </label>
                  <Select
                    value={tempAssignedTo}
                    onValueChange={setTempAssignedTo}
                    disabled={isSavingGovernance}
                  >
                    <SelectTrigger className="w-full border-2 border-blue-500 focus:border-blue-600">
                      <SelectValue placeholder="Select owner" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">Unassigned</SelectItem>
                      <SelectItem value="Alex Bost (Finance)">Alex Bost (Finance)</SelectItem>
                      <SelectItem value="Tanya Mata (Procurement)">Tanya Mata (Procurement)</SelectItem>
                      <SelectItem value="Trey Hellums (Procurement)">Trey Hellums (Procurement)</SelectItem>
                      <SelectItem value="Tim Hamel (PPI)">Tim Hamel (PPI)</SelectItem>
                      <SelectItem value="John Brute (PPI)">John Brute (PPI)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              {/* Unsaved Changes Indicator and Save Button */}
              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  {hasUnsavedChanges && (
                    <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300">
                      Unsaved Changes
                    </Badge>
                  )}
                </div>
                
                <Button
                  onClick={handleSave}
                  disabled={!hasUnsavedChanges || isSavingGovernance}
                  size="sm"
                  className="gap-2 bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                >
                  {isSavingGovernance ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      Save Changes
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Enhanced Business Context Section */}
          {(() => {
            // Extract strategic rationale from "Why This Matters" section or use description
            const whyThisMattersSection = executiveSummary.sections.find(s => 
              s.heading.toLowerCase().includes('why this matters') || 
              s.heading.toLowerCase().includes('strategic')
            )
            const strategicRationale = whyThisMattersSection?.content.join(' ') || 
              (insight as any).description || 
              ''
            
            // Check for minimum viable content (at least 1 finding and 1 recommendation)
            const hasMinimumFindings = keyFindingsBullets.length >= 1
            const hasMinimumRecommendations = recommendationsBullets.length >= 1
            const useNewFormat = hasMinimumFindings || hasMinimumRecommendations
            
            // Fallback findings from executive summary
            const fallbackFindings = executiveSummary.sections
              .find(s => s.heading.toLowerCase().includes('what we found') || s.heading.toLowerCase().includes('findings'))
              ?.content || []
              
            // Fallback recommendations from executive summary
            const fallbackRecommendations = executiveSummary.sections
              .find(s => s.heading.toLowerCase().includes('next steps') || s.heading.toLowerCase().includes('recommendations'))
              ?.content || []
            
            return (
              <>
                {/* Always show Business Context */}
                <InsightBusinessContext 
                  insight={insight}
                  strategicRationale={strategicRationale}
                />

                {/* Enhanced Key Findings - show up to 5 findings */}
                {(hasMinimumFindings || fallbackFindings.length > 0) && (
                  <EnhancedKeyFindings 
                    findings={
                      hasMinimumFindings 
                        ? keyFindingsBullets.slice(0, 5) 
                        : fallbackFindings.slice(0, 5)
                    } 
                  />
                )}

                {/* Enhanced Recommendations - show up to 5 recommendations with numbered format */}
                {(hasMinimumRecommendations || fallbackRecommendations.length > 0) && (
                  <EnhancedRecommendations 
                    recommendations={
                      hasMinimumRecommendations 
                        ? recommendationsBullets.slice(0, 5) 
                        : fallbackRecommendations.slice(0, 5)
                    } 
                  />
                )}
              </>
            )
          })()}

          {/* Legacy Executive Summary Sections (hidden if using new format) */}
          {!businessContextBullets.length && !keyFindingsBullets.length && !recommendationsBullets.length && executiveSummary.sections.length > 0 && (
            <Card className="border-slate-200 bg-white shadow-sm">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-gray-900">
                  <FileText className="w-5 h-5 text-blue-600" />
                  Executive Summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                {executiveSummary.sections.map((section, sectionIdx) => (
                  <div key={sectionIdx} className="mb-6 last:mb-0">
                    <h3 className="font-semibold text-lg text-gray-900 mb-3">{section.heading}</h3>
                    <ul className="space-y-4">
                      {section.content.slice(0, 3).map((rec: string, idx: number) => (
                        <li key={idx} className="flex gap-3">
                          <div className="flex-shrink-0 w-6 h-6 rounded bg-amber-100 flex items-center justify-center mt-0.5">
                            <ArrowRight className="w-4 h-4 text-amber-700" />
                          </div>
                          <div className="text-base text-slate-700 leading-relaxed flex-1 prose prose-sm max-w-none prose-strong:text-gray-900 prose-strong:font-semibold">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{rec}</ReactMarkdown>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Verification Section - CFO-Grade Calculation Traceability */}
          {(() => {
            // Extract data for verification section
            const baselineValidation = calculationMethodology?.baseline_validation
            const summaryMetrics = dataPoints.filter((row: any) => row._summary_row === true)
            const aggregatedData = dataPoints.filter((row: any) => !row._summary_row)
            
            const totalSpend = summaryMetrics.find((m: any) => m.metric === 'TOTAL_SPEND')?.value || 0
            const transactionCount = summaryMetrics.find((m: any) => m.metric === 'TRANSACTION_COUNT')?.value || 0
            
            // Detect years and quarters for annualization
            const yearsInEvidence = new Set(
              aggregatedData
                .map((row: any) => row.year || row.fiscal_year || row.fiscal_year_number)
                .filter(Boolean)
                .map((y: any) => String(y))
            )
            
            const quartersInEvidence = new Set(
              aggregatedData
                .map((row: any) => row.quarter || row.fiscal_quarter)
                .filter(Boolean)
            )
            
            // Use calculated baseline from evidence as primary source (most accurate)
            const baseline = totalSpend || 
                             baselineValidation?.validated_baseline || 
                             parseFloat(insight.annualized_baseline) || 0
            
            // Generate display note for partial-year data only (not applied as factor)
            let annualizationNote = ''
            if (quartersInEvidence.size > 0) {
              const quarters = Array.from(quartersInEvidence)
              const hasH1 = quarters.includes('H1') || (quarters.includes('Q1') && quarters.includes('Q2'))
              const hasH2 = quarters.includes('H2') || (quarters.includes('Q3') && quarters.includes('Q4'))
              const hasFullYear = quarters.length >= 4 || (hasH1 && hasH2)
              
              if (!hasFullYear) {
                if (hasH1 && !hasH2) {
                  annualizationNote = 'annualized from H1 data'
                } else if (hasH2 && !hasH1) {
                  annualizationNote = 'annualized from H2 data'
                }
              }
            }
            
            // Count unique suppliers
            const supplierCount = aggregatedData.filter((row: any) => row.supplier).length || 
                                  Number(aggregatedData.find((row: any) => row.num_suppliers)?.num_suppliers) ||
                                  Number(baselineValidation?.supplier_count) ||
                                  0
            
            const savingsLower = parseFloat(insight.savings_lower_bound?.toString() || '0')
            const savingsUpper = parseFloat(insight.savings_upper_bound?.toString() || '0')
            const annualizedBaseline = parseFloat(insight.annualized_baseline?.toString() || '0')
            
            const savingsPercentageLower = annualizedBaseline > 0 
              ? (savingsLower / annualizedBaseline) * 100 
              : 0
            const savingsPercentageUpper = annualizedBaseline > 0 
              ? (savingsUpper / annualizedBaseline) * 100 
              : 0
            
            return (
              <VerificationSection
                baseline={baseline}
                savingsPercentage={parseFloat(insight.savings_percentage || '6')}
                savingsPercentageLower={savingsPercentageLower}
                savingsPercentageUpper={savingsPercentageUpper}
                savings={parseFloat(insight.savings_amount || '0')}
                savingsLower={savingsLower}
                savingsUpper={savingsUpper}
                transactionCount={transactionCount}
                supplierCount={supplierCount}
                matchCategory={baselineValidation?.match_category}
                methodologyType={calculationMethodology?.methodology_type}
                whyThisEvidence={calculationMethodology?.why_this_evidence}
                whatThisReveals={calculationMethodology?.how_evidence_supports_claim}
                annualizationNote={annualizationNote}
              />
            )
          })()}

          {/* SQL Query & Evidence Section - Shows SQL, filters, and transaction data */}
          <SQLEvidenceSection
            insightId={insight.id}
            sql={insight.evidence_sql || (insight.evidence as any)?.sql}
            filters={{
              commodity: (() => {
                const raw = (insight as any).commodities
                if (Array.isArray(raw)) return raw[0]
                if (typeof raw === 'string') {
                  try { const parsed = JSON.parse(raw); return parsed[0] } catch { return undefined }
                }
                return undefined
              })(),
              supplier: (() => {
                const raw = (insight as any).suppliers
                if (Array.isArray(raw)) return raw[0]
                if (typeof raw === 'string') {
                  try { const parsed = JSON.parse(raw); return parsed[0] } catch { return undefined }
                }
                return undefined
              })(),
              hfmEntity: (() => {
                if (Array.isArray(insight.hfm_entities)) return insight.hfm_entities[0]
                if (typeof insight.hfm_entities === 'string') {
                  try { const parsed = JSON.parse(insight.hfm_entities); return parsed[0] } catch { return undefined }
                }
                return undefined
              })(),
              costGroup: (() => {
                if (Array.isArray(insight.hfm_cost_groups)) return insight.hfm_cost_groups[0]
                if (typeof insight.hfm_cost_groups === 'string') {
                  try { const parsed = JSON.parse(insight.hfm_cost_groups); return parsed[0] } catch { return undefined }
                }
                return undefined
              })(),
              fiscalYears: (() => {
                const years = insight.time_period_years
                if (Array.isArray(years)) return years
                if (typeof years === 'string') {
                  try { return JSON.parse(years) } catch { return [] }
                }
                return []
              })()
            }}
            evidenceData={dataPoints.filter((row: any) => !row._summary_row).slice(0, 50)}
            dataSource={insight.evidence_sql?.toLowerCase().includes('baanspending') ? 'baanspending' : 'coupaspending'}
            location={(() => {
              // Extract location from evidence or insight data
              const evidence = insight.evidence as any
              if (evidence?.location) return evidence.location
              // Check if any evidence row has location
              const firstRow = dataPoints[0]
              if (firstRow?.location) return firstRow.location
              return 'Dublin' // Default location for bio lab manufacturing
            })()}
          />

          {/* Evidence Data Tabs - Filtered Raw Transactions */}
          <EvidenceTabsViewer insightId={insight.id} insight={insight} />

        </div>
      </div>

      {/* Deep Dive Modal */}
      <DeepDiveModal
        open={showDeepDiveModal}
        onClose={() => setShowDeepDiveModal(false)}
        insightId={insight.id}
        insightTitle={insight.title}
        baselineAmount={calculatedBaseline}
      />
    </Sidebar>
  )
}
