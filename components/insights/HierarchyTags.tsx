'use client'

import { Badge } from '@/components/ui/badge'
import { Building2, Layers, Package, Users, Calendar, MapPin, Wallet, Network } from 'lucide-react'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'

interface EntityBreakdown {
  entity: string
  cost_group: string
  records: number
  spend: number
  percentage: number
}

interface HierarchyTagsProps {
  hfmEntities?: string[] | EntityBreakdown[]
  hfmCostGroups?: string[]
  commodities?: string[]
  suppliers?: string[]
  costCenters?: string[]
  accounts?: string[]
  timePeriod?: string
}

export function HierarchyTags({
  hfmEntities = [],
  hfmCostGroups = [],
  commodities = [],
  suppliers = [],
  costCenters = [],
  accounts = [],
  timePeriod = ''
}: HierarchyTagsProps) {
  // Defensive guards: ensure all inputs are arrays (handle JSON strings, null, undefined)
  const rawEntities = Array.isArray(hfmEntities) ? hfmEntities : []
  
  // Check if entities are EntityBreakdown objects or plain strings
  const isEntityBreakdown = rawEntities.length > 0 && typeof rawEntities[0] === 'object' && 'entity' in rawEntities[0]
  const entityBreakdown = isEntityBreakdown ? (rawEntities as EntityBreakdown[]) : null
  const safeEntities: string[] = isEntityBreakdown 
    ? [...new Set((rawEntities as EntityBreakdown[]).map(e => e.entity))]
    : (rawEntities as string[])
  
  const safeCostGroups = Array.isArray(hfmCostGroups) ? hfmCostGroups : []
  const safeCommodities = Array.isArray(commodities) ? commodities : []
  const safeSuppliers = Array.isArray(suppliers) ? suppliers : []
  const safeCostCenters = Array.isArray(costCenters) ? costCenters : []
  const safeAccounts = Array.isArray(accounts) ? accounts : []
  
  return (
    <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg border border-blue-200">
      {/* HFM Entities */}
      {safeEntities.length > 0 && (
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-blue-600" />
          <span className="text-xs font-medium text-gray-600">Entity:</span>
          {entityBreakdown && entityBreakdown.length > 1 ? (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5 cursor-help">
                    <Badge variant="default" className="bg-purple-600 hover:bg-purple-700 text-white text-xs">
                      {entityBreakdown[0].entity}
                    </Badge>
                    <div className="flex items-center gap-0.5 text-purple-600">
                      <Network className="h-3.5 w-3.5" />
                      <span className="text-xs font-medium">+{entityBreakdown.length - 1}</span>
                    </div>
                  </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-sm">
                  <p className="font-semibold mb-2">Multi-Entity Breakdown</p>
                  <div className="space-y-1.5">
                    {entityBreakdown.slice(0, 5).map((e, idx) => (
                      <div key={idx} className="flex justify-between text-xs gap-4">
                        <span className="text-gray-300">{e.entity}</span>
                        <span className="font-medium text-emerald-400">{e.percentage}%</span>
                      </div>
                    ))}
                    {entityBreakdown.length > 5 && (
                      <div className="text-xs text-gray-400">+{entityBreakdown.length - 5} more</div>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <div className="flex gap-1.5">
              {safeEntities.map((entity, idx) => (
                <Badge key={idx} variant="default" className="bg-blue-600 hover:bg-blue-700 text-white text-xs">
                  {entity}
                </Badge>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cost Groups */}
      {safeCostGroups.length > 0 && (
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-purple-600" />
          <span className="text-xs font-medium text-gray-600">Cost Group:</span>
          <div className="flex gap-1.5">
            {safeCostGroups.map((group, idx) => (
              <Badge key={idx} variant="default" className="bg-purple-600 hover:bg-purple-700 text-white text-xs">
                {group}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Commodities */}
      {safeCommodities.length > 0 && (
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-green-600" />
          <span className="text-xs font-medium text-gray-600">Commodities:</span>
          {safeCommodities.length <= 3 ? (
            <div className="flex gap-1.5">
              {safeCommodities.map((commodity, idx) => (
                <Badge key={idx} variant="default" className="bg-green-600 hover:bg-green-700 text-white text-xs">
                  {commodity}
                </Badge>
              ))}
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="default" className="bg-green-600 hover:bg-green-700 text-white text-xs cursor-help">
                    {safeCommodities.length} commodities
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-md">
                  <div className="space-y-1">
                    {safeCommodities.map((commodity, idx) => (
                      <div key={idx} className="text-xs">• {commodity}</div>
                    ))}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}

      {/* Suppliers */}
      {safeSuppliers.length > 0 && (
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-orange-600" />
          <span className="text-xs font-medium text-gray-600">Suppliers:</span>
          {safeSuppliers.length <= 2 ? (
            <div className="flex gap-1.5">
              {safeSuppliers.map((supplier, idx) => (
                <Badge key={idx} variant="default" className="bg-orange-600 hover:bg-orange-700 text-white text-xs">
                  {supplier}
                </Badge>
              ))}
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="default" className="bg-orange-600 hover:bg-orange-700 text-white text-xs cursor-help">
                    {safeSuppliers.length} suppliers
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-md">
                  <div className="space-y-1">
                    {safeSuppliers.slice(0, 10).map((supplier, idx) => (
                      <div key={idx} className="text-xs">• {supplier}</div>
                    ))}
                    {safeSuppliers.length > 10 && (
                      <div className="text-xs text-gray-500">...and {safeSuppliers.length - 10} more</div>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}

      {/* Cost Centers */}
      {safeCostCenters.length > 0 && (
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-indigo-600" />
          <span className="text-xs font-medium text-gray-600">Cost Centers:</span>
          {safeCostCenters.length <= 2 ? (
            <div className="flex gap-1.5">
              {safeCostCenters.map((cc, idx) => (
                <Badge key={idx} variant="default" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs">
                  {cc}
                </Badge>
              ))}
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="default" className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs cursor-help">
                    {safeCostCenters.length} cost centers
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-md">
                  <div className="space-y-1">
                    {safeCostCenters.slice(0, 10).map((cc, idx) => (
                      <div key={idx} className="text-xs">• {cc}</div>
                    ))}
                    {safeCostCenters.length > 10 && (
                      <div className="text-xs text-gray-500">...and {safeCostCenters.length - 10} more</div>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}

      {/* Accounts */}
      {safeAccounts.length > 0 && (
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-teal-600" />
          <span className="text-xs font-medium text-gray-600">Accounts:</span>
          {safeAccounts.length <= 2 ? (
            <div className="flex gap-1.5">
              {safeAccounts.map((account, idx) => (
                <Badge key={idx} variant="default" className="bg-teal-600 hover:bg-teal-700 text-white text-xs">
                  {account}
                </Badge>
              ))}
            </div>
          ) : (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <Badge variant="default" className="bg-teal-600 hover:bg-teal-700 text-white text-xs cursor-help">
                    {safeAccounts.length} accounts
                  </Badge>
                </TooltipTrigger>
                <TooltipContent className="max-w-md">
                  <div className="space-y-1">
                    {safeAccounts.slice(0, 10).map((account, idx) => (
                      <div key={idx} className="text-xs">• {account}</div>
                    ))}
                    {safeAccounts.length > 10 && (
                      <div className="text-xs text-gray-500">...and {safeAccounts.length - 10} more</div>
                    )}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}

      {/* Time Period */}
      {timePeriod && (
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-600" />
          <span className="text-xs font-medium text-gray-600">Period:</span>
          <Badge variant="secondary" className="bg-gray-200 hover:bg-gray-300 text-gray-700 text-xs">
            {timePeriod}
          </Badge>
        </div>
      )}
    </div>
  )
}
