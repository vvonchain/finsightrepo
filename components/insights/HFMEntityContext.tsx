'use client'

import { Building2, ChevronRight, TrendingUp } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency } from '@/lib/utils/format'

interface HFMHierarchy {
  entity: string | null
  costGroups: string[]
  accounts: string[]
}

interface EntityBreakdown {
  entity: string
  costGroup: string
  totalSpend: number
  transactionCount: number
  percentage: number
}

interface HFMEntityContextProps {
  hierarchy?: HFMHierarchy
  breakdowns?: EntityBreakdown[]
  className?: string
}

export function HFMEntityBreadcrumb({ hierarchy }: { hierarchy: HFMHierarchy }) {
  if (!hierarchy.entity && hierarchy.costGroups.length === 0) {
    return null
  }

  return (
    <div className="flex items-center gap-2 text-sm text-slate-600 flex-wrap">
      <Building2 className="w-4 h-4 text-slate-400" />
      
      {hierarchy.entity && (
        <>
          <span className="font-semibold text-blue-700">{hierarchy.entity}</span>
          {hierarchy.costGroups.length > 0 && <ChevronRight className="w-4 h-4 text-slate-300" />}
        </>
      )}
      
      {hierarchy.costGroups.length === 1 && (
        <span className="font-medium text-slate-700">{hierarchy.costGroups[0]}</span>
      )}
      
      {hierarchy.costGroups.length > 1 && (
        <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">
          {hierarchy.costGroups.length} Cost Groups
        </Badge>
      )}
      
      {hierarchy.accounts.length > 0 && (
        <>
          <ChevronRight className="w-4 h-4 text-slate-300" />
          <span className="text-slate-500">{hierarchy.accounts.length} Accounts</span>
        </>
      )}
    </div>
  )
}

export function EntityBreakdownTable({ breakdowns }: { breakdowns: EntityBreakdown[] }) {
  if (!breakdowns || breakdowns.length === 0) {
    return null
  }

  if (breakdowns.length === 1) {
    return null
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <TrendingUp className="w-5 h-5 text-blue-600" />
          Entity-Level Breakdown
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200">
              <tr>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">HFM Entity</th>
                <th className="text-left py-3 px-4 font-semibold text-slate-700">Cost Group</th>
                <th className="text-right py-3 px-4 font-semibold text-slate-700">Total Spend</th>
                <th className="text-right py-3 px-4 font-semibold text-slate-700">Transactions</th>
                <th className="text-right py-3 px-4 font-semibold text-slate-700">% of Total</th>
              </tr>
            </thead>
            <tbody>
              {breakdowns.map((breakdown, index) => (
                <tr key={index} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <span className="font-medium text-blue-700">{breakdown.entity}</span>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{breakdown.costGroup}</td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">
                    {formatCurrency(breakdown.totalSpend)}
                  </td>
                  <td className="py-3 px-4 text-right text-slate-600">
                    {breakdown.transactionCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Badge 
                      variant="outline" 
                      className={
                        breakdown.percentage >= 50 
                          ? 'bg-green-50 text-green-700 border-green-200'
                          : breakdown.percentage >= 25
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }
                    >
                      {breakdown.percentage.toFixed(1)}%
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}

export function HFMEntityContext({ hierarchy, breakdowns, className }: HFMEntityContextProps) {
  return (
    <div className={className}>
      {hierarchy && <HFMEntityBreadcrumb hierarchy={hierarchy} />}
      {breakdowns && <EntityBreakdownTable breakdowns={breakdowns} />}
    </div>
  )
}
