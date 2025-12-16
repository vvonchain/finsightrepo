'use client'

import { useState } from 'react'
import { 
  Database, 
  Table2, 
  Search, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Layers,
  BarChart3,
  Box,
  Settings2,
  Filter,
  MessageSquare
} from 'lucide-react'
import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'

interface TableInfo {
  name: string
  type: string
  column_count: number
  row_count: number
  description: string | null
  columns: Array<{
    column_name: string
    data_type: string
    is_nullable: string
    column_default: string | null
  }>
  category: string
}

interface Connector {
  name: string
  status: string
  lastSync: string
  recordCount: number
  syncFrequency: string
}

interface DataCatalogClientProps {
  tables: TableInfo[]
  connectors: {
    baan: Connector
    coupa: Connector
  }
  error: string | null
}

const categoryConfig: Record<string, { label: string; color: string; icon: any }> = {
  transaction: { label: 'Transaction', color: 'bg-blue-100 text-blue-800 border-blue-200', icon: Table2 },
  dimension: { label: 'Dimension', color: 'bg-purple-100 text-purple-800 border-purple-200', icon: Layers },
  fact: { label: 'Fact', color: 'bg-green-100 text-green-800 border-green-200', icon: BarChart3 },
  summary: { label: 'Summary', color: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: BarChart3 },
  materialized_view: { label: 'Materialized View', color: 'bg-cyan-100 text-cyan-800 border-cyan-200', icon: Layers },
  analytics: { label: 'Analytics', color: 'bg-amber-100 text-amber-800 border-amber-200', icon: BarChart3 },
  application: { label: 'Application', color: 'bg-gray-100 text-gray-800 border-gray-200', icon: Box },
  system: { label: 'System', color: 'bg-gray-100 text-gray-600 border-gray-200', icon: Settings2 }
}

export default function DataCatalogClient({ tables, connectors, error }: DataCatalogClientProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [expandedTable, setExpandedTable] = useState<string | null>(null)

  if (error) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Connection Error</h2>
          <p className="text-gray-600">{error}</p>
        </div>
      </div>
    )
  }

  const allowedCategories = ['transaction', 'summary', 'materialized_view', 'fact', 'dimension']
  
  const filteredTables = tables.filter(table => {
    if (!allowedCategories.includes(table.category)) return false
    const matchesSearch = table.name.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesCategory = categoryFilter === 'all' || table.category === categoryFilter
    return matchesSearch && matchesCategory
  })

  const categories = [...new Set(tables.map(t => t.category))].filter(cat => allowedCategories.includes(cat))
  const totalRows = tables.reduce((sum, t) => sum + t.row_count, 0)

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Database className="w-6 h-6 text-blue-600" />
            Data Catalog
          </h1>
          <p className="text-gray-600 mt-1">Table metadata and data connector settings</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-sm">
            {tables.length} Tables
          </Badge>
          <Badge variant="outline" className="text-sm">
            {totalRows.toLocaleString()} Total Rows
          </Badge>
        </div>
      </div>

      <Tabs defaultValue="tables" className="space-y-4">
        <TabsList>
          <TabsTrigger value="tables">Tables</TabsTrigger>
          <TabsTrigger value="connectors">Data Connectors</TabsTrigger>
        </TabsList>

        <TabsContent value="tables" className="space-y-4">
          <div className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search tables..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-[180px]">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map(cat => (
                  <SelectItem key={cat} value={cat}>
                    {categoryConfig[cat]?.label || cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ScrollArea className="h-[600px]">
            <div className="space-y-2">
              {filteredTables.map((table) => {
                const config = categoryConfig[table.category] || categoryConfig.system
                const isExpanded = expandedTable === table.name
                const Icon = config.icon
                
                return (
                  <div key={table.name} className="border rounded-lg bg-white">
                    <button
                      onClick={() => setExpandedTable(isExpanded ? null : table.name)}
                      className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4 text-gray-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-gray-400" />
                        )}
                        <Icon className="w-4 h-4 text-gray-500" />
                        <span className="font-mono text-sm font-medium">{table.name}</span>
                        <Badge variant="outline" className={`text-xs ${config.color}`}>
                          {config.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span>{table.column_count} cols</span>
                        <span>{table.row_count.toLocaleString()} rows</span>
                      </div>
                    </button>
                    
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-0 border-t bg-gray-50">
                        <div className="mt-3">
                          <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Columns (first 10)</h4>
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                            {table.columns.map((col) => (
                              <div key={col.column_name} className="text-xs bg-white p-2 rounded border">
                                <span className="font-mono font-medium text-gray-900">{col.column_name}</span>
                                <span className="text-gray-400 ml-2">{col.data_type}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </ScrollArea>

          {filteredTables.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              No tables found matching your search
            </div>
          )}
        </TabsContent>

        <TabsContent value="connectors" className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Database className="w-5 h-5 text-blue-600" />
                    {connectors.baan.name}
                  </CardTitle>
                  <Badge className="bg-green-100 text-green-800 border-green-200">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                </div>
                <CardDescription>Enterprise Resource Planning system for manufacturing</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">Records</span>
                    <p className="font-semibold">{connectors.baan.recordCount.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Sync Frequency</span>
                    <p className="font-semibold">{connectors.baan.syncFrequency}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-gray-500">Last Sync</span>
                    <p className="font-semibold">{new Date(connectors.baan.lastSync).toLocaleString()}</p>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <Button variant="outline" size="sm" className="w-full gap-2" disabled>
                    <RefreshCw className="w-4 h-4" />
                    Manual Sync
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Database className="w-5 h-5 text-green-600" />
                    {connectors.coupa.name}
                  </CardTitle>
                  <Badge className="bg-green-100 text-green-800 border-green-200">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Connected
                  </Badge>
                </div>
                <CardDescription>Procure-to-Pay platform with HFM hierarchy</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">Records</span>
                    <p className="font-semibold">{connectors.coupa.recordCount.toLocaleString()}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Sync Frequency</span>
                    <p className="font-semibold">{connectors.coupa.syncFrequency}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-gray-500">Last Sync</span>
                    <p className="font-semibold">{new Date(connectors.coupa.lastSync).toLocaleString()}</p>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <Button variant="outline" size="sm" className="w-full gap-2" disabled>
                    <RefreshCw className="w-4 h-4" />
                    Manual Sync
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Data Ingestion Summary</CardTitle>
              <CardDescription>Overview of data sources and integration status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div className="p-4 bg-blue-50 rounded-lg">
                    <div className="text-2xl font-bold text-blue-600">
                      {(connectors.baan.recordCount + connectors.coupa.recordCount).toLocaleString()}
                    </div>
                    <div className="text-sm text-gray-600">Total Records</div>
                  </div>
                  <div className="p-4 bg-green-50 rounded-lg">
                    <div className="text-2xl font-bold text-green-600">2</div>
                    <div className="text-sm text-gray-600">Active Connectors</div>
                  </div>
                  <div className="p-4 bg-purple-50 rounded-lg">
                    <div className="text-2xl font-bold text-purple-600">$86.6M</div>
                    <div className="text-sm text-gray-600">Transaction Value</div>
                  </div>
                </div>
                <div className="p-4 bg-gray-50 rounded-lg text-sm text-gray-600">
                  Data is automatically synchronized on a daily basis. Manual sync is available for administrators. 
                  Contact support for custom integration requirements.
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Feedback Link */}
      <div className="mt-6 pt-4 border-t border-gray-200">
        <Link 
          href="/feedback" 
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-700"
        >
          <MessageSquare className="w-4 h-4" />
          Send Feedback
        </Link>
      </div>
    </div>
  )
}
