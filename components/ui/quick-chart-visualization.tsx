'use client'

import React, { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { BarChart3, TrendingUp, PieChart as PieIcon, X } from 'lucide-react'
import { NumberFormatter } from '@/lib/utils/number-format'

interface QuickChartVisualizationProps {
  data: any[]
  onClose?: () => void
}

const CHART_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'
]

type ChartType = 'bar' | 'line' | 'pie'

function formatColumnNameHelper(name: string): string {
  return name
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function QuickChartVisualization({ data, onClose }: QuickChartVisualizationProps) {
  const [chartType, setChartType] = useState<ChartType>('bar')

  const chartConfig = useMemo(() => {
    if (!data || data.length === 0) return null

    const columns = Object.keys(data[0])
    
    const numericCols = columns.filter(col => {
      const sample = data.find(row => row[col] !== null && row[col] !== undefined)
      return sample && typeof sample[col] === 'number'
    })

    const stringCols = columns.filter(col => {
      const sample = data.find(row => row[col] !== null && row[col] !== undefined)
      return sample && typeof sample[col] === 'string'
    })

    const currencyKeywords = ['amount', 'total', 'spend', 'cost', 'price', 'budget', 'reporting_total', 'baan_total', 'coupa_total']
    const amountCols = numericCols.filter(col => 
      currencyKeywords.some(kw => col.toLowerCase().includes(kw))
    )

    const nameCol = stringCols.find(col => 
      col.toLowerCase().includes('supplier') ||
      col.toLowerCase().includes('name') ||
      col.toLowerCase().includes('commodity') ||
      col.toLowerCase().includes('entity') ||
      col.toLowerCase().includes('category') ||
      col.toLowerCase().includes('group')
    ) || stringCols[0] || 'name'

    const valueCol = amountCols[0] || numericCols[0] || 'value'
    
    const isCurrencyCol = currencyKeywords.some(kw => valueCol.toLowerCase().includes(kw))

    const chartData = data.slice(0, 12).map(row => ({
      name: String(row[nameCol] || 'Unknown').substring(0, 20),
      value: parseFloat(row[valueCol]) || 0,
      originalName: String(row[nameCol] || 'Unknown')
    })).filter(item => !isNaN(item.value))

    return {
      data: chartData,
      nameKey: 'name',
      valueKey: 'value',
      title: formatColumnNameHelper(valueCol) + ' by ' + formatColumnNameHelper(nameCol),
      isCurrency: isCurrencyCol
    }
  }, [data])

  if (!chartConfig) return null

  const formatValue = (val: number): string => {
    if (chartConfig.isCurrency) {
      return NumberFormatter.currencyFull(val)
    }
    return val.toLocaleString()
  }

  const formatAxisValue = (val: number): string => {
    if (chartConfig.isCurrency) {
      return NumberFormatter.currency(val)
    }
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`
    if (val >= 1000) return `${Math.round(val / 1000)}K`
    return val.toLocaleString()
  }

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload || !payload.length) return null
    
    const item = payload[0].payload
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3">
        <p className="font-medium text-gray-900">{item.originalName}</p>
        <p className="text-blue-600 font-semibold">
          {formatValue(item.value)}
        </p>
      </div>
    )
  }

  const renderChart = () => {
    switch (chartType) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartConfig.data} margin={{ top: 10, right: 30, left: 60, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="name" 
                angle={-45}
                textAnchor="end"
                interval={0}
                height={60}
                tick={{ fontSize: 11 }}
              />
              <YAxis 
                tickFormatter={formatAxisValue}
                tick={{ fontSize: 11 }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="value" fill="#3b82f6">
                {chartConfig.data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartConfig.data} margin={{ top: 10, right: 30, left: 60, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="name"
                angle={-45}
                textAnchor="end"
                interval={0}
                height={60}
                tick={{ fontSize: 11 }}
              />
              <YAxis 
                tickFormatter={formatAxisValue}
                tick={{ fontSize: 11 }}
              />
              <Tooltip content={<CustomTooltip />} />
              <Line 
                type="monotone" 
                dataKey="value" 
                stroke="#3b82f6" 
                strokeWidth={2}
                dot={{ fill: '#3b82f6', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={chartConfig.data}
                cx="50%"
                cy="50%"
                outerRadius={100}
                dataKey="value"
                label={({ name }) => name}
                labelLine={true}
              >
                {chartConfig.data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        )
    }
  }

  return (
    <Card className="border-blue-200 bg-blue-50/30 mt-4">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            {chartConfig.title}
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="flex gap-1">
              <Button
                variant={chartType === 'bar' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setChartType('bar')}
                className="h-8 px-3"
              >
                <BarChart3 className="h-4 w-4" />
              </Button>
              <Button
                variant={chartType === 'line' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setChartType('line')}
                className="h-8 px-3"
              >
                <TrendingUp className="h-4 w-4" />
              </Button>
              <Button
                variant={chartType === 'pie' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setChartType('pie')}
                className="h-8 px-3"
              >
                <PieIcon className="h-4 w-4" />
              </Button>
            </div>
            {onClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                className="h-8 px-2"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <Badge variant="outline" className="w-fit mt-1 text-xs">
          Showing top {Math.min(12, chartConfig.data.length)} items
        </Badge>
      </CardHeader>
      <CardContent>
        {renderChart()}
      </CardContent>
    </Card>
  )
}
