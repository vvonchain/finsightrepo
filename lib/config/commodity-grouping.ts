/**
 * Commodity Grouping Configuration
 * 
 * Maps individual commodity codes to logical category groups for CFO-grade reporting.
 * Used by PivotTableGenerator to create Category Group pivot tables.
 */

export interface CommodityGroup {
  groupName: string
  groupCode: string
  commodities: string[]
  description: string
}

export const COMMODITY_GROUPS: CommodityGroup[] = [
  {
    groupName: "Professional Services",
    groupCode: "PROF_SERVICES",
    commodities: [
      "Professional Services"
    ],
    description: "Consulting, legal, audit, and professional advisory services"
  },
  {
    groupName: "IT Services & Software",
    groupCode: "IT_SERVICES",
    commodities: [
      "IT Consultant Services",
      "Software-as-a-Service",
      "Infrastructure-as-a-Service Subscription Fees",
      "Application Software",
      "IT Hardware, (Product/Custom) - General"
    ],
    description: "Information technology services, software licenses, and cloud infrastructure"
  },
  {
    groupName: "Construction & Facilities",
    groupCode: "CONSTRUCTION",
    commodities: [
      "Construction Spend",
      "Site Infrastructure",
      "HVAC",
      "Landscaping",
      "Site Regulation Management"
    ],
    description: "Construction projects, site development, and facility infrastructure"
  },
  {
    groupName: "Equipment & Maintenance",
    groupCode: "EQUIPMENT",
    commodities: [
      "Material Handling Equipment",
      "Equipment Maintenance and Calibration",
      "Production Equipment and Supplies",
      "Site Equipment Spare Parts",
      "OEM Environmental Control Equipment"
    ],
    description: "Manufacturing equipment, maintenance services, and spare parts"
  },
  {
    groupName: "MRO & Industrial Supplies",
    groupCode: "MRO_SUPPLIES",
    commodities: [
      "MRO Services",
      "Industrial Supplies",
      "Office Supplies",
      "Hand Tools",
      "Hardware/Fasteners",
      "Industrial Gases",
      "Other Consumables and Supplies"
    ],
    description: "Maintenance, repair, operations supplies and industrial consumables"
  },
  {
    groupName: "Janitorial & Security",
    groupCode: "FACILITIES_SERVICES",
    commodities: [
      "Janitorial Services/Supplies",
      "Security",
      "Cafe Services",
      "Waste Management"
    ],
    description: "Facility services including janitorial, security, and waste management"
  },
  {
    groupName: "Manufacturing & Production",
    groupCode: "MANUFACTURING",
    commodities: [
      "Product Services",
      "OEM - Kitting",
      "TLA (Top Level Assembly)",
      "HLA (High Level Assembly) Electromechanical",
      "Materials Raw and Finished",
      "Metals Raw and Finished",
      "Electronic Equipment (OEM)",
      "Cable and Wire and Harness",
      "Refrigeration components"
    ],
    description: "Manufacturing components, assemblies, and raw materials"
  },
  {
    groupName: "Freight & Logistics",
    groupCode: "LOGISTICS",
    commodities: [
      "Freight/3PL"
    ],
    description: "Freight shipping and third-party logistics services"
  },
  {
    groupName: "Marketing & Advertising",
    groupCode: "MARKETING",
    commodities: [
      "Advertising",
      "Sales and Marketing - Other"
    ],
    description: "Marketing campaigns, advertising, and sales support"
  }
]

/**
 * Get commodity group for a given commodity name
 */
export function getCommodityGroup(commodityName: string): CommodityGroup | null {
  if (!commodityName) return null
  
  for (const group of COMMODITY_GROUPS) {
    if (group.commodities.includes(commodityName)) {
      return group
    }
  }
  
  return null
}

/**
 * Get all commodities in a group
 */
export function getCommoditiesInGroup(groupCode: string): string[] {
  const group = COMMODITY_GROUPS.find(g => g.groupCode === groupCode)
  return group ? group.commodities : []
}

/**
 * Get commodity group name for a commodity
 */
export function getGroupNameForCommodity(commodityName: string): string {
  const group = getCommodityGroup(commodityName)
  return group ? group.groupName : "Other"
}

/**
 * Group commodities from a dataset
 */
export interface GroupedCommodityData {
  groupName: string
  groupCode: string
  commodities: Array<{
    commodity: string
    spend: number
    transactionCount: number
  }>
  subtotalSpend: number
  subtotalTransactions: number
  percentOfTotal: number
}

export function groupCommodities(
  data: Array<{ commodity: string; spend: number; transactionCount: number }>,
  totalSpend: number
): GroupedCommodityData[] {
  const grouped = new Map<string, GroupedCommodityData>()
  
  // Initialize groups
  for (const group of COMMODITY_GROUPS) {
    grouped.set(group.groupCode, {
      groupName: group.groupName,
      groupCode: group.groupCode,
      commodities: [],
      subtotalSpend: 0,
      subtotalTransactions: 0,
      percentOfTotal: 0
    })
  }
  
  // Add "Other" group for uncategorized commodities
  grouped.set("OTHER", {
    groupName: "Other",
    groupCode: "OTHER",
    commodities: [],
    subtotalSpend: 0,
    subtotalTransactions: 0,
    percentOfTotal: 0
  })
  
  // Group the data
  for (const item of data) {
    const group = getCommodityGroup(item.commodity)
    const groupCode = group ? group.groupCode : "OTHER"
    const groupData = grouped.get(groupCode)!
    
    groupData.commodities.push({
      commodity: item.commodity,
      spend: item.spend,
      transactionCount: item.transactionCount
    })
    groupData.subtotalSpend += item.spend
    groupData.subtotalTransactions += item.transactionCount
  }
  
  // Calculate percentages and filter empty groups
  const result = Array.from(grouped.values())
    .filter(g => g.commodities.length > 0)
    .map(g => ({
      ...g,
      percentOfTotal: totalSpend > 0 ? (g.subtotalSpend / totalSpend) * 100 : 0
    }))
    .sort((a, b) => b.subtotalSpend - a.subtotalSpend)
  
  return result
}
