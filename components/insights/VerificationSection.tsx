'use client'

import { useState } from 'react'
import { BlockMath } from 'react-katex'
import 'katex/dist/katex.min.css'
import { BoldNumbers } from '@/lib/utils/format-text'

interface VerificationSectionProps {
  baseline: number
  savingsPercentage: number
  savingsPercentageLower?: number
  savingsPercentageUpper?: number
  savings: number
  savingsLower?: number
  savingsUpper?: number
  transactionCount: number
  supplierCount: number
  matchCategory?: string
  methodologyType?: string
  whyThisEvidence?: string
  whatThisReveals?: string
  annualizationNote?: string
}

export function VerificationSection({
  baseline,
  savingsPercentage,
  savingsPercentageLower,
  savingsPercentageUpper,
  savings,
  savingsLower,
  savingsUpper,
  transactionCount,
  supplierCount,
  matchCategory,
  methodologyType,
  whyThisEvidence,
  whatThisReveals,
  annualizationNote
}: VerificationSectionProps) {
  const [showCalc, setShowCalc] = useState(false)
  const [calcBaseline, setCalcBaseline] = useState(baseline)
  const [calcPercentage, setCalcPercentage] = useState(savingsPercentage)
  
  const hasRange = savingsPercentageLower !== undefined && savingsPercentageUpper !== undefined
  const displayPercentage = hasRange 
    ? `${savingsPercentageLower.toFixed(0)}-${savingsPercentageUpper.toFixed(0)}%`
    : `${savingsPercentage.toFixed(1)}%`
  
  const displaySavingsRange = (savingsLower !== undefined && savingsUpper !== undefined)
    ? true : false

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

  const formatForLatex = (amount: number): { value: number; unit: string } => {
    if (amount >= 1000000) {
      return { value: parseFloat((amount / 1000000).toFixed(2)), unit: 'M' }
    } else if (amount >= 1000) {
      return { value: parseFloat((amount / 1000).toFixed(1)), unit: 'K' }
    } else {
      return { value: Math.round(amount), unit: '' }
    }
  }

  const renderMarkdown = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*|\*.*?\*|`.*?`)/g)
    
    return (
      <>
        {parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i} className="font-semibold text-gray-900">{part.slice(2, -2)}</strong>
          } else if (part.startsWith('*') && part.endsWith('*')) {
            return <em key={i} className="italic">{part.slice(1, -1)}</em>
          } else if (part.startsWith('`') && part.endsWith('`')) {
            return <code key={i} className="bg-gray-100 px-1.5 py-0.5 rounded text-sm font-mono">{part.slice(1, -1)}</code>
          }
          return <span key={i}>{part}</span>
        })}
      </>
    )
  }

  const calculatedSavings = baseline * (savingsPercentage / 100)
  const calcResult = calcBaseline * (calcPercentage / 100)
  const variance = Math.abs(calculatedSavings - savings)
  const variancePercent = calculatedSavings > 0 ? (variance / calculatedSavings * 100) : 0

  const baselineLatex = formatForLatex(baseline)
  const savingsLatex = formatForLatex(calculatedSavings)

  return (
    <div className="bg-gray-50 rounded-lg p-6 space-y-6">
      
      {/* Section 1: Savings Calculation */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
          Savings Calculation
        </h3>
        <div className="space-y-2">
          <div className="text-sm text-gray-900">
            <BoldNumbers>{`Baseline: ${formatCurrency(baseline)}`}</BoldNumbers>
            {annualizationNote && (
              <span className="text-gray-600 ml-2">({annualizationNote})</span>
            )}
          </div>
          <div className="text-sm text-gray-900">
            <BoldNumbers>{`Savings Rate: ${displayPercentage}`}</BoldNumbers>
          </div>
          
          {/* LaTeX formula */}
          <div className="mt-4 p-4 bg-white rounded border border-gray-200">
            <div className="text-xs text-gray-600 mb-2 font-semibold">Formula:</div>
            <div className="flex flex-col items-center space-y-2">
              <BlockMath math={`\\text{Baseline} \\times \\text{Savings Rate} = \\text{Annual Savings}`} />
              {hasRange ? (
                <BlockMath 
                  math={`\\$${baselineLatex.value}${baselineLatex.unit} \\times (${savingsPercentageLower?.toFixed(0)}\\%-${savingsPercentageUpper?.toFixed(0)}\\%) = \\$${formatForLatex(savingsLower || calculatedSavings).value}${formatForLatex(savingsLower || calculatedSavings).unit}-\\$${formatForLatex(savingsUpper || calculatedSavings).value}${formatForLatex(savingsUpper || calculatedSavings).unit}`} 
                />
              ) : (
                <BlockMath 
                  math={`\\$${baselineLatex.value}${baselineLatex.unit} \\times ${savingsPercentage.toFixed(1)}\\% = \\$${savingsLatex.value}${savingsLatex.unit}`} 
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Evidence Summary */}
      <div className="space-y-3 pt-4 border-t border-gray-300">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">
          Evidence Summary
        </h3>
        <div className="space-y-2">
          <div className="text-sm text-gray-900">
            <BoldNumbers>{`Total Spend: ${formatCurrency(baseline)}`}</BoldNumbers>
          </div>
          {matchCategory && (
            <div className="text-sm text-gray-900">
              <strong>Category:</strong> {matchCategory}
            </div>
          )}
          {annualizationNote && (
            <div className="text-sm text-gray-600 mt-2 bg-blue-50 rounded px-3 py-2">
              <BoldNumbers>{`Time Period: ${annualizationNote}`}</BoldNumbers>
            </div>
          )}
        </div>
      </div>


      {/* Section 4: Calculator Widget (collapsible) */}
      <div className="pt-4 border-t border-gray-300">
        <button
          onClick={() => setShowCalc(!showCalc)}
          className="flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900 transition-colors"
        >
          <span>🧮</span>
          <span>Verification Calculator</span>
          <span className="text-gray-500">{showCalc ? '▼' : '▶'}</span>
        </button>
        
        {showCalc && (
          <div className="mt-3 p-4 bg-white rounded border border-gray-200 space-y-4">
            <div className="text-xs text-gray-600 mb-3">
              Use this calculator to verify the savings calculation with different baseline or percentage values.
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Baseline Amount ($)
                </label>
                <input
                  type="number"
                  value={calcBaseline}
                  onChange={(e) => setCalcBaseline(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  step="1000"
                />
              </div>
              
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Savings Percentage (%)
                </label>
                <input
                  type="number"
                  value={calcPercentage}
                  onChange={(e) => setCalcPercentage(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  step="0.1"
                  min="0"
                  max="100"
                />
              </div>
            </div>
            
            <div className="pt-3 border-t border-gray-200">
              <div className="text-sm font-semibold text-gray-700 mb-2">
                Calculated Result:
              </div>
              <div className="text-2xl font-bold text-blue-600">
                <BoldNumbers>{formatCurrency(calcResult)}</BoldNumbers>
              </div>
              {Math.abs(calcResult - calculatedSavings) > 100 && (
                <div className="mt-2 text-xs text-gray-600">
                  <BoldNumbers>
                    {`Difference from baseline calculation: ${formatCurrency(Math.abs(calcResult - calculatedSavings))}${calcResult > calculatedSavings ? ' higher' : ' lower'}`}
                  </BoldNumbers>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
