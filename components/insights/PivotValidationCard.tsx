'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, AlertTriangle } from 'lucide-react'
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { formatCurrency } from '@/lib/utils/number-format'
import { PivotChartType } from '@/lib/constants/validation-pivot-map'

export interface PivotData {
  dimension: string
  spend: number
  transactions: number
  percentage: number
}

export interface PivotValidationCardProps {
  title: string
  purpose: string
  data: PivotData[]
  chartType: PivotChartType
  baselineAmount: number
  dimensionLabel?: string
}

const COLORS = [
  '#10b981', // emerald-500
  '#3b82f6', // blue-500
  '#8b5cf6', // violet-500
  '#f59e0b', // amber-500
  '#ef4444', // red-500
  '#06b6d4', // cyan-500
  '#ec4899', // pink-500
  '#84cc16', // lime-500
  '#f97316', // orange-500
  '#6366f1', // indigo-500
]

export function PivotValidationCard({
  title,
  purpose,
  data,
  chartType,
  baselineAmount,
  dimensionLabel = 'Category'
}: PivotValidationCardProps) {
  // Calculate total from pivot data
  const pivotTotal = data.reduce((sum, row) => sum + row.spend, 0)
  const totalTransactions = data.reduce((sum, row) => sum + row.transactions, 0)

  // Validate against baseline
  const discrepancy = Math.abs(pivotTotal - baselineAmount)
  const discrepancyPercent = baselineAmount > 0 ? (discrepancy / baselineAmount) * 100 : 0
  const isValid = discrepancyPercent <= 0.1 // 0.1% tolerance

  // Format data for charts
  const chartData = data.map(row => ({
    name: row.dimension.length > 30 ? row.dimension.substring(0, 27) + '...' : row.dimension,
    fullName: row.dimension,
    value: row.spend,
    spend: row.spend,
    transactions: row.transactions,
    percentage: row.percentage
  }))

  // Render appropriate chart
  const renderChart = () => {
    switch (chartType) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis 
                dataKey="name" 
                angle={-45}
                textAnchor="end"
                height={100}
                fontSize={12}
              />
              <YAxis 
                fontSize={12}
                tickFormatter={(value) => formatCurrency(value)}
              />
              <Tooltip
                formatter={(value: number, name: string) => {
                  if (name === 'value') return formatCurrency(value)
                  return value
                }}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '6px' }}
              />
              <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis 
                dataKey="name" 
                fontSize={12}
              />
              <YAxis 
                fontSize={12}
                tickFormatter={(value) => formatCurrency(value)}
              />
              <Tooltip
                formatter={(value: number) => formatCurrency(value)}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '6px' }}
              />
              <Line 
                type="monotone" 
                dataKey="value" 
                stroke="#10b981" 
                strokeWidth={2}
                dot={{ fill: '#10b981', r: 4 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percentage }) => `${name}: ${percentage.toFixed(1)}%`}
                outerRadius={100}
                fill="#8884d8"
                dataKey="value"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => formatCurrency(value)}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '6px' }}
              />
            </PieChart>
          </ResponsiveContainer>
        )

      case 'matrix':
        // For matrix, use bar chart with grouped data
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis 
                dataKey="name" 
                angle={-45}
                textAnchor="end"
                height={100}
                fontSize={12}
              />
              <YAxis 
                fontSize={12}
                tickFormatter={(value) => formatCurrency(value)}
              />
              <Tooltip
                formatter={(value: number) => formatCurrency(value)}
                contentStyle={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '6px' }}
              />
              <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )

      default:
        return null
    }
  }

  return (
    <Card className="border-gray-200">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg font-semibold text-gray-900 mb-1">
              {title}
            </CardTitle>
            <CardDescription className="text-sm text-gray-600">
              {purpose}
            </CardDescription>
          </div>
          {isValid ? (
            <Badge variant="default" className="bg-emerald-500 hover:bg-emerald-600 gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Validated
            </Badge>
          ) : (
            <Badge variant="destructive" className="gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              Discrepancy
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Grand Total Display */}
        <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pivot Grand Total</p>
              <p className="text-2xl font-bold text-blue-900">{formatCurrency(pivotTotal)}</p>
              <p className="text-xs text-gray-500 mt-1">{totalTransactions.toLocaleString()} transactions</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-600">Expected Baseline</p>
              <p className="text-2xl font-bold text-gray-900">{formatCurrency(baselineAmount)}</p>
              {isValid ? (
                <Badge className="mt-1 bg-green-100 text-green-800">✓ Matches Baseline</Badge>
              ) : (
                <Badge className="mt-1 bg-yellow-100 text-yellow-800">± {discrepancyPercent.toFixed(2)}%</Badge>
              )}
            </div>
          </div>
        </div>

        {/* Chart Visualization */}
        <div className="bg-gray-50 rounded-lg p-4">
          {renderChart()}
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 px-3 font-semibold text-gray-700">{dimensionLabel}</th>
                <th className="text-right py-2 px-3 font-semibold text-gray-700">Spend</th>
                <th className="text-right py-2 px-3 font-semibold text-gray-700">Transactions</th>
                <th className="text-right py-2 px-3 font-semibold text-gray-700">% of Total</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row, idx) => (
                <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-2 px-3 text-gray-900">{row.dimension}</td>
                  <td className="py-2 px-3 text-right font-medium text-gray-900">
                    {formatCurrency(row.spend)}
                  </td>
                  <td className="py-2 px-3 text-right text-gray-700">
                    {row.transactions.toLocaleString()}
                  </td>
                  <td className="py-2 px-3 text-right text-gray-700">
                    {row.percentage.toFixed(1)}%
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-300 bg-gray-50 font-semibold">
                <td className="py-2 px-3 text-gray-900">Total</td>
                <td className="py-2 px-3 text-right text-gray-900">
                  {formatCurrency(pivotTotal)}
                </td>
                <td className="py-2 px-3 text-right text-gray-900">
                  {totalTransactions.toLocaleString()}
                </td>
                <td className="py-2 px-3 text-right text-gray-900">
                  100.0%
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Validation Status */}
        <div className={`p-3 rounded-lg ${isValid ? 'bg-emerald-50 border border-emerald-200' : 'bg-yellow-50 border border-yellow-200'}`}>
          <div className="flex items-center gap-2">
            {isValid ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span className="text-sm font-medium text-emerald-900">
                  Validated: {formatCurrency(pivotTotal)} matches baseline {formatCurrency(baselineAmount)}
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                <span className="text-sm font-medium text-yellow-900">
                  Discrepancy: {formatCurrency(pivotTotal)} vs baseline {formatCurrency(baselineAmount)} 
                  ({discrepancyPercent > 0 ? '+' : ''}{discrepancyPercent.toFixed(2)}%)
                </span>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
