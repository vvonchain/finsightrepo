'use client'

import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { BarChart3, TrendingUp, PieChart as PieIcon, Activity, ChevronDown, ChevronUp, ToggleLeft, Hash } from 'lucide-react'
import { ChartArtifact as ChartArtifactType } from '@/lib/types/streaming-events'
import { detectVisualizationIntent, getChartTypeLabel, type ChartType } from '@/lib/utils/visualization-intent'

interface ChartArtifactProps {
  artifact: ChartArtifactType
  metadata?: {
    generated_at: string
    confidence?: number
  }
  queryContext?: string
}

const DEFAULT_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#84cc16',
]

const ChartIcon = ({ type }: { type: string }) => {
  switch (type) {
    case 'bar':
      return <BarChart3 className="h-5 w-5 text-blue-600" />
    case 'line':
      return <TrendingUp className="h-5 w-5 text-green-600" />
    case 'pie':
      return <PieIcon className="h-5 w-5 text-purple-600" />
    case 'area':
      return <Activity className="h-5 w-5 text-orange-600" />
    default:
      return <BarChart3 className="h-5 w-5 text-blue-600" />
  }
}

export function ChartArtifact({ artifact, metadata, queryContext }: ChartArtifactProps) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const colors = artifact.config.colors || DEFAULT_COLORS
  
  const visualizationIntent = useMemo(() => {
    return detectVisualizationIntent(artifact.data, artifact.config, queryContext)
  }, [artifact.data, artifact.config, queryContext])
  
  const [selectedChartType, setSelectedChartType] = useState<ChartType | null>(null)
  
  const effectiveChartType = selectedChartType || 
    (artifact.chartType as ChartType) || 
    visualizationIntent.chartType

  const renderChart = () => {
    const commonProps = {
      data: artifact.data,
      margin: { top: 5, right: 30, left: 20, bottom: 5 },
    }

    switch (effectiveChartType) {
      case 'horizontalBar':
        return (
          <ResponsiveContainer width="100%" height={Math.max(300, artifact.data.length * 35)}>
            <BarChart {...commonProps} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" />
              <YAxis 
                dataKey={artifact.config.xAxis || artifact.config.nameKey} 
                type="category" 
                width={150}
                tick={{ fontSize: 12 }}
              />
              <Tooltip />
              <Legend />
              <Bar dataKey={artifact.config.dataKey} fill={colors[0]}>
                {artifact.data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )
        
      case 'bigNumber':
        const value = artifact.data[0]?.[artifact.config.dataKey]
        const formattedValue = typeof value === 'number' 
          ? value >= 1000000 
            ? `$${(value / 1000000).toFixed(1)}M`
            : value >= 1000
              ? `$${(value / 1000).toFixed(0)}K`
              : `$${value.toLocaleString()}`
          : value
        return (
          <div className="flex flex-col items-center justify-center py-8">
            <div className="text-5xl font-bold text-blue-600">{formattedValue}</div>
            <div className="text-sm text-gray-500 mt-2">{artifact.config.title || 'Total'}</div>
          </div>
        )
        
      case 'stackedBar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart {...commonProps}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={artifact.config.xAxis || artifact.config.nameKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey={artifact.config.dataKey} stackId="a" fill={colors[0]} />
              {(artifact.config as any).dataKey2 && (
                <Bar dataKey={(artifact.config as any).dataKey2} stackId="a" fill={colors[1]} />
              )}
            </BarChart>
          </ResponsiveContainer>
        )
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart {...commonProps}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={artifact.config.xAxis || artifact.config.nameKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey={artifact.config.dataKey} fill={colors[0]}>
                {artifact.data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )

      case 'line':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart {...commonProps}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={artifact.config.xAxis || artifact.config.nameKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey={artifact.config.dataKey}
                stroke={colors[0]}
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        )

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={artifact.data}
                dataKey={artifact.config.dataKey}
                nameKey={artifact.config.nameKey}
                cx="50%"
                cy="50%"
                outerRadius={100}
                label
              >
                {artifact.data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )

      case 'area':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart {...commonProps}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={artifact.config.xAxis || artifact.config.nameKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey={artifact.config.dataKey}
                stroke={colors[0]}
                fill={colors[0]}
                fillOpacity={0.6}
              />
            </AreaChart>
          </ResponsiveContainer>
        )

      case 'scatter':
        return (
          <ResponsiveContainer width="100%" height={300}>
            <ScatterChart {...commonProps}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={artifact.config.xAxis} />
              <YAxis dataKey={artifact.config.yAxis} />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} />
              <Legend />
              <Scatter
                name={artifact.config.title || 'Data'}
                data={artifact.data}
                fill={colors[0]}
              />
            </ScatterChart>
          </ResponsiveContainer>
        )

      default:
        return <div className="text-center text-gray-500 py-8">Unsupported chart type</div>
    }
  }

  return (
    <Card className="w-full border-green-200 bg-green-50/50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ChartIcon type={effectiveChartType} />
            <CardTitle className="text-lg">
              {artifact.config.title || getChartTypeLabel(effectiveChartType)}
            </CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {visualizationIntent.alternativeTypes.length > 0 && (
              <div className="flex items-center gap-1">
                {visualizationIntent.alternativeTypes.slice(0, 2).map((altType) => (
                  <Button
                    key={altType}
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedChartType(altType)}
                    className={`h-7 px-2 text-xs ${selectedChartType === altType ? 'bg-blue-100 text-blue-700' : ''}`}
                    title={`Switch to ${getChartTypeLabel(altType)}`}
                  >
                    <ChartIcon type={altType} />
                  </Button>
                ))}
              </div>
            )}
            {metadata?.confidence && (
              <Badge variant="outline" className="bg-white">
                {Math.round(metadata.confidence * 100)}%
              </Badge>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="h-7 w-7 p-0"
            >
              {isCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        {artifact.config.subtitle && !isCollapsed && (
          <p className="text-sm text-gray-600 mt-1">{artifact.config.subtitle}</p>
        )}
        {!isCollapsed && visualizationIntent.reason && (
          <p className="text-xs text-gray-400 mt-1 italic">{visualizationIntent.reason}</p>
        )}
      </CardHeader>
      {!isCollapsed && (
        <CardContent>
          {renderChart()}
        </CardContent>
      )}
    </Card>
  )
}
