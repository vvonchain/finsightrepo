'use client'

import { useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { EnhancedInsight } from '@/lib/types/insights'
import { BarChart3, TrendingUp, Package, Building2, Calendar } from 'lucide-react'

interface PivotAnalysisProps {
  data: any[]
  insight: EnhancedInsight
}

interface PivotData {
  label: string
  value: number
  percentage: number
  count: number
}

const COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#6366f1', '#14b8a6', '#f97316']

/**
 * Safely parse currency/numeric strings that may contain commas, dollar signs, etc.
 * Examples:
 *   "1,234,567.89" → 1234567.89
 *   "$1,234.56" → 1234.56
 *   "1234" → 1234
 *   "0" → 0
 */
function parseCurrency(value: any): number {
  if (typeof value === 'number') return value
  if (!value) return 0
  
  // Convert to string and remove all non-numeric characters except decimal point and minus sign
  const cleaned = String(value).replace(/[^0-9.-]/g, '')
  const parsed = parseFloat(cleaned)
  
  return isNaN(parsed) ? 0 : parsed
}

function formatCurrency(amount: number): string {
  // Handle negative numbers
  const isNegative = amount < 0
  const absAmount = Math.abs(amount)
  
  let formatted = ''
  if (absAmount >= 1000000) {
    formatted = `$${(absAmount / 1000000).toFixed(1)}M`
  } else if (absAmount >= 1000) {
    formatted = `$${Math.round(absAmount / 1000)}K`
  } else {
    formatted = `$${Math.round(absAmount)}`
  }
  
  return isNegative ? `-${formatted}` : formatted
}

function formatNumber(num: number): string {
  return num.toLocaleString()
}

export function PivotAnalysis({ data, insight }: PivotAnalysisProps) {
  // Aggregate data for Top 10 Suppliers
  const topSuppliers = useMemo(() => {
    const supplierMap = new Map<string, { spend: number, count: number }>()
    
    data.forEach(row => {
      const supplier = row.supplier || row.SUPPLIER || row.vendor || row.VENDOR || 'Unknown'
      const spend = parseCurrency(row.spend || row.SPEND || row.amount || row.AMOUNT || row.total_spend || row.TOTAL_SPEND || 0)
      
      if (!supplierMap.has(supplier)) {
        supplierMap.set(supplier, { spend: 0, count: 0 })
      }
      
      const current = supplierMap.get(supplier)!
      current.spend += spend
      current.count += 1
    })
    
    const total = Array.from(supplierMap.values()).reduce((sum, item) => sum + item.spend, 0)
    
    return Array.from(supplierMap.entries())
      .map(([label, { spend, count }]) => ({
        label,
        value: spend,
        percentage: total > 0 ? (spend / total) * 100 : 0,
        count
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10)
  }, [data])

  // Aggregate data for HFM Entity
  const entitySpend = useMemo(() => {
    const entityMap = new Map<string, { spend: number, count: number }>()
    
    data.forEach(row => {
      const entity = row.hfm_entity || row.HFM_ENTITY || row.entity || row.ENTITY || 'Unknown'
      const spend = parseCurrency(row.spend || row.SPEND || row.amount || row.AMOUNT || row.total_spend || row.TOTAL_SPEND || 0)
      
      if (!entityMap.has(entity)) {
        entityMap.set(entity, { spend: 0, count: 0 })
      }
      
      const current = entityMap.get(entity)!
      current.spend += spend
      current.count += 1
    })
    
    const total = Array.from(entityMap.values()).reduce((sum, item) => sum + item.spend, 0)
    
    return Array.from(entityMap.entries())
      .map(([label, { spend, count }]) => ({
        label,
        value: spend,
        percentage: total > 0 ? (spend / total) * 100 : 0,
        count
      }))
      .sort((a, b) => b.value - a.value)
  }, [data])

  // Aggregate data for Cost Group
  const costGroupSpend = useMemo(() => {
    const costGroupMap = new Map<string, { spend: number, count: number }>()
    
    data.forEach(row => {
      const costGroup = row.hfm_cost_group || row.HFM_COST_GROUP || row.cost_group || row.COST_GROUP || row.category || row.CATEGORY || 'Unknown'
      const spend = parseCurrency(row.spend || row.SPEND || row.amount || row.AMOUNT || row.total_spend || row.TOTAL_SPEND || 0)
      
      if (!costGroupMap.has(costGroup)) {
        costGroupMap.set(costGroup, { spend: 0, count: 0 })
      }
      
      const current = costGroupMap.get(costGroup)!
      current.spend += spend
      current.count += 1
    })
    
    const total = Array.from(costGroupMap.values()).reduce((sum, item) => sum + item.spend, 0)
    
    return Array.from(costGroupMap.entries())
      .map(([label, { spend, count }]) => ({
        label,
        value: spend,
        percentage: total > 0 ? (spend / total) * 100 : 0,
        count
      }))
      .sort((a, b) => b.value - a.value)
  }, [data])

  // Aggregate data for Monthly Trend
  const monthlyTrend = useMemo(() => {
    const monthMap = new Map<string, { spend: number, count: number }>()
    
    data.forEach(row => {
      const dateStr = row.transaction_date || row.TRANSACTION_DATE || row.invoice_date || row.INVOICE_DATE || row.date || row.DATE
      const spend = parseCurrency(row.spend || row.SPEND || row.amount || row.AMOUNT || row.total_spend || row.TOTAL_SPEND || 0)
      
      if (dateStr) {
        try {
          const date = new Date(dateStr)
          const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
          
          if (!monthMap.has(yearMonth)) {
            monthMap.set(yearMonth, { spend: 0, count: 0 })
          }
          
          const current = monthMap.get(yearMonth)!
          current.spend += spend
          current.count += 1
        } catch (e) {
          // Skip invalid dates
        }
      }
    })
    
    const total = Array.from(monthMap.values()).reduce((sum, item) => sum + item.spend, 0)
    
    return Array.from(monthMap.entries())
      .map(([label, { spend, count }]) => ({
        label,
        value: spend,
        percentage: total > 0 ? (spend / total) * 100 : 0,
        count
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [data])

  const renderPivotCard = (
    title: string,
    description: string,
    icon: React.ReactNode,
    pivotData: PivotData[],
    emptyMessage: string
  ) => {
    if (pivotData.length === 0) {
      return (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {icon}
              {title}
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-500 text-center py-8">{emptyMessage}</p>
          </CardContent>
        </Card>
      )
    }

    const total = pivotData.reduce((sum, item) => sum + item.value, 0)

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {icon}
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Bar Chart */}
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pivotData} margin={{ top: 5, right: 30, left: 20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis 
                  dataKey="label" 
                  angle={-45}
                  textAnchor="end"
                  height={100}
                  tick={{ fontSize: 11 }}
                />
                <YAxis 
                  tickFormatter={(value) => formatCurrency(value)}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip 
                  formatter={(value: number) => [formatCurrency(value), 'Spend']}
                  labelStyle={{ fontWeight: 'bold' }}
                />
                <Bar dataKey="value" fill="#3b82f6">
                  {pivotData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Baseline Linkage Explanation */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-4 mb-4">
            <h4 className="text-sm font-semibold text-blue-900 mb-2 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Baseline Connection
            </h4>
            <p className="text-sm text-blue-800">
              <span className="font-bold">{formatCurrency(total)}</span> represents the total spend in this dimension. 
              This data contributes to the insight's baseline of <span className="font-bold">{formatCurrency(Number(insight.annualized_baseline) || 0)}</span> through 
              {title.includes('Supplier') ? ' supplier-level aggregation' : 
               title.includes('Entity') ? ' entity-level rollup' :
               title.includes('Cost Group') ? ' cost group categorization' : ' temporal aggregation'}.
            </p>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-300 bg-slate-50">
                  <th className="text-left py-2 px-3 text-slate-700 font-semibold">Name</th>
                  <th className="text-right py-2 px-3 text-slate-700 font-semibold">Spend</th>
                  <th className="text-right py-2 px-3 text-slate-700 font-semibold">% of Total</th>
                  <th className="text-right py-2 px-3 text-slate-700 font-semibold">Transactions</th>
                </tr>
              </thead>
              <tbody>
                {pivotData.map((item, idx) => (
                  <tr key={idx} className="border-b border-slate-200 hover:bg-slate-50">
                    <td className="py-2 px-3 text-slate-900">{item.label}</td>
                    <td className="py-2 px-3 text-right font-semibold text-slate-900">
                      {formatCurrency(item.value)}
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {Math.round(item.percentage)}%
                    </td>
                    <td className="py-2 px-3 text-right text-slate-700">
                      {formatNumber(item.count)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-blue-600 bg-blue-100">
                  <td className="py-3 px-3 text-blue-900 font-bold text-base">TOTAL</td>
                  <td className="py-3 px-3 text-right text-blue-900 font-bold text-base">
                    {formatCurrency(total)}
                  </td>
                  <td className="py-3 px-3 text-right text-blue-900 font-bold text-base">100%</td>
                  <td className="py-3 px-3 text-right text-blue-900 font-bold text-base">
                    {formatNumber(pivotData.reduce((sum, item) => sum + item.count, 0))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (data.length === 0) {
    return null
  }

  return (
    <div className="space-y-6 mt-8">
      <div className="flex items-center gap-3 mb-4">
        <BarChart3 className="h-6 w-6 text-blue-600" />
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Pivot Analysis</h2>
          <p className="text-sm text-slate-600">
            Aggregated breakdowns of spend data filtered by insight criteria
          </p>
        </div>
      </div>

      <div className="grid gap-6">
        {renderPivotCard(
          'Top 10 Suppliers by Spend',
          'Largest suppliers by total spend amount',
          <Package className="h-5 w-5 text-blue-600" />,
          topSuppliers,
          'No supplier data available in the filtered transactions'
        )}

        {renderPivotCard(
          'Spend by HFM Entity',
          'Total spend grouped by financial entity',
          <Building2 className="h-5 w-5 text-purple-600" />,
          entitySpend,
          'No HFM entity data available in the filtered transactions'
        )}

        {renderPivotCard(
          'Spend by Cost Group',
          'Total spend grouped by cost category',
          <TrendingUp className="h-5 w-5 text-cyan-600" />,
          costGroupSpend,
          'No cost group data available in the filtered transactions'
        )}

        {monthlyTrend.length > 0 && renderPivotCard(
          'Monthly Spend Trend',
          'Spend over time by month',
          <Calendar className="h-5 w-5 text-green-600" />,
          monthlyTrend,
          'No date information available in the filtered transactions'
        )}
      </div>
    </div>
  )
}
