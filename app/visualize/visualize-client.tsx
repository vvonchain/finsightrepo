'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Sidebar } from '@/components/ui/sidebar'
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
  AreaChart,
  Area,
} from 'recharts'
import { 
  BarChart3, 
  TrendingUp, 
  PieChart as PieIcon, 
  Calendar,
  Building2,
  Users,
  Package,
  Loader2,
  RefreshCw,
  Download
} from 'lucide-react'

const CHART_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'
]

interface ChartData {
  name: string
  value: number
  [key: string]: any
}

function formatCurrency(val: number): string {
  if (val >= 1000000) return `$${(val / 1000000).toFixed(1)}M`
  if (val >= 1000) return `$${Math.round(val / 1000)}K`
  return `$${val.toFixed(0)}`
}

function formatCurrencyFull(val: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val)
}

export function VisualizeDataClient() {
  const [isLoading, setIsLoading] = useState(true)
  const [selectedYear, setSelectedYear] = useState<string>('all')
  const [selectedEntity, setSelectedEntity] = useState<string>('all')
  
  const [quarterlyData, setQuarterlyData] = useState<ChartData[]>([])
  const [costGroupData, setCostGroupData] = useState<ChartData[]>([])
  const [commodityData, setCommodityData] = useState<ChartData[]>([])
  const [supplierData, setSupplierData] = useState<ChartData[]>([])
  const [entityData, setEntityData] = useState<ChartData[]>([])
  const [yearlyTrendData, setYearlyTrendData] = useState<ChartData[]>([])
  
  const [entities, setEntities] = useState<string[]>([])
  const [years, setYears] = useState<number[]>([])
  
  const fetchDashboardData = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/visualize/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: selectedYear === 'all' ? null : parseInt(selectedYear),
          entity: selectedEntity === 'all' ? null : selectedEntity
        })
      })
      
      if (response.ok) {
        const data = await response.json()
        setQuarterlyData(data.quarterlySpend || [])
        setCostGroupData(data.costGroupBreakdown || [])
        setCommodityData(data.topCommodities || [])
        setSupplierData(data.topSuppliers || [])
        setEntityData(data.entityBreakdown || [])
        setYearlyTrendData(data.yearlyTrend || [])
        setEntities(data.availableEntities || [])
        setYears(data.availableYears || [])
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setIsLoading(false)
    }
  }
  
  useEffect(() => {
    fetchDashboardData()
  }, [selectedYear, selectedEntity])
  
  const CustomTooltip = ({ active, payload, isCurrency = true }: any) => {
    if (!active || !payload || !payload.length) return null
    
    const item = payload[0].payload
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-lg p-3">
        <p className="font-medium text-gray-900 mb-1">{item.name || item.quarter || item.year}</p>
        {payload.map((entry: any, index: number) => (
          <p key={index} style={{ color: entry.color }} className="font-semibold">
            {entry.name}: {isCurrency ? formatCurrencyFull(entry.value) : entry.value.toLocaleString()}
          </p>
        ))}
      </div>
    )
  }
  
  return (
    <Sidebar>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-50 p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Visualize Data</h1>
              <p className="text-gray-600 mt-1">Interactive charts showing spend patterns across time and dimensions</p>
            </div>
            
            <div className="flex items-center gap-3">
              <Select value={selectedYear} onValueChange={setSelectedYear}>
                <SelectTrigger className="w-[140px]">
                  <Calendar className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Years</SelectItem>
                  {years.map(year => (
                    <SelectItem key={year} value={year.toString()}>FY{year}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Select value={selectedEntity} onValueChange={setSelectedEntity}>
                <SelectTrigger className="w-[180px]">
                  <Building2 className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Entity" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Entities</SelectItem>
                  {entities.map(entity => (
                    <SelectItem key={entity} value={entity}>{entity}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Button variant="outline" onClick={fetchDashboardData} disabled={isLoading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>
          
          {isLoading ? (
            <div className="flex items-center justify-center h-96">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
              <span className="ml-3 text-gray-600">Loading visualization data...</span>
            </div>
          ) : (
            <Tabs defaultValue="time" className="space-y-6">
              <TabsList className="grid w-full grid-cols-4 lg:w-[600px]">
                <TabsTrigger value="time" className="gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Time Trends
                </TabsTrigger>
                <TabsTrigger value="breakdown" className="gap-2">
                  <PieIcon className="h-4 w-4" />
                  Breakdowns
                </TabsTrigger>
                <TabsTrigger value="suppliers" className="gap-2">
                  <Users className="h-4 w-4" />
                  Suppliers
                </TabsTrigger>
                <TabsTrigger value="commodities" className="gap-2">
                  <Package className="h-4 w-4" />
                  Commodities
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="time" className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-blue-600" />
                        Quarterly Spend Trend
                      </CardTitle>
                      <CardDescription>
                        Spend patterns across fiscal quarters
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={quarterlyData}>
                          <defs>
                            <linearGradient id="colorSpend" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="quarter" tick={{ fontSize: 12 }} />
                          <YAxis tickFormatter={formatCurrency} tick={{ fontSize: 12 }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Area 
                            type="monotone" 
                            dataKey="value" 
                            stroke="#3b82f6" 
                            strokeWidth={2}
                            fill="url(#colorSpend)" 
                            name="Total Spend"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3 className="h-5 w-5 text-green-600" />
                        Year-over-Year Comparison
                      </CardTitle>
                      <CardDescription>
                        Annual spend comparison across fiscal years
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={yearlyTrendData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                          <YAxis tickFormatter={formatCurrency} tick={{ fontSize: 12 }} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} name="Annual Spend">
                            {yearlyTrendData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
              
              <TabsContent value="breakdown" className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <PieIcon className="h-5 w-5 text-purple-600" />
                        Spend by Cost Group
                      </CardTitle>
                      <CardDescription>
                        Distribution across HFM cost groups
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                          <Pie
                            data={costGroupData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                            outerRadius={100}
                            fill="#8884d8"
                            dataKey="value"
                          >
                            {costGroupData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip content={<CustomTooltip />} />
                        </PieChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Building2 className="h-5 w-5 text-orange-600" />
                        Spend by Entity
                      </CardTitle>
                      <CardDescription>
                        Distribution across HFM entities
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={entityData} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                          <XAxis type="number" tickFormatter={formatCurrency} tick={{ fontSize: 12 }} />
                          <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="value" fill="#f59e0b" radius={[0, 4, 4, 0]} name="Spend">
                            {entityData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
              
              <TabsContent value="suppliers" className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5 text-blue-600" />
                      Top 10 Suppliers by Spend
                    </CardTitle>
                    <CardDescription>
                      Highest spending suppliers for the selected period
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={400}>
                      <BarChart data={supplierData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis type="number" tickFormatter={formatCurrency} tick={{ fontSize: 12 }} />
                        <YAxis 
                          type="category" 
                          dataKey="name" 
                          tick={{ fontSize: 10 }} 
                          width={180}
                          tickFormatter={(value) => value.length > 25 ? value.substring(0, 25) + '...' : value}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="value" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Total Spend">
                          {supplierData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </TabsContent>
              
              <TabsContent value="commodities" className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Package className="h-5 w-5 text-green-600" />
                      Top 10 Commodities by Spend
                    </CardTitle>
                    <CardDescription>
                      Highest spending categories for the selected period
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={400}>
                      <BarChart data={commodityData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis type="number" tickFormatter={formatCurrency} tick={{ fontSize: 12 }} />
                        <YAxis 
                          type="category" 
                          dataKey="name" 
                          tick={{ fontSize: 10 }} 
                          width={200}
                          tickFormatter={(value) => value.length > 30 ? value.substring(0, 30) + '...' : value}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} name="Total Spend">
                          {commodityData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>
    </Sidebar>
  )
}
