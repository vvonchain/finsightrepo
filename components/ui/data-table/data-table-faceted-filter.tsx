"use client"

import * as React from "react"
import { Column } from "@tanstack/react-table"
import { Check, Filter, Search } from "lucide-react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Checkbox } from "@/components/ui/checkbox"

interface FacetOption {
  label: string
  value: string
  count?: number
  icon?: React.ComponentType<{ className?: string }>
}

interface DataTableFacetedFilterProps<TData, TValue> {
  column?: Column<TData, TValue>
  title?: string
  options: FacetOption[]
  selectedValues?: string[]
  onSelectionChange?: (values: string[]) => void
}

export function DataTableFacetedFilter<TData, TValue>({
  column,
  title,
  options,
  selectedValues: externalSelectedValues,
  onSelectionChange,
}: DataTableFacetedFilterProps<TData, TValue>) {
  const [searchTerm, setSearchTerm] = React.useState("")
  const facets = column?.getFacetedUniqueValues()
  
  const internalSelectedValues = column 
    ? new Set(column.getFilterValue() as string[] || [])
    : new Set<string>()
  
  const selectedValues = externalSelectedValues 
    ? new Set(externalSelectedValues) 
    : internalSelectedValues

  const filteredOptions = options.filter(option =>
    option.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
    option.value.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const handleSelect = (value: string) => {
    const newSelectedValues = new Set(selectedValues)
    if (newSelectedValues.has(value)) {
      newSelectedValues.delete(value)
    } else {
      newSelectedValues.add(value)
    }
    
    const filterValues = Array.from(newSelectedValues)
    
    if (onSelectionChange) {
      onSelectionChange(filterValues)
    } else if (column) {
      column.setFilterValue(filterValues.length ? filterValues : undefined)
    }
  }

  const handleClear = () => {
    if (onSelectionChange) {
      onSelectionChange([])
    } else if (column) {
      column.setFilterValue(undefined)
    }
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 border-dashed">
          <Filter className="mr-2 h-4 w-4" />
          {title}
          {selectedValues.size > 0 && (
            <>
              <Separator orientation="vertical" className="mx-2 h-4" />
              <Badge
                variant="secondary"
                className="rounded-sm px-1 font-normal lg:hidden"
              >
                {selectedValues.size}
              </Badge>
              <div className="hidden space-x-1 lg:flex">
                {selectedValues.size > 2 ? (
                  <Badge
                    variant="secondary"
                    className="rounded-sm px-1 font-normal"
                  >
                    {selectedValues.size} selected
                  </Badge>
                ) : (
                  options
                    .filter((option) => selectedValues.has(option.value))
                    .map((option) => (
                      <Badge
                        variant="secondary"
                        key={option.value}
                        className="rounded-sm px-1 font-normal"
                      >
                        {option.label}
                      </Badge>
                    ))
                )}
              </div>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[240px] p-0" align="start">
        <div className="p-2 border-b">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={`Search ${title?.toLowerCase() || 'options'}...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 pl-8"
            />
          </div>
        </div>
        <ScrollArea className="h-64">
          <div className="p-2 space-y-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => {
                const isSelected = selectedValues.has(option.value)
                const count = option.count ?? facets?.get(option.value)
                
                return (
                  <div
                    key={option.value}
                    className={cn(
                      "flex items-center space-x-2 py-1.5 px-2 rounded-md cursor-pointer transition-colors",
                      isSelected ? "bg-accent" : "hover:bg-muted"
                    )}
                    onClick={() => handleSelect(option.value)}
                  >
                    <Checkbox checked={isSelected} className="pointer-events-none" />
                    {option.icon && (
                      <option.icon className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="flex-1 text-sm truncate">{option.label}</span>
                    {count !== undefined && (
                      <span className="text-xs text-muted-foreground font-mono">
                        {count.toLocaleString()}
                      </span>
                    )}
                  </div>
                )
              })
            ) : (
              <div className="text-center text-muted-foreground py-6 text-sm">
                No results found
              </div>
            )}
          </div>
        </ScrollArea>
        {selectedValues.size > 0 && (
          <div className="p-2 border-t">
            <Button 
              variant="ghost" 
              size="sm" 
              className="w-full h-8"
              onClick={handleClear}
            >
              Clear filters
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
