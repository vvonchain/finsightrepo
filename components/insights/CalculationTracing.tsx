'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Calculator } from 'lucide-react'

interface CalculationStep {
  step: number
  description: string
  records_in: number
  records_out: number
  total_value: number
  transformation: string
}

interface EvidenceTables {
  calculation_steps?: { data: CalculationStep[] }
  baan_raw?: { data: any[] }
  coupa_raw?: { data: any[] }
  aggregated_metrics?: { data: any[] }
  temporal_analysis?: { data: any[] }
}

interface BaselineValidation {
  source?: string
  record_count?: number
  supplier_count?: number
  validated_baseline?: number
  match_type?: string
  match_category?: string
}

interface CalculationMethodology {
  methodology_type?: string
  calculation_steps?: string[]
  why_this_evidence?: string
  how_evidence_supports_claim?: string
  baseline_validation?: BaselineValidation
}

interface BaselineTraceability {
  evidenceMetrics: {
    totalSpend: number
    transactionCount: number
    supplierCount: number
    commodityCount: number
    entityCount: number
    costGroupCount: number
    timePeriod: {
      startDate: string | null
      endDate: string | null
      fiscalYear: number | null
      fiscalQuarter: string | null
      fiscalMonth: string | null
    }
    dataSource: 'baan' | 'coupa' | 'p2p' | 'mixed'
  }
  validationMatches: Array<{
    validationSource: string
    matchType: 'exact' | 'category' | 'hierarchy' | 'no_match'
    validatedBaseline: number
    validatedTransactionCount: number
    variancePercent: number
    matchDetails: any
  }>
  annualization: {
    rawPeriod: string
    rawBaseline: number
    monthsInPeriod: number
    annualizationFactor: number
    annualizedBaseline: number
    calculationFormula: string
  } | null
  finalBaseline: number
  finalTransactionCount: number
  confidenceScore: number
  traceabilityStatus: 'validated' | 'subset' | 'fallback' | 'mismatch'
  warnings: string[]
  sourceChain: string[]
}

interface EvidenceDataRow {
  value?: number
  metric?: string
  description?: string
  _summary_row?: boolean
  supplier?: string
  commodity?: string
  total_spend?: string | number
  transactions?: string | number
  num_suppliers?: string | number
  chart_of_accounts?: string
  [key: string]: any
}

interface CalculationTracingProps {
  evidenceTables: EvidenceTables
  evidenceDataJson?: EvidenceDataRow[] | string | null
  savings: number
  savingsPercentage: number
  calculationMethodology?: CalculationMethodology | null
  annualizedBaseline?: number
}

export function CalculationTracing({
  evidenceTables,
  evidenceDataJson,
  savings,
  savingsPercentage,
  calculationMethodology,
  annualizedBaseline
}: CalculationTracingProps) {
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

  // Parse evidence_data_json
  let evidenceData: EvidenceDataRow[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('Error parsing evidence_data_json:', e)
  }

  // Extract summary metrics from evidence data
  const summaryMetrics = evidenceData.filter(row => row._summary_row === true)
  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const totalSpend = summaryMetrics.find(m => m.metric === 'TOTAL_SPEND')?.value || 0
  const transactionCount = summaryMetrics.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 0

  // Get baseline from calculation methodology (fallback to totalSpend)
  const baselineValidation = calculationMethodology?.baseline_validation
  const methodologyType = calculationMethodology?.methodology_type || ''
  const matchCategory = baselineValidation?.match_category || ''

  // Prioritize annualizedBaseline prop (database is source of truth)
  // Fall back to validated_baseline, then totalSpend
  const baseline = annualizedBaseline || 
                   parseFloat(String(baselineValidation?.validated_baseline || 0)) ||
                   totalSpend || 
                   0
  const recordCount = transactionCount || baselineValidation?.record_count || 0
  
  // Detect quarters in evidence data for display note only (not applied as factor)
  const quartersInEvidence = new Set(
    aggregatedData
      .map(row => row.quarter || row.fiscal_quarter)
      .filter(Boolean)
  )
  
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
  
  // Count unique suppliers from aggregated data
  const supplierCount = aggregatedData.filter(row => row.supplier).length || 
                        Number(aggregatedData.find(row => row.num_suppliers)?.num_suppliers) ||
                        Number(baselineValidation?.supplier_count) ||
                        0

  // Parse calculation steps into digestible bullets
  const parseCalculationBullets = (): string[] => {
    const calculationSteps = calculationMethodology?.calculation_steps || []
    
    // Build baseline bullet with annualization note
    const annualizationSuffix = annualizationNote ? ` (${annualizationNote})` : ''
    
    if (calculationSteps.length === 0) {
      const baselineBullet = recordCount > 0
        ? `**Baseline:** ${formatCurrency(baseline)} from ${formatNumber(recordCount)} transactions${annualizationSuffix}`
        : `**Baseline:** ${formatCurrency(baseline)}${annualizationSuffix}`
      
      return [
        baselineBullet,
        `Applied ${savingsPercentage.toFixed(1)}% savings rate`,
        `**Annual Savings:** ${formatCurrency(savings)}`
      ]
    }

    const bullets: string[] = []
    let hasBaseline = false
    let hasFormula = false
    
    calculationSteps.forEach((step, idx) => {
      // Handle both string and object formats
      const stepText = typeof step === 'string' ? step.trim() : String(step)
      const cleanText = stepText.replace(/^Step \d+:\s*/i, '')
      
      // First step should be baseline
      if (idx === 0 && stepText.toLowerCase().includes('baseline')) {
        hasBaseline = true
        const categoryText = matchCategory ? ` ${matchCategory}` : ''
        const baselineText = recordCount > 0
          ? `**Baseline:** ${formatCurrency(baseline)} from ${formatNumber(recordCount)}${categoryText} transactions${annualizationSuffix}`
          : `**Baseline:** ${formatCurrency(baseline)}${categoryText ? ` (${matchCategory})` : ''}${annualizationSuffix}`
        bullets.push(baselineText)
      }
      // Extract addressable/adjustment logic
      else if (stepText.match(/addressable|exclude|apply.*to|define.*scope/i)) {
        bullets.push(cleanText)
      }
      // Extract rate/savings logic
      else if (stepText.match(/apply.*rate|savings.*rate|\d+\.?\d*%/i) && !stepText.toLowerCase().includes('annual savings')) {
        bullets.push(cleanText)
      }
      // Extract final savings
      else if (stepText.toLowerCase().includes('annual savings') || stepText.toLowerCase().includes('calculate.*savings')) {
        hasFormula = true
        bullets.push(`**Annual Savings:** ${formatCurrency(savings)}`)
      }
    })

    // Ensure we always show baseline and savings
    if (!hasBaseline) {
      const baselineBullet = recordCount > 0
        ? `**Baseline:** ${formatCurrency(baseline)} from ${formatNumber(recordCount)} transactions${annualizationSuffix}`
        : `**Baseline:** ${formatCurrency(baseline)}${annualizationSuffix}`
      bullets.unshift(baselineBullet)
    }
    if (!hasFormula) {
      bullets.push(`**Annual Savings:** ${formatCurrency(savings)}`)
    }

    return bullets.slice(0, 5) // Keep concise
  }

  const calculationBullets = parseCalculationBullets()

  // Build aggregated tables for display
  const buildAggregatedTables = () => {
    if (aggregatedData.length === 0) return null

    // Detect table type and build appropriate display
    const hasSuppliers = aggregatedData.some(row => row.supplier)
    const hasCommodities = aggregatedData.some(row => row.commodity)
    
    if (hasSuppliers) {
      // Supplier performance table - sort by spend descending, then take top 10
      const topSuppliers = aggregatedData
        .filter(row => row.supplier)
        .map(row => ({
          supplier: row.supplier?.replace(/_US_\d+$/, '') || 'Unknown', // Clean up supplier names
          spend: parseFloat(row.total_spend?.toString() || '0'),
          transactions: parseInt(row.transactions?.toString() || '0'),
          pctOfTotal: baseline > 0 ? (parseFloat(row.total_spend?.toString() || '0') / baseline * 100) : 0
        }))
        .sort((a, b) => b.spend - a.spend) // Sort by spend descending
        .slice(0, 10) // Top 10 only
      
      return {
        type: 'supplier',
        title: 'Supplier Performance',
        data: topSuppliers,
        totalSuppliers: supplierCount
      }
    } else if (hasCommodities) {
      // Commodity rollup table - sort by spend descending
      const commodities = aggregatedData
        .filter(row => row.commodity)
        .map(row => ({
          commodity: row.commodity || 'Unknown',
          spend: parseFloat(row.total_spend?.toString() || '0'),
          transactions: parseInt(row.transactions?.toString() || '0'),
          suppliers: parseInt(row.num_suppliers?.toString() || '0'),
          pctOfTotal: baseline > 0 ? (parseFloat(row.total_spend?.toString() || '0') / baseline * 100) : 0
        }))
        .sort((a, b) => b.spend - a.spend) // Sort by spend descending
      
      return {
        type: 'commodity',
        title: 'Spend by Commodity',
        data: commodities
      }
    }
    
    return null
  }

  const aggregatedTable = buildAggregatedTables()

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-gray-900">
          <Calculator className="h-5 w-5 text-slate-600" />
          Calculation Methodology
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        
        {/* Section 1: Savings Calculation */}
        <div className="rounded-lg bg-white border border-slate-200 p-5">
          <h4 className="text-base font-semibold text-gray-900 mb-4 flex items-center gap-2">
            💰 Savings Calculation
          </h4>
          <div className="space-y-3 text-sm text-slate-900">
            {calculationBullets.map((bullet, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span className="text-slate-600 font-bold mt-0.5">•</span>
                <span dangerouslySetInnerHTML={{ 
                  __html: bullet.replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold">$1</strong>') 
                }} />
              </div>
            ))}
            
            {/* Show simple formula */}
            {baseline > 0 && (() => {
              const calculatedSavings = baseline * (savingsPercentage / 100)
              const variancePercent = Math.abs((calculatedSavings - savings) / calculatedSavings * 100)
              const hasSignificantVariance = variancePercent > 2
              
              return (
                <div className="mt-4 pt-3 border-t border-slate-200">
                  <div className="font-mono text-xs bg-slate-50 rounded px-3 py-2">
                    <div className="font-semibold text-slate-800">Formula:</div>
                    <div className="text-slate-700 mt-1">
                      {formatCurrency(baseline)} × {savingsPercentage.toFixed(1)}% = {formatCurrency(calculatedSavings)}
                    </div>
                    {hasSignificantVariance && (
                      <div className="text-amber-700 mt-2 text-xs">
                        ⚠️ Note: Stored value differs from calculation. Using computed value.
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}
          </div>
        </div>


      </CardContent>
    </Card>
  )
}
