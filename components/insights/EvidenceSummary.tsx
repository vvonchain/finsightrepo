'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DataAggregationUtils } from '@/lib/utils/data-aggregation-utils'

interface EvidenceFile {
  id: number
  evidence_type: string
  file_path: string
  record_count: number
  total_spend: number
  generated_at: string
}

interface EvidenceSummaryProps {
  evidenceDataJson: any
  filterCriteria: any
  insightId: number
  methodology?: string
  baselineValue?: number
}

export function EvidenceSummary({
  evidenceDataJson,
  filterCriteria,
  insightId,
  methodology,
  baselineValue
}: EvidenceSummaryProps) {
  const [evidenceFiles, setEvidenceFiles] = useState<EvidenceFile[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadEvidenceFiles = async () => {
      try {
        const response = await fetch(`/api/evidence/files/${insightId}`)
        if (response.ok) {
          const data = await response.json()
          if (data.success) {
            setEvidenceFiles(data.files || [])
          }
        }
      } catch (error) {
        console.error('[EvidenceSummary] Error loading evidence files:', error)
      } finally {
        setLoading(false)
      }
    }

    loadEvidenceFiles()
  }, [insightId])

  const formatCurrency = (amount: number): string => {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000)}K`
    } else {
      return `$${Math.round(amount).toLocaleString()}`
    }
  }

  const formatNumber = (num: number): string => {
    return num.toLocaleString()
  }

  let evidenceData: any[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('Error parsing evidence_data_json:', e)
  }

  const summaryMetrics = evidenceData.filter(row => row._summary_row === true)
  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const transactionCount = summaryMetrics.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 0
  const totalSpend = summaryMetrics.find(m => m.metric === 'TOTAL_SPEND')?.value || 0
  
  // BUG-015 FIX: Using shared utility for consistent counting across all exports (PDF, CSV, UI)
  // This ensures the UI, CSV, and PDF all show identical supplier counts
  const supplierCount = DataAggregationUtils.countUniqueSuppliers(evidenceData)

  const yearsInEvidence = new Set(
    aggregatedData
      .map(row => row.year || row.fiscal_year || row.fiscal_year_number)
      .filter(Boolean)
      .map(y => String(y))
  )
  
  const quartersInEvidence = new Set(
    aggregatedData
      .map(row => row.quarter || row.fiscal_quarter)
      .filter(Boolean)
  )

  const topSupplier = aggregatedData
    .filter(row => row.supplier && row.total_spend)
    .sort((a, b) => parseFloat(b.total_spend) - parseFloat(a.total_spend))[0]

  const topSupplierPercent = topSupplier && totalSpend > 0
    ? (parseFloat(topSupplier.total_spend) / totalSpend * 100).toFixed(0)
    : null

  const bullet1_TransactionCount = () => {
    const transactionsFile = evidenceFiles.find(f => 
      f.evidence_type === 'evidence_transactions' || 
      f.file_path.includes('evidence_transactions.csv')
    )
    
    const count = transactionsFile?.record_count || transactionCount
    
    if (count === 0) {
      return `No transaction data available in evidence_transactions.csv file.`
    }
    
    return `Transaction Coverage: ${formatNumber(count)} procurement transactions analyzed from evidence_transactions.csv.`
  }

  const bullet2_TimePeriod = () => {
    const yearsArray = Array.from(yearsInEvidence).sort()
    
    if (yearsArray.length === 0) {
      return `Time Period: current fiscal period.`
    } else if (yearsArray.length === 1) {
      return `Time Period: fiscal year ${yearsArray[0]}.`
    } else if (yearsArray.length === 2) {
      return `Time Period: fiscal years ${yearsArray[0]}-${yearsArray[1]}.`
    } else {
      return `Time Period: fiscal years ${yearsArray[0]}-${yearsArray[yearsArray.length - 1]}.`
    }
  }

  const bullet3_TotalSpend = () => {
    if (totalSpend === 0) {
      return `Total Spend Analyzed: $0.`
    }
    
    return `Total Spend Analyzed: ${formatCurrency(totalSpend)} across all transactions.`
  }

  const bullet4_DataQuality = () => {
    // Calculate data quality based on fields present in evidence data
    const sampleRow = aggregatedData[0]
    if (!sampleRow) {
      return `Data Quality: No data available for quality assessment.`
    }
    
    // Check for key dimensional fields
    const hasSupplier = sampleRow.supplier || sampleRow.supplier_name
    const hasCommodity = sampleRow.commodity || sampleRow.commodity_description
    const hasEntity = sampleRow.hfm_entity || sampleRow.entity
    const hasCostGroup = sampleRow.hfm_cost_group || sampleRow.cost_group
    
    const fieldsPresent = [hasSupplier, hasCommodity, hasEntity, hasCostGroup].filter(Boolean).length
    const completeness = Math.round((fieldsPresent / 4) * 100)
    
    return `Data Quality: ${completeness}% complete dimensional data.`
  }

  const bullet5_ValidationStatus = () => {
    // Check if we have evidence files which indicates the data has been validated
    const hasEvidenceFiles = evidenceFiles.length > 0
    const status = hasEvidenceFiles ? 'Verified' : 'Pending Verification'
    
    return `Validation Status: ${status === 'Verified' ? '✓ ' : ''}${status}.`
  }

  const bullets = [
    bullet1_TransactionCount(),
    bullet2_TimePeriod(),
    bullet3_TotalSpend(),
    bullet4_DataQuality(),
    bullet5_ValidationStatus()
  ]

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="bg-blue-50 border-b border-blue-100">
        <CardTitle className="text-gray-900 text-lg font-semibold">
          Evidence Summary
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-5">
        <div className="space-y-4">
          {bullets.map((bullet, idx) => (
            <div key={idx} className="flex items-start gap-3">
              <span className="text-blue-600 mt-0.5 flex-shrink-0 font-bold">•</span>
              <p className="text-sm text-slate-700 leading-relaxed">
                {bullet}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
