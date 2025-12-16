'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { formatCurrency } from '@/lib/utils/number-format'

interface BaselineVerificationCardProps {
  expectedBaseline: number
  evidenceSum: number
  fy2023Spend?: number
  fy2024Spend?: number
  baselineMethod: '2-year-average' | 'single-year'
  transactionCount: number
}

export function BaselineVerificationCard({
  expectedBaseline,
  evidenceSum,
  fy2023Spend,
  fy2024Spend,
  baselineMethod,
  transactionCount
}: BaselineVerificationCardProps) {
  const variance = Math.abs(expectedBaseline - evidenceSum)
  const variancePercent = expectedBaseline > 0 ? (variance / expectedBaseline) * 100 : 0
  const isVerified = variancePercent < 0.01 // Less than 0.01% variance

  return (
    <Card className={`border-2 ${isVerified ? 'border-green-200 bg-green-50/30' : 'border-yellow-200 bg-yellow-50/30'}`}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          {isVerified ? (
            <CheckCircle2 className="h-5 w-5 text-green-600" />
          ) : (
            <AlertCircle className="h-5 w-5 text-yellow-600" />
          )}
          Baseline Verification
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Calculation Steps */}
        <div className="space-y-2">
          <h4 className="font-semibold text-sm text-gray-700">Calculation Steps:</h4>
          <div className="pl-4 space-y-1 text-sm text-gray-700 font-mono">
            {baselineMethod === '2-year-average' && fy2023Spend && fy2024Spend ? (
              <>
                <div>FY2023 Total Spend: {formatCurrency(fy2023Spend)}</div>
                <div>FY2024 Total Spend: {formatCurrency(fy2024Spend)}</div>
                <div className="border-t pt-1 mt-1">
                  <strong>2-Year Average:</strong> ({formatCurrency(fy2023Spend)} + {formatCurrency(fy2024Spend)}) / 2
                </div>
                <div className="text-blue-700 font-bold">
                  = {formatCurrency((fy2023Spend + fy2024Spend) / 2)}
                </div>
              </>
            ) : (
              <>
                <div>FY2024 Total Spend: {formatCurrency(fy2024Spend || evidenceSum)}</div>
                <div className="text-blue-700 font-bold">
                  Single-Year Baseline: {formatCurrency(fy2024Spend || evidenceSum)}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Verification Results */}
        <div className="grid grid-cols-2 gap-4 pt-3 border-t">
          <div>
            <div className="text-xs text-gray-600">Expected Baseline (Database)</div>
            <div className="text-lg font-bold text-gray-900">{formatCurrency(expectedBaseline)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-600">Evidence Sum</div>
            <div className="text-lg font-bold text-gray-900">{formatCurrency(evidenceSum)}</div>
          </div>
          <div>
            <div className="text-xs text-gray-600">Variance</div>
            <div className={`text-lg font-bold ${variance < 1 ? 'text-green-600' : 'text-yellow-600'}`}>
              {formatCurrency(variance)} ({variancePercent.toFixed(4)}%)
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-600">Transaction Count</div>
            <div className="text-lg font-bold text-gray-900">{transactionCount.toLocaleString()}</div>
          </div>
        </div>

        {/* Verification Status */}
        <div className={`p-3 rounded-lg ${isVerified ? 'bg-green-100' : 'bg-yellow-100'}`}>
          <div className="flex items-center gap-2">
            {isVerified ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <span className="font-semibold text-green-900">✓ Baseline Verified</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                <span className="font-semibold text-yellow-900">Review Required: {variancePercent.toFixed(2)}% variance</span>
              </>
            )}
          </div>
          {isVerified && (
            <p className="text-xs text-green-700 mt-1 ml-7">
              Evidence transactions sum matches database baseline within acceptable tolerance (&lt;0.01%)
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
