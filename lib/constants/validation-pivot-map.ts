/**
 * Validation Pivot Map
 * 
 * Defines exactly 2 validation pivots per insight to validate baseline calculations
 * from filtered evidence transactions.
 * 
 * Created: November 18, 2025
 * Purpose: CFO-grade baseline validation through transaction aggregation
 */

export type PivotDimensionType = 
  | 'supplier'
  | 'commodity'
  | 'account'
  | 'entity'
  | 'costGroup'
  | 'month'
  | 'quarter'
  | 'entityCostGroupMatrix'

export type PivotChartType = 'bar' | 'line' | 'pie' | 'matrix'

export interface ValidationPivot {
  title: string
  purpose: string
  dimensionType: PivotDimensionType
  chartType: PivotChartType
  groupByColumn: string
  limit?: number
}

export interface InsightValidationPivots {
  insightId: number
  baseline: number
  pivots: [ValidationPivot, ValidationPivot]
}

export const VALIDATION_PIVOT_MAP: Record<number, InsightValidationPivots> = {
  1: {
    insightId: 1,
    baseline: 9853178.41,
    pivots: [
      {
        title: 'Yearly Spend Trend',
        purpose: 'Shows 4% YoY increase ($194K) indicating lack of spend controls',
        dimensionType: 'quarter',
        chartType: 'bar',
        groupByColumn: 'quarter'
      },
      {
        title: 'Professional Services Commodity Breakdown',
        purpose: 'Shows Professional Services spend concentration and rationalization opportunities',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      }
    ]
  },
  2: {
    insightId: 2,
    baseline: 6521195.62,
    pivots: [
      {
        title: 'Top 10 Suppliers (Manufacturing Overhead)',
        purpose: 'Shows who contributes to Manufacturing Overhead baseline',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Monthly Spend Trend (FY2024)',
        purpose: 'Validates temporal distribution',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      }
    ]
  },
  3: {
    insightId: 3,
    baseline: 4659751.58,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates $4.66M breakdown across 3 professional services types',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Professional Services Suppliers',
        purpose: 'Shows supplier concentration within filtered commodities',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  4: {
    insightId: 4,
    baseline: 6521195.62,
    pivots: [
      {
        title: 'Top 10 Suppliers with Late Payments',
        purpose: 'Shows which suppliers have late payment issues',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Monthly Late Payment Trend',
        purpose: 'Validates temporal pattern of late payments',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      }
    ]
  },
  5: {
    insightId: 5,
    baseline: 2274421.34,
    pivots: [
      {
        title: 'Top 10 Marketing Agencies',
        purpose: 'Validates supplier concentration in Marketing spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Spend by Account',
        purpose: 'Shows breakdown between Marketing and Advertising accounts',
        dimensionType: 'account',
        chartType: 'pie',
        groupByColumn: 'account'
      }
    ]
  },
  6: {
    insightId: 6,
    baseline: 1035671.52,
    pivots: [
      {
        title: 'Top 10 Service Suppliers',
        purpose: 'Validates who contributes to Service Overhead baseline',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Quarterly Spend Trend (FY2024)',
        purpose: 'Validates temporal distribution by quarter',
        dimensionType: 'quarter',
        chartType: 'bar',
        groupByColumn: 'quarter'
      }
    ]
  },
  7: {
    insightId: 7,
    baseline: 458027.10,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown across 3 IT commodity types',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Technology Suppliers',
        purpose: 'Shows supplier concentration in technology spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  8: {
    insightId: 8,
    baseline: 1928676.94,
    pivots: [
      {
        title: 'Spend by Account',
        purpose: 'Validates $1.93M breakdown across IT-related accounts',
        dimensionType: 'account',
        chartType: 'bar',
        groupByColumn: 'account'
      },
      {
        title: 'Spend by Commodity',
        purpose: 'Cross-validates commodity distribution matches account distribution',
        dimensionType: 'commodity',
        chartType: 'pie',
        groupByColumn: 'commodity'
      }
    ]
  },
  9: {
    insightId: 9,
    baseline: 6521195.62,
    pivots: [
      {
        title: 'Monthly Spend Trend (Q4 Focus)',
        purpose: 'Validates Q4 spike pattern (Oct/Nov/Dec highlighted)',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      },
      {
        title: 'Spend by Cost Group (Q4 Only)',
        purpose: 'Shows which cost groups drive Q4 spending surge',
        dimensionType: 'costGroup',
        chartType: 'bar',
        groupByColumn: 'costGroup'
      }
    ]
  },
  10: {
    insightId: 10,
    baseline: 29230422.76,
    pivots: [
      {
        title: 'Monthly Payment Timing Analysis',
        purpose: 'Shows invoice creation patterns across 24 months to identify early payment discount opportunities',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      },
      {
        title: 'Quarterly Payment Volume Trend',
        purpose: 'Validates seasonal payment patterns and discount capture potential by quarter',
        dimensionType: 'quarter',
        chartType: 'bar',
        groupByColumn: 'quarter'
      }
    ]
  },
  11: {
    insightId: 11,
    baseline: 784238.96,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown between rental vs equipment purchase',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Equipment Suppliers',
        purpose: 'Shows supplier concentration in equipment spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  12: {
    insightId: 12,
    baseline: 1227913.30,
    pivots: [
      {
        title: 'Monthly Spend Trend (Cyient Only)',
        purpose: 'Validates temporal distribution of Cyient spend',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      },
      {
        title: 'Spend by Entity (Cyient Only)',
        purpose: 'Shows which entities spend with Cyient',
        dimensionType: 'entity',
        chartType: 'pie',
        groupByColumn: 'entity'
      }
    ]
  },
  13: {
    insightId: 13,
    baseline: 4786662.93,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown across 3 R&D commodity types',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 R&D Suppliers',
        purpose: 'Shows supplier concentration in R&D spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  14: {
    insightId: 14,
    baseline: 411207.27,
    pivots: [
      {
        title: 'Top 10 Construction Suppliers',
        purpose: 'Validates supplier concentration in construction spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Quarterly Spend Trend (FY2024)',
        purpose: 'Validates temporal distribution by quarter',
        dimensionType: 'quarter',
        chartType: 'bar',
        groupByColumn: 'quarter'
      }
    ]
  },
  15: {
    insightId: 15,
    baseline: 530521.34,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown across 4 maintenance commodity types',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Maintenance Suppliers',
        purpose: 'Shows supplier concentration in maintenance spend',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  16: {
    insightId: 16,
    baseline: 661452.61,
    pivots: [
      {
        title: 'Top 10 Material Handling Suppliers',
        purpose: 'Validates supplier concentration',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      },
      {
        title: 'Quarterly Spend Trend (FY2024)',
        purpose: 'Validates temporal distribution by quarter',
        dimensionType: 'quarter',
        chartType: 'bar',
        groupByColumn: 'quarter'
      }
    ]
  },
  17: {
    insightId: 17,
    baseline: 408237.35,
    pivots: [
      {
        title: 'Monthly Spend Trend (Quality Janitorial)',
        purpose: 'Validates temporal distribution of Quality Janitorial spend',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      },
      {
        title: 'Spend by Entity (Quality Janitorial)',
        purpose: 'Shows which entities use Quality Janitorial services',
        dimensionType: 'entity',
        chartType: 'pie',
        groupByColumn: 'entity'
      }
    ]
  },
  18: {
    insightId: 18,
    baseline: 19367.85,
    pivots: [
      {
        title: 'Monthly Spend Trend (Airgas)',
        purpose: 'Validates temporal distribution (small baseline, may show sparse data)',
        dimensionType: 'month',
        chartType: 'line',
        groupByColumn: 'month'
      },
      {
        title: 'Spend by Entity (Airgas)',
        purpose: 'Shows which entities purchase from Airgas',
        dimensionType: 'entity',
        chartType: 'pie',
        groupByColumn: 'entity'
      }
    ]
  },
  19: {
    insightId: 19,
    baseline: 529268.24,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown between maintenance vs contracts',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Service Suppliers',
        purpose: 'Shows supplier concentration in equipment services',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  },
  20: {
    insightId: 20,
    baseline: 122786.35,
    pivots: [
      {
        title: 'Spend by Commodity',
        purpose: 'Validates breakdown between production vs manufacturing equipment',
        dimensionType: 'commodity',
        chartType: 'bar',
        groupByColumn: 'commodity'
      },
      {
        title: 'Top 10 Equipment Suppliers',
        purpose: 'Shows supplier concentration in production equipment',
        dimensionType: 'supplier',
        chartType: 'bar',
        groupByColumn: 'supplier',
        limit: 10
      }
    ]
  }
}

/**
 * Get validation pivots for a specific insight
 */
export function getValidationPivotsForInsight(insightId: number): InsightValidationPivots | null {
  return VALIDATION_PIVOT_MAP[insightId] || null
}

/**
 * Validate that pivot total matches expected baseline
 */
export function validatePivotTotal(
  insightId: number,
  pivotTotal: number,
  tolerancePercent: number = 0.01
): { isValid: boolean; discrepancy: number; discrepancyPercent: number } {
  const pivotConfig = VALIDATION_PIVOT_MAP[insightId]
  if (!pivotConfig) {
    return { isValid: false, discrepancy: 0, discrepancyPercent: 0 }
  }

  const expectedTotal = pivotConfig.baseline
  const discrepancy = Math.abs(pivotTotal - expectedTotal)
  const discrepancyPercent = expectedTotal > 0 ? (discrepancy / expectedTotal) * 100 : 0
  const isValid = discrepancyPercent <= tolerancePercent

  return { isValid, discrepancy, discrepancyPercent }
}
