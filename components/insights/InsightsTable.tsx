'use client'

import React, { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  ColumnDef,
  SortingState,
  ColumnFiltersState,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { GovernanceStatusBadge } from './GovernanceStatusBadge'
import { Insight, EnhancedInsight, GovernanceStatus } from '@/lib/types/insights'
import { ArrowUpDown, X, MessageSquare, Network, Clock, DollarSign, User, Package, FileText, Info, UserPlus, AlertTriangle } from 'lucide-react'
import { cn, cleanInsightTitle } from '@/lib/utils'
import { formatCurrency, formatBaselineCurrency } from '@/lib/utils/format'
import { NumberFormatter } from '@/lib/utils/number-format'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { toast } from 'sonner'

interface InsightsTableProps {
  insights: Insight[]
}

function determineInsightType(insight: Insight): string {
  const title = (insight.title || '').toLowerCase()
  const category = (insight.category || '').toLowerCase()
  
  // Determine insight type based on title keywords
  if (title.includes('payment') || title.includes('discount capture')) return 'Payment Terms'
  if (title.includes('consolidat')) return 'Supplier Consolidation'
  if (title.includes('budget') || title.includes('timing')) return 'Budget Management'
  if (title.includes('technology') || title.includes('stack')) return 'Technology Optimization'
  if (title.includes('partnership') || title.includes('strategic')) return 'Strategic Sourcing'
  if (title.includes('rental') || title.includes('equipment')) return 'Asset Optimization'
  if (title.includes('volume') || title.includes('deal')) return 'Volume Pricing'
  if (title.includes('service')) return 'Service Optimization'
  if (title.includes('professional')) return 'Professional Services'
  if (title.includes('indirect')) return 'Indirect Spend'
  if (title.includes('software') || title.includes('license')) return 'Software Licensing'
  
  // Fallback to category-based
  if (category.includes('efficiency')) return 'Cost Efficiency'
  if (category.includes('consolidation')) return 'Consolidation'
  if (category.includes('optimization')) return 'Spend Optimization'
  
  return 'Cost Reduction'
}

function getSavingsRange(metricType: string): { min: number; max: number } {
  switch(metricType) {
    case 'Payment Terms': return { min: 0.5, max: 1.5 }
    case 'Supplier Consolidation': return { min: 5, max: 15 }
    case 'Budget Management': return { min: 1, max: 2 }
    case 'Strategic Sourcing': return { min: 8, max: 15 }
    case 'Technology Optimization': return { min: 10, max: 20 }
    case 'Volume Pricing': return { min: 3, max: 8 }
    case 'Professional Services': return { min: 8, max: 15 }
    case 'Software Licensing': return { min: 10, max: 20 }
    case 'Asset Optimization': return { min: 5, max: 12 }
    case 'Service Optimization': return { min: 5, max: 12 }
    default: return { min: 5, max: 10 }
  }
}

interface EntityBreakdown {
  entity: string
  cost_group: string
  records: number
  spend: number
  percentage: number
}

function extractMetadata(insight: Insight): EnhancedInsight {
  // Parse hfm_entities - can be array of strings OR array of EntityBreakdown objects
  let parsedHfmEntities: string[] = []
  let entityBreakdown: EntityBreakdown[] = []
  try {
    let rawEntities: any[] = []
    if (typeof insight.hfm_entities === 'string') {
      rawEntities = JSON.parse(insight.hfm_entities)
    } else if (Array.isArray(insight.hfm_entities)) {
      rawEntities = insight.hfm_entities
    }
    
    // Check if it's the new format (array of objects with entity breakdown)
    if (rawEntities.length > 0 && typeof rawEntities[0] === 'object' && rawEntities[0].entity) {
      entityBreakdown = rawEntities as EntityBreakdown[]
      parsedHfmEntities = [...new Set(entityBreakdown.map(e => e.entity))]
    } else if (rawEntities.length > 0 && typeof rawEntities[0] === 'string') {
      parsedHfmEntities = rawEntities as string[]
    }
  } catch (e) {
    console.warn('Failed to parse hfm_entities:', e)
    parsedHfmEntities = []
    entityBreakdown = []
  }

  // Parse filter_metadata if it's a JSON string from DB
  let parsedFilterMetadata: any = {}
  try {
    if (typeof insight.filter_metadata === 'string') {
      parsedFilterMetadata = JSON.parse(insight.filter_metadata)
    } else if (insight.filter_metadata && typeof insight.filter_metadata === 'object') {
      parsedFilterMetadata = insight.filter_metadata
    }
  } catch (e) {
    console.warn('Failed to parse filter_metadata:', e)
    parsedFilterMetadata = {}
  }

  // Parse time_period_years if it's a JSON string from DB
  let parsedTimePeriodYears: number[] = []
  try {
    if (typeof insight.time_period_years === 'string') {
      parsedTimePeriodYears = JSON.parse(insight.time_period_years)
    } else if (Array.isArray(insight.time_period_years)) {
      parsedTimePeriodYears = insight.time_period_years
    }
  } catch (e) {
    console.warn('Failed to parse time_period_years:', e)
    parsedTimePeriodYears = []
  }

  // Parse hfm_cost_groups to handle arrays, JSON strings, and comma-separated strings
  let parsedHfmCostGroups: string[] = []
  const rawCostGroups = insight.hfm_cost_groups
  try {
    if (Array.isArray(rawCostGroups)) {
      // Already an array
      parsedHfmCostGroups = rawCostGroups
    } else if (typeof rawCostGroups === 'string' && rawCostGroups.length > 0) {
      // Try to parse as JSON array first
      try {
        const parsed = JSON.parse(rawCostGroups)
        if (Array.isArray(parsed)) {
          parsedHfmCostGroups = parsed
        } else {
          // Not a valid JSON array, treat as comma-separated string
          parsedHfmCostGroups = rawCostGroups.split(',').map((g: string) => g.trim()).filter((g: string) => g.length > 0)
        }
      } catch {
        // Not valid JSON, treat as comma-separated string
        parsedHfmCostGroups = rawCostGroups.split(',').map((g: string) => g.trim()).filter((g: string) => g.length > 0)
      }
    }
  } catch (e) {
    console.warn('Failed to parse hfm_cost_groups:', e)
    parsedHfmCostGroups = []
  }

  // Parse numeric fields properly
  const annualizedBaseline = insight.annualized_baseline !== null && insight.annualized_baseline !== undefined
    ? parseFloat(insight.annualized_baseline.toString()) 
    : undefined
  
  const filteredTransactionCount = insight.filtered_transaction_count !== null && insight.filtered_transaction_count !== undefined
    ? parseInt(insight.filtered_transaction_count.toString(), 10)
    : undefined

  // Extract commodities and suppliers from filter_metadata or direct fields
  let parsedCommodities: string[] = []
  let parsedSuppliers: string[] = []
  
  try {
    if ((insight as any).commodities && Array.isArray((insight as any).commodities)) {
      parsedCommodities = (insight as any).commodities
    } else if (parsedFilterMetadata.commodities && Array.isArray(parsedFilterMetadata.commodities)) {
      parsedCommodities = parsedFilterMetadata.commodities
    }
    
    if ((insight as any).suppliers && Array.isArray((insight as any).suppliers)) {
      parsedSuppliers = (insight as any).suppliers
    } else if (parsedFilterMetadata.suppliers && Array.isArray(parsedFilterMetadata.suppliers)) {
      parsedSuppliers = parsedFilterMetadata.suppliers
    }
  } catch (e) {
    console.warn('Failed to parse commodities/suppliers:', e)
  }

  // Determine if this is a multi-entity insight
  const isMultiEntity = insight.hfm_entity === 'Multiple Entities' || parsedHfmEntities.length > 1

  return {
    ...insight,
    hfmEntity: insight.hfm_entity || '',
    hfmCostGroup: parsedHfmCostGroups,
    costCenter: '',
    commodity: '',
    supplier: '',
    commodities: parsedCommodities,
    suppliers: parsedSuppliers,
    temporalPeriod: '',
    metricType: determineInsightType(insight),
    hfm_entities: parsedHfmEntities,
    entity_breakdown: entityBreakdown,
    is_multi_entity: isMultiEntity,
    is_cross_functional: insight.is_cross_functional || false,
    baseline_time_period: insight.baseline_time_period || '',
    time_period_years: parsedTimePeriodYears,
    use_average_baseline: insight.use_average_baseline || false,
    filter_metadata: parsedFilterMetadata,
    baseline_source: insight.baseline_source || '',
    filtered_transaction_count: filteredTransactionCount,
    annualized_baseline: annualizedBaseline,
    baseline_calculation_date: insight.baseline_calculation_date || '',
  }
}

export function InsightsTable({ insights }: InsightsTableProps) {
  const router = useRouter()
  const [sorting, setSorting] = useState<SortingState>([{
    id: 'id',
    desc: false // Sort by ID ascending (1, 2, 3...)
  }])
  const [globalFilter, setGlobalFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [entityFilter, setEntityFilter] = useState<string>('all')
  const [costGroupFilter, setCostGroupFilter] = useState<string>('all')
  const [insightTypeFilter, setInsightTypeFilter] = useState<string>('all')
  const [impactFilter, setImpactFilter] = useState<string>('all')
  const [crossFunctionalFilter, setCrossFunctionalFilter] = useState<string>('all')
  const [baselineSourceFilter, setBaselineSourceFilter] = useState<string>('all')
  
  // Assignment dialog state
  const [showAssignmentDialog, setShowAssignmentDialog] = useState(false)
  const [selectedInsightForAssignment, setSelectedInsightForAssignment] = useState<Insight | null>(null)
  const [assignmentName, setAssignmentName] = useState('')
  const [isAssigning, setIsAssigning] = useState(false)

  const enhancedInsights = useMemo(() => {
    return insights.map(extractMetadata)
  }, [insights])

  const uniqueStatuses = useMemo(() => {
    const statuses: string[] = []
    enhancedInsights.forEach(i => {
      const status = i.review_status || 'draft'
      if (status) {
        statuses.push(status)
      }
    })
    return Array.from(new Set(statuses)).sort()
  }, [enhancedInsights])

  const uniqueEntities = useMemo(() => {
    const entities: string[] = []
    enhancedInsights.forEach(i => {
      if (i.hfm_entities && Array.isArray(i.hfm_entities)) {
        // Handle both string[] and EntityBreakdown[] formats
        i.hfm_entities.forEach(e => {
          if (typeof e === 'string') {
            entities.push(e)
          } else if (e && typeof e === 'object' && 'entity' in e) {
            entities.push((e as EntityBreakdown).entity)
          }
        })
      } else if (i.hfmEntity && i.hfmEntity !== 'Multiple Entities') {
        entities.push(i.hfmEntity)
      }
    })
    return Array.from(new Set(entities)).sort()
  }, [enhancedInsights])

  const uniqueBaselineSources = useMemo(() => {
    const sources: string[] = []
    enhancedInsights.forEach(i => {
      if (i.baseline_source) {
        sources.push(i.baseline_source)
      }
    })
    return Array.from(new Set(sources)).sort()
  }, [enhancedInsights])

  const uniqueCostGroups = useMemo(() => {
    const costGroups: string[] = []
    enhancedInsights.forEach(i => {
      if (Array.isArray(i.hfmCostGroup) && i.hfmCostGroup.length > 0) {
        costGroups.push(...i.hfmCostGroup)
      }
    })
    return Array.from(new Set(costGroups)).sort()
  }, [enhancedInsights])

  const uniqueInsightTypes = useMemo(() => {
    const types: string[] = []
    enhancedInsights.forEach(i => {
      if (i.metricType) {
        types.push(i.metricType)
      }
    })
    return Array.from(new Set(types)).sort()
  }, [enhancedInsights])

  const filteredData = useMemo(() => {
    return enhancedInsights.filter(insight => {
      const reviewStatus = insight.review_status || 'draft'
      const matchesStatus = statusFilter === 'all' || reviewStatus === statusFilter
      
      const matchesEntity = entityFilter === 'all' || 
        (insight.hfm_entities && Array.isArray(insight.hfm_entities) && insight.hfm_entities.some(e => 
          typeof e === 'string' ? e === entityFilter : (e as EntityBreakdown).entity === entityFilter
        )) ||
        insight.hfmEntity === entityFilter
      
      const matchesCostGroup = costGroupFilter === 'all' || 
        (Array.isArray(insight.hfmCostGroup) && insight.hfmCostGroup.includes(costGroupFilter))
      
      const matchesInsightType = insightTypeFilter === 'all' || insight.metricType === insightTypeFilter
      
      const matchesCrossFunctional = crossFunctionalFilter === 'all' || 
        (crossFunctionalFilter === 'cross_functional' && insight.is_cross_functional === true)
      
      const matchesBaselineSource = baselineSourceFilter === 'all' || 
        insight.baseline_source === baselineSourceFilter
      
      // Impact filter based on midpoint (accurate Impact value)
      let matchesImpact = true
      if (impactFilter !== 'all') {
        const savingsLower = parseFloat(insight.savings_lower_bound?.toString() || '0')
        const savingsUpper = parseFloat(insight.savings_upper_bound?.toString() || '0')
        const savings = parseFloat(insight.savings_amount?.toString() || '0')
        const midpoint = savingsLower > 0 && savingsUpper > 0 ? (savingsLower + savingsUpper) / 2 : savings
        
        if (impactFilter === 'high' && midpoint < 500000) matchesImpact = false
        if (impactFilter === 'medium' && (midpoint < 100000 || midpoint >= 500000)) matchesImpact = false
        if (impactFilter === 'low' && midpoint >= 100000) matchesImpact = false
      }
      
      const searchableText = [
        insight.title,
        insight.hfm_entity,
      ].join(' ').toLowerCase()
      const matchesSearch = globalFilter === '' || searchableText.includes(globalFilter.toLowerCase())

      return matchesStatus && matchesEntity && matchesCostGroup && matchesInsightType && matchesImpact && matchesSearch && matchesCrossFunctional && matchesBaselineSource
    })
  }, [enhancedInsights, statusFilter, entityFilter, costGroupFilter, insightTypeFilter, impactFilter, globalFilter, crossFunctionalFilter, baselineSourceFilter])

  const columns: ColumnDef<EnhancedInsight>[] = [
    {
      accessorKey: 'id',
      header: 'ID',
      cell: ({ row }) => (
        <div className="text-sm font-mono text-gray-600">
          #{row.original.id}
        </div>
      ),
      size: 80,
    },
    {
      accessorKey: 'title',
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="h-8 px-2 -ml-2 font-semibold"
        >
          Insight Title
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => (
        <div className="max-w-lg flex items-center gap-2">
          <Link href={`/insights/${row.original.id}`}>
            <span className="font-medium text-base text-blue-600 hover:text-blue-800 hover:underline cursor-pointer whitespace-normal break-words">
              {cleanInsightTitle(row.original.title)}
            </span>
          </Link>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 w-6 p-0 hover:bg-emerald-50"
                  onClick={(e) => {
                    e.stopPropagation()
                    const insightId = typeof row.original.id === 'string' ? parseInt(row.original.id) : row.original.id
                    router.push(`/chat?insightId=${insightId}&persona=insight`)
                  }}
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-600" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>Open Deep Dive Analysis</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      ),
      size: 350,
    },
    {
      accessorKey: 'hfmEntity',
      header: () => (
        <TooltipProvider>
          <div className="flex items-center gap-1">
            <span>HFM Entity</span>
            <Tooltip>
              <TooltipTrigger>
                <Info className="h-3.5 w-3.5 text-gray-400" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Financial entity or entities from HFM</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      ),
      cell: ({ row }) => {
        const isMultiEntity = (row.original as any).is_multi_entity
        const entityBreakdown = (row.original as any).entity_breakdown as EntityBreakdown[] | undefined
        // Extract entity names as strings from either format
        let entities: string[] = []
        if (row.original.hfm_entities && Array.isArray(row.original.hfm_entities) && row.original.hfm_entities.length > 0) {
          entities = row.original.hfm_entities.map(e => 
            typeof e === 'string' ? e : (e as EntityBreakdown).entity
          )
        } else if (row.original.hfmEntity && row.original.hfmEntity !== 'Multiple Entities') {
          entities = [row.original.hfmEntity]
        }
        const primaryEntity = (row.original as any).filter_metadata?.primary_entity
        const isCrossFunctional = row.original.is_cross_functional
        
        // Multi-entity display with breakdown tooltip
        if (isMultiEntity && entityBreakdown && entityBreakdown.length > 0) {
          return (
            <div className="flex items-center gap-1.5">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="flex items-center gap-1.5 cursor-help">
                      <Badge variant="secondary" className="text-xs bg-purple-50 text-purple-700 border-purple-200">
                        {primaryEntity || entityBreakdown[0].entity}
                      </Badge>
                      <div className="flex items-center gap-0.5 text-purple-600">
                        <Network className="h-4 w-4" />
                        <span className="text-xs font-medium">+{entityBreakdown.length - 1}</span>
                      </div>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm">
                    <p className="font-semibold mb-2">Multi-Entity Breakdown</p>
                    <div className="space-y-1.5">
                      {entityBreakdown.slice(0, 5).map((e, idx) => (
                        <div key={idx} className="flex justify-between text-xs gap-4">
                          <span className="text-gray-600">{e.entity}</span>
                          <span className="font-medium text-emerald-600">{e.percentage}%</span>
                        </div>
                      ))}
                      {entityBreakdown.length > 5 && (
                        <div className="text-xs text-gray-400">+{entityBreakdown.length - 5} more entities</div>
                      )}
                    </div>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          )
        }
        
        // Single entity or legacy format display
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            {entities.length > 0 ? (
              <>
                {entities.slice(0, 2).map((entity, idx) => (
                  <Badge key={idx} variant="secondary" className="text-xs">
                    {entity}
                  </Badge>
                ))}
                {entities.length > 2 && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger>
                        <Badge variant="outline" className="text-xs">+{entities.length - 2}</Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <div className="space-y-1">
                          {entities.slice(2).map((e, idx) => (
                            <div key={idx} className="text-xs">{e}</div>
                          ))}
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
                {isCrossFunctional && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger>
                        <Network className="h-4 w-4 text-blue-600" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Cross-Functional: Multiple entities or cost groups</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </>
            ) : (
              <span className="text-xs text-gray-400">-</span>
            )}
          </div>
        )
      },
      size: 200,
    },
    {
      accessorKey: 'hfmCostGroup',
      header: () => (
        <TooltipProvider>
          <div className="flex items-center gap-1">
            <span>HFM Cost Groups</span>
            <Tooltip>
              <TooltipTrigger>
                <Info className="h-3.5 w-3.5 text-gray-400" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Cost group(s) from HFM hierarchy</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      ),
      cell: ({ row }) => {
        const costGroups = Array.isArray(row.original.hfmCostGroup) && row.original.hfmCostGroup.length > 0
          ? row.original.hfmCostGroup
          : []
        
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            {costGroups.length > 0 ? (
              costGroups.map((group, idx) => (
                <Badge key={idx} variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">
                  {group}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-gray-400">-</span>
            )}
          </div>
        )
      },
      size: 250,
    },
    {
      accessorKey: 'savings_amount',
      header: ({ column }) => (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="h-8 px-2 -ml-2 font-semibold"
        >
          Impact
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      ),
      cell: ({ row }) => {
        const insight = row.original
        const baseline = parseFloat(insight.annualized_baseline?.toString() || '0')
        const isTruncated = insight.evidence_truncated === true
        const totalRecords = insight.total_records_available
        const recordLimit = insight.evidence_record_limit
        const metricType = determineInsightType(insight)
        const hasBaseline = baseline > 0
        
        // Use actual savings_lower_bound and savings_upper_bound from database
        const savingsLowerBound = insight.savings_lower_bound !== null && insight.savings_lower_bound !== undefined
          ? parseFloat(insight.savings_lower_bound.toString())
          : null
        const savingsUpperBound = insight.savings_upper_bound !== null && insight.savings_upper_bound !== undefined
          ? parseFloat(insight.savings_upper_bound.toString())
          : null
        
        // Calculate 1-yr and 3-yr savings
        const oneYrSavingsLower = savingsLowerBound
        const oneYrSavingsUpper = savingsUpperBound
        const threeYrSavingsLower = savingsLowerBound !== null ? savingsLowerBound * 3 : null
        const threeYrSavingsUpper = savingsUpperBound !== null ? savingsUpperBound * 3 : null
        
        // Format 1-yr and 3-yr savings ranges
        const oneYrRange = (oneYrSavingsLower !== null && oneYrSavingsUpper !== null)
          ? `${NumberFormatter.currency(oneYrSavingsLower)}-${NumberFormatter.currency(oneYrSavingsUpper)}`
          : null
        const threeYrRange = (threeYrSavingsLower !== null && threeYrSavingsUpper !== null)
          ? `${NumberFormatter.currency(threeYrSavingsLower)}-${NumberFormatter.currency(threeYrSavingsUpper)}`
          : null
        
        return (
          <div className="flex items-center gap-2">
            {hasBaseline ? (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="cursor-help">
                      {/* 1-Year Savings */}
                      <div className="text-sm font-semibold text-emerald-600 mb-0.5">
                        <span className="text-slate-500 font-normal">1-yr: </span>
                        {oneYrRange || 'N/A'}
                      </div>
                      {/* 3-Year Savings */}
                      <div className="text-sm font-bold text-emerald-700">
                        <span className="text-slate-500 font-normal">3-yr: </span>
                        {threeYrRange || 'N/A'}
                      </div>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs text-gray-600 mb-1">
                      <strong>1-Year Savings:</strong> {oneYrRange || 'Not available'}
                    </p>
                    <p className="text-xs text-gray-600 mb-1">
                      <strong>3-Year Savings:</strong> {threeYrRange || 'Not available'}
                    </p>
                    <p className="text-xs text-gray-500 mb-1">
                      Baseline: {formatBaselineCurrency(baseline)}
                    </p>
                    <p className="text-xs text-gray-400">
                      Based on {insight.filtered_transaction_count ? insight.filtered_transaction_count.toLocaleString() : 'procurement'} records
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="cursor-help">
                      <div className="text-sm text-slate-400">No baseline</div>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="text-xs text-gray-400">
                      Baseline data unavailable
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            {isTruncated && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Evidence truncated: {totalRecords ? totalRecords.toLocaleString() : 'count unavailable'} total records available</p>
                    {recordLimit && <p>Limit: {recordLimit.toLocaleString()} records</p>}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
        )
      },
      sortingFn: (rowA, rowB) => {
        // Sort by savings_amount directly from database
        const amountA = parseFloat(rowA.original.savings_amount?.toString() || '0')
        const amountB = parseFloat(rowB.original.savings_amount?.toString() || '0')
        
        return amountA - amountB
      },
      size: 240,
    },
    {
      accessorKey: 'metricType',
      header: 'Insight Type',
      cell: ({ row }) => {
        // Use insight_type from database if available, otherwise fall back to calculated metricType
        const insightType = (row.original as any).insight_type || row.original.metricType || 'Cost Reduction'
        
        return (
          <div className="max-w-md">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-blue-100 text-blue-800">
              {insightType}
            </span>
          </div>
        )
      },
      size: 200,
    },
    {
      accessorKey: 'time_period_years',
      header: () => (
        <TooltipProvider>
          <div className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-gray-500" />
            <span>Time Period</span>
            <Tooltip>
              <TooltipTrigger>
                <Info className="h-3.5 w-3.5 text-gray-400" />
              </TooltipTrigger>
              <TooltipContent>
                <p>Fiscal year(s) covered by this insight's baseline</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      ),
      cell: ({ row }) => {
        const timePeriodYears = row.original.time_period_years || []
        const yearsArray = Array.isArray(timePeriodYears) ? timePeriodYears : []
        
        let displayText = 'N/A'
        if (yearsArray.length === 1) {
          displayText = `FY${yearsArray[0]}`
        } else if (yearsArray.length > 1) {
          const sortedYears = [...yearsArray].sort()
          displayText = `FY${sortedYears[0]}-${sortedYears[sortedYears.length - 1]}`
        }
        
        return (
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary" className="text-xs bg-gray-100 text-gray-700 border-gray-200">
              {displayText}
            </Badge>
          </div>
        )
      },
      size: 130,
    },
    {
      id: 'reviewStatus',
      header: 'Status',
      cell: ({ row }) => {
        const status = (row.original.review_status || 'draft') as GovernanceStatus
        return <GovernanceStatusBadge status={status} size="sm" />
      },
      size: 150,
    },
  ]

  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    state: {
      sorting,
    },
  })

  const activeFiltersCount = [
    statusFilter !== 'all' ? 1 : 0,
    entityFilter !== 'all' ? 1 : 0,
    costGroupFilter !== 'all' ? 1 : 0,
    insightTypeFilter !== 'all' ? 1 : 0,
    impactFilter !== 'all' ? 1 : 0,
    crossFunctionalFilter !== 'all' ? 1 : 0,
    baselineSourceFilter !== 'all' ? 1 : 0,
    globalFilter !== '' ? 1 : 0
  ].reduce((a, b) => a + b, 0)

  const clearAllFilters = () => {
    setStatusFilter('all')
    setEntityFilter('all')
    setCostGroupFilter('all')
    setInsightTypeFilter('all')
    setImpactFilter('all')
    setCrossFunctionalFilter('all')
    setBaselineSourceFilter('all')
    setGlobalFilter('')
  }

  // Assignment handler
  const handleAssignInsight = async () => {
    if (!selectedInsightForAssignment || !assignmentName.trim()) {
      toast.error('Please enter a name')
      return
    }

    setIsAssigning(true)

    try {
      const response = await fetch(`/api/insights/${selectedInsightForAssignment.id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignedTo: assignmentName.trim() })
      })

      if (!response.ok) {
        throw new Error('Failed to assign insight')
      }

      toast.success(`Insight assigned to ${assignmentName}`)
      setShowAssignmentDialog(false)
      setSelectedInsightForAssignment(null)
      setAssignmentName('')
      
      // Refresh the page to show updated assignment
      router.refresh()
    } catch (error: any) {
      console.error('Error assigning insight:', error)
      toast.error('Failed to assign insight')
    } finally {
      setIsAssigning(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-lg border p-4 space-y-3">
        {/* Active Filters Tags */}
        {activeFiltersCount > 0 && (
          <div className="flex items-center gap-2 flex-wrap pb-3 border-b">
            <span className="text-xs font-medium text-gray-500">Active Filters ({activeFiltersCount}):</span>
            
            {statusFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-indigo-50 text-indigo-700 border-indigo-200">
                Status: {statusFilter.replace(/_/g, ' ')}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setStatusFilter('all')} />
              </Badge>
            )}

            {entityFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-blue-50 text-blue-700 border-blue-200">
                Entity: {entityFilter}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setEntityFilter('all')} />
              </Badge>
            )}

            {costGroupFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-green-50 text-green-700 border-green-200">
                Cost Group: {costGroupFilter}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setCostGroupFilter('all')} />
              </Badge>
            )}

            {insightTypeFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-amber-50 text-amber-700 border-amber-200">
                Type: {insightTypeFilter}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setInsightTypeFilter('all')} />
              </Badge>
            )}

            {impactFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-rose-50 text-rose-700 border-rose-200">
                Impact: {impactFilter.charAt(0).toUpperCase() + impactFilter.slice(1)}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setImpactFilter('all')} />
              </Badge>
            )}

            {crossFunctionalFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-teal-50 text-teal-700 border-teal-200">
                Cross-Functional Only
                <X className="h-3 w-3 cursor-pointer" onClick={() => setCrossFunctionalFilter('all')} />
              </Badge>
            )}

            {baselineSourceFilter !== 'all' && (
              <Badge variant="outline" className="gap-1.5 bg-cyan-50 text-cyan-700 border-cyan-200">
                Source: {baselineSourceFilter}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setBaselineSourceFilter('all')} />
              </Badge>
            )}

            {globalFilter !== '' && (
              <Badge variant="outline" className="gap-1.5 bg-purple-50 text-purple-700 border-purple-200">
                Search: "{globalFilter}"
                <X className="h-3 w-3 cursor-pointer" onClick={() => setGlobalFilter('')} />
              </Badge>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={clearAllFilters}
              className="h-6 text-xs text-gray-600 hover:text-gray-900"
            >
              Clear All
            </Button>
          </div>
        )}
        
        <div className="flex flex-wrap gap-2 items-center">
          <div className="flex-1 min-w-[250px]">
            <Input
              placeholder="Search insights..."
              value={globalFilter}
              onChange={(e) => setGlobalFilter(e.target.value)}
              className="max-w-md"
            />
          </div>

          <div className="min-w-[160px]">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {uniqueStatuses.map(status => (
                  <SelectItem key={status} value={status}>{(status || '').replace(/_/g, ' ')}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[160px]">
            <Select value={entityFilter} onValueChange={setEntityFilter}>
              <SelectTrigger>
                <SelectValue placeholder="HFM Entity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Entities</SelectItem>
                {uniqueEntities.map(entity => (
                  <SelectItem key={entity} value={entity}>{entity}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[180px]">
            <Select value={costGroupFilter} onValueChange={setCostGroupFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Cost Group" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Cost Groups</SelectItem>
                {uniqueCostGroups.map(group => (
                  <SelectItem key={group} value={group}>{group}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[180px]">
            <Select value={insightTypeFilter} onValueChange={setInsightTypeFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Insight Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {uniqueInsightTypes.map(type => (
                  <SelectItem key={type} value={type}>{type}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[140px]">
            <Select value={impactFilter} onValueChange={setImpactFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Impact" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Impact</SelectItem>
                <SelectItem value="high">High (&gt;$500K)</SelectItem>
                <SelectItem value="medium">Medium ($100K-$500K)</SelectItem>
                <SelectItem value="low">Low (&lt;$100K)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[160px]">
            <Select value={crossFunctionalFilter} onValueChange={setCrossFunctionalFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Cross-Functional" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="cross_functional">Cross-Functional Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[180px]">
            <Select value={baselineSourceFilter} onValueChange={setBaselineSourceFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Baseline Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                {uniqueBaselineSources.map(source => (
                  <SelectItem key={source} value={source}>{source}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-gray-600">
          <div>
            Showing {filteredData.length} of {insights.length} insights
          </div>
        </div>
      </div>

      <ScrollArea className="bg-white rounded-lg border shadow-sm">
        <div className="max-h-[800px] overflow-auto">
          <Table>
            <TableHeader className="bg-gray-50 sticky top-0 z-10">
              {table.getHeaderGroups().map(headerGroup => (
                <TableRow key={headerGroup.id} className="border-b">
                  {headerGroup.headers.map(header => (
                    <TableHead key={header.id} className="h-11 px-4 text-left font-semibold text-gray-700 whitespace-nowrap">
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row, index) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && "selected"}
                    className={cn(
                      'border-b-2 border-gray-300 cursor-pointer hover:bg-blue-50 transition-colors',
                      index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                    )}
                    onClick={() => router.push(`/insights/${row.original.id}`)}
                  >
                    {row.getVisibleCells().map(cell => (
                      <TableCell key={cell.id} className="px-4 py-5 whitespace-nowrap">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-gray-500"
                  >
                    No insights found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </ScrollArea>

      {/* Assignment Dialog */}
      <Dialog open={showAssignmentDialog} onOpenChange={setShowAssignmentDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Insight</DialogTitle>
            <DialogDescription>
              Assign this insight to a team member for analysis or implementation
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">
                Insight
              </label>
              <p className="text-sm text-gray-600">
                {selectedInsightForAssignment?.title}
              </p>
            </div>
            <div className="space-y-2">
              <label htmlFor="assignmentName" className="text-sm font-medium text-gray-700">
                Assign to
              </label>
              <Input
                id="assignmentName"
                placeholder="Enter name (e.g., John Smith)"
                value={assignmentName}
                onChange={(e) => setAssignmentName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleAssignInsight()
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAssignmentDialog(false)}
              disabled={isAssigning}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAssignInsight}
              disabled={isAssigning || !assignmentName.trim()}
            >
              {isAssigning ? 'Assigning...' : 'Assign'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
