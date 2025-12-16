import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Filter } from 'lucide-react'
import { ActiveFilter } from '@/lib/utils/evidence-filter'

interface FilterSummaryCardProps {
  filters: ActiveFilter[]
  transactionCount: number
  totalUnfilteredCount?: number
}

export function FilterSummaryCard({ 
  filters, 
  transactionCount, 
  totalUnfilteredCount 
}: FilterSummaryCardProps) {
  // If no filters are active, show a minimal message or hide
  const hasFilters = filters.length > 0
  
  // Calculate percentage if total is available
  const percentage = totalUnfilteredCount && totalUnfilteredCount > 0
    ? Math.round((transactionCount / totalUnfilteredCount) * 100)
    : null

  // Format numbers with commas
  const formatNumber = (num: number) => num.toLocaleString()

  return (
    <Card className="border-blue-200 bg-blue-50/50 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Filter className="h-5 w-5 text-blue-600" />
          <CardTitle className="text-base font-semibold text-gray-900">
            Evidence Filters Applied
          </CardTitle>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-3">
        {/* Transaction Count Display */}
        <div className="flex items-center gap-2">
          <div className="text-sm text-gray-600">
            {hasFilters ? (
              <>
                <span className="font-semibold text-gray-900">
                  {formatNumber(transactionCount)}
                </span>
                {totalUnfilteredCount && (
                  <>
                    {' '}of{' '}
                    <span className="font-semibold text-gray-900">
                      {formatNumber(totalUnfilteredCount)}
                    </span>
                  </>
                )}
                {' '}transactions
                {percentage !== null && (
                  <span className="ml-1 text-gray-500">
                    ({percentage}%)
                  </span>
                )}
              </>
            ) : (
              <>
                Showing{' '}
                <span className="font-semibold text-gray-900">
                  {formatNumber(transactionCount)}
                </span>
                {' '}transactions (no filters applied)
              </>
            )}
          </div>
        </div>

        {/* Active Filters List */}
        {hasFilters && (
          <div className="flex flex-wrap gap-2">
            {filters.map((filter, index) => {
              // Format the value (handle arrays)
              const valueDisplay = Array.isArray(filter.value)
                ? filter.value.join(', ')
                : filter.value

              return (
                <Badge 
                  key={index} 
                  variant="secondary"
                  className="bg-blue-100 text-blue-800 hover:bg-blue-200 border-blue-300 px-3 py-1"
                >
                  <span className="font-semibold">{filter.displayName}:</span>
                  <span className="ml-1">{valueDisplay}</span>
                </Badge>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
