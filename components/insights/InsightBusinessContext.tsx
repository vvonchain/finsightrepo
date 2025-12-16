'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Building2, TrendingUp, Database, Target } from 'lucide-react'
import { extractInsightHierarchy, type InsightData } from '@/lib/utils/insight-hierarchy'
import { formatCurrency, formatPercentage } from '@/lib/utils/number-format'

interface InsightBusinessContextProps {
  insight: InsightData
  strategicRationale?: string
}

export function InsightBusinessContext({ insight, strategicRationale }: InsightBusinessContextProps) {
  const hierarchy = extractInsightHierarchy(insight)
  
  // Build organizational scope text safely
  const entityText = hierarchy.entityCount > 0 
    ? `${hierarchy.entityCount} ${hierarchy.entityCount === 1 ? 'entity' : 'entities'} (${hierarchy.entities.join(', ')})`
    : 'Multi-entity analysis'
    
  const dimensions = [
    hierarchy.costCenterCount > 0 && `${hierarchy.costCenterCount} departments`,
    hierarchy.supplierCount > 0 && `${hierarchy.supplierCount} suppliers`,
    hierarchy.commodityCount > 0 && `${hierarchy.commodityCount} commodities`
  ].filter(Boolean)
  
  const savingsRange = hierarchy.savingsLower === hierarchy.savingsUpper
    ? formatCurrency(hierarchy.savingsLower)
    : `${formatCurrency(hierarchy.savingsLower)}-${formatCurrency(hierarchy.savingsUpper)}`
    
  const savingsPercent = hierarchy.savingsPercentageLower === hierarchy.savingsPercentageUpper
    ? formatPercentage(hierarchy.savingsPercentageLower)
    : `${formatPercentage(hierarchy.savingsPercentageLower)}-${formatPercentage(hierarchy.savingsPercentageUpper)}`
  
  return (
    <Card className="border-blue-200 bg-blue-50/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Building2 className="h-5 w-5 text-blue-600" />
          Business Context
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Organizational Scope & Financial Overview */}
        <div className="space-y-2">
          <h4 className="font-semibold text-sm text-gray-700 flex items-center gap-2">
            <Building2 className="h-4 w-4" />
            Organizational Scope & Financial Overview
          </h4>
          <div className="pl-6 space-y-1 text-sm text-gray-700">
            <div>
              <span className="font-semibold">•</span> <strong>Organizational Scope:</strong> {entityText}
              {dimensions.length > 0 && `, ${dimensions.join(', ')}`}
            </div>
            {hierarchy.hierarchyPath !== 'Multi-Entity Analysis' && (
              <div>
                <span className="font-semibold">•</span> <strong>Hierarchy Path:</strong> {hierarchy.hierarchyPath}
              </div>
            )}
            <div>
              <span className="font-semibold">•</span> <strong>Total Spend Analyzed:</strong> {formatCurrency(hierarchy.totalSpend)} ({hierarchy.timePeriod} baseline)
            </div>
            <div>
              <span className="font-semibold">•</span> <strong>Savings Opportunity:</strong> {savingsRange} ({savingsPercent} reduction)
            </div>
          </div>
        </div>

      </CardContent>
    </Card>
  )
}
