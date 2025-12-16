/**
 * Savings Potential Calculator
 * Calculates potential savings opportunities based on:
 * 1. Supplier concentration (consolidation potential)
 * 2. Commodity fragmentation (multiple suppliers for same commodity)
 * 3. Price variance (standardization opportunity)
 * 
 * Research-backed savings ranges (Industry Research 2024):
 * - Supplier Consolidation: 5-15% savings
 * - Early Payment Discounts: 1-2% savings
 * - Contract Renegotiation: 8-15% savings
 * - Combined approaches: 15-25%+ savings
 */

export interface SavingsRange {
  min: number
  max: number
}

export interface SavingsPotential {
  supplierId: string
  supplierName: string
  totalSpend: number
  savingsPotentialMin: number
  savingsPotentialMax: number
  savingsPercentageMin: number
  savingsPercentageMax: number
  opportunityType: 'consolidation' | 'price_variance' | 'volume_discount' | 'early_payment' | 'contract_renegotiation'
  rationale: string
  savingsRange: string
}

export interface SupplierData {
  supplier: string
  total_spend: number
  transaction_count: number
  commodity?: string
  avg_unit_price?: number
}

export class SavingsPotentialCalculator {
  
  /**
   * Research-backed savings ranges by opportunity type
   */
  private static readonly SAVINGS_RANGES: Record<string, SavingsRange> = {
    consolidation: { min: 5, max: 15 },
    volume_discount: { min: 8, max: 15 },
    early_payment: { min: 1, max: 2 },
    contract_renegotiation: { min: 8, max: 15 },
    price_variance: { min: 3, max: 10 },
    combined: { min: 15, max: 25 }
  }

  /**
   * Calculate savings potential for a list of suppliers using ranges
   */
  static calculateSavingsPotential(
    suppliers: SupplierData[],
    totalCategorySpend: number
  ): SavingsPotential[] {
    const potentials: SavingsPotential[] = []

    for (const supplier of suppliers) {
      const concentration = supplier.total_spend / totalCategorySpend
      let savingsRange: SavingsRange = { min: 0, max: 0 }
      let opportunityType: SavingsPotential['opportunityType'] = 'consolidation'
      let rationale = ''

      // High concentration (>10%) = volume discount opportunity
      if (concentration > 0.10) {
        savingsRange = this.SAVINGS_RANGES.volume_discount
        opportunityType = 'volume_discount'
        rationale = `High spend concentration (${(concentration * 100).toFixed(1)}%) enables volume negotiation leverage with ${savingsRange.min}-${savingsRange.max}% potential savings`
      }
      // Medium concentration (5-10%) = consolidation potential
      else if (concentration > 0.05) {
        savingsRange = this.SAVINGS_RANGES.consolidation
        opportunityType = 'consolidation'
        rationale = `Moderate spend (${(concentration * 100).toFixed(1)}%) suitable for strategic sourcing consolidation with ${savingsRange.min}-${savingsRange.max}% estimated savings`
      }
      // Many small transactions = inefficiency
      else if (supplier.transaction_count > 50 && supplier.total_spend / supplier.transaction_count < 5000) {
        savingsRange = { min: 3, max: 8 }
        opportunityType = 'consolidation'
        rationale = `High transaction volume (${supplier.transaction_count}) with low average order value suggests consolidation opportunity with ${savingsRange.min}-${savingsRange.max}% potential savings`
      }

      if (savingsRange.max > 0) {
        const savingsPotentialMin = supplier.total_spend * (savingsRange.min / 100)
        const savingsPotentialMax = supplier.total_spend * (savingsRange.max / 100)
        
        potentials.push({
          supplierId: supplier.supplier,
          supplierName: supplier.supplier,
          totalSpend: supplier.total_spend,
          savingsPotentialMin,
          savingsPotentialMax,
          savingsPercentageMin: savingsRange.min,
          savingsPercentageMax: savingsRange.max,
          opportunityType,
          rationale,
          savingsRange: this.formatSavingsRange(savingsPotentialMin, savingsPotentialMax, savingsRange.min, savingsRange.max)
        })
      }
    }

    // Sort by max savings potential (highest first)
    return potentials.sort((a, b) => b.savingsPotentialMax - a.savingsPotentialMax)
  }

  /**
   * Enhanced calculation with commodity analysis using ranges
   */
  static calculateWithCommodityAnalysis(
    suppliers: SupplierData[],
    totalCategorySpend: number
  ): SavingsPotential[] {
    // Group suppliers by commodity to find fragmentation opportunities
    const commodityGroups = new Map<string, SupplierData[]>()
    
    for (const supplier of suppliers) {
      if (supplier.commodity) {
        const existing = commodityGroups.get(supplier.commodity) || []
        existing.push(supplier)
        commodityGroups.set(supplier.commodity, existing)
      }
    }

    const potentials: SavingsPotential[] = []

    // Find commodities with multiple suppliers (consolidation opportunity)
    for (const [commodity, supplierList] of commodityGroups) {
      if (supplierList.length > 1) {
        const commoditySpend = supplierList.reduce((sum, s) => sum + s.total_spend, 0)
        
        // Determine savings range based on number of suppliers
        // More suppliers = higher consolidation potential
        const baseRange = this.SAVINGS_RANGES.consolidation
        const supplierCountBonus = Math.min(5, supplierList.length - 1)
        const savingsRange: SavingsRange = {
          min: baseRange.min,
          max: Math.min(20, baseRange.max + supplierCountBonus)
        }
        
        const savingsPotentialMin = commoditySpend * (savingsRange.min / 100)
        const savingsPotentialMax = commoditySpend * (savingsRange.max / 100)
        
        potentials.push({
          supplierId: commodity,
          supplierName: `${commodity} Consolidation`,
          totalSpend: commoditySpend,
          savingsPotentialMin,
          savingsPotentialMax,
          savingsPercentageMin: savingsRange.min,
          savingsPercentageMax: savingsRange.max,
          opportunityType: 'consolidation',
          rationale: `${supplierList.length} suppliers for ${commodity} - consolidation opportunity with ${savingsRange.min}-${savingsRange.max}% estimated savings`,
          savingsRange: this.formatSavingsRange(savingsPotentialMin, savingsPotentialMax, savingsRange.min, savingsRange.max)
        })
      }
    }

    // Add individual supplier opportunities
    const individualPotentials = this.calculateSavingsPotential(suppliers, totalCategorySpend)
    potentials.push(...individualPotentials)

    return potentials.sort((a, b) => b.savingsPotentialMax - a.savingsPotentialMax)
  }

  /**
   * Format savings range as user-friendly string
   */
  static formatSavingsRange(minAmount: number, maxAmount: number, minPercent: number, maxPercent: number): string {
    const formatAmount = (amount: number): string => {
      if (amount >= 1000000) {
        return `$${(amount / 1000000).toFixed(1)}M`
      } else if (amount >= 1000) {
        return `$${(amount / 1000).toFixed(0)}K`
      }
      return `$${amount.toFixed(0)}`
    }

    return `${formatAmount(minAmount)}-${formatAmount(maxAmount)} (${minPercent}-${maxPercent}%)`
  }

  /**
   * Get savings range by opportunity type
   */
  static getSavingsRangeByType(opportunityType: string): SavingsRange {
    return this.SAVINGS_RANGES[opportunityType] || { min: 0, max: 0 }
  }

  /**
   * Calculate combined approach savings (multiple strategies)
   */
  static calculateCombinedSavings(
    baseSpend: number,
    strategies: Array<keyof typeof SavingsPotentialCalculator.SAVINGS_RANGES>
  ): { minSavings: number; maxSavings: number; savingsRange: string } {
    const combinedRange = this.SAVINGS_RANGES.combined
    const minSavings = baseSpend * (combinedRange.min / 100)
    const maxSavings = baseSpend * (combinedRange.max / 100)
    
    return {
      minSavings,
      maxSavings,
      savingsRange: this.formatSavingsRange(minSavings, maxSavings, combinedRange.min, combinedRange.max)
    }
  }

  /**
   * Cap savings rate based on methodology type
   * Prevents unrealistic rates (e.g., 60% for early payment)
   * 
   * @param rate - The calculated savings rate (percentage)
   * @param methodology - The opportunity type/methodology
   * @returns Capped rate within methodology limits
   */
  static capSavingsRate(rate: number, methodology?: string): number {
    if (!methodology) {
      // Default cap at 20% if no methodology specified
      return Math.min(rate, 20)
    }

    const methodologyLower = methodology.toLowerCase()
    let maxRate = 20 // Default cap

    // Map methodology to appropriate cap
    if (methodologyLower.includes('consolidation')) {
      maxRate = this.SAVINGS_RANGES.consolidation.max // 15%
    } else if (methodologyLower.includes('early_payment') || methodologyLower.includes('payment')) {
      maxRate = this.SAVINGS_RANGES.early_payment.max // 2%
    } else if (methodologyLower.includes('renegotiation') || methodologyLower.includes('negotiation')) {
      maxRate = this.SAVINGS_RANGES.contract_renegotiation.max // 15%
    } else if (methodologyLower.includes('volume') || methodologyLower.includes('discount')) {
      maxRate = this.SAVINGS_RANGES.volume_discount.max // 15%
    } else if (methodologyLower.includes('price') || methodologyLower.includes('variance')) {
      maxRate = this.SAVINGS_RANGES.price_variance.max // 10%
    } else if (methodologyLower.includes('combined') || methodologyLower.includes('multiple')) {
      maxRate = this.SAVINGS_RANGES.combined.max // 25%
    }

    return Math.min(rate, maxRate)
  }

  /**
   * Validate and normalize savings percentage for an insight
   * Returns the capped rate and whether it was adjusted
   * 
   * @param savingsAmount - Total savings amount
   * @param baseline - Baseline spend
   * @param methodology - Opportunity type/methodology
   * @returns Object with normalizedRate, wasAdjusted, and originalRate
   */
  static validateSavingsRate(
    savingsAmount: number,
    baseline: number,
    methodology?: string
  ): { normalizedRate: number; wasAdjusted: boolean; originalRate: number } {
    if (baseline <= 0) {
      return { normalizedRate: 0, wasAdjusted: false, originalRate: 0 }
    }

    const originalRate = (savingsAmount / baseline) * 100
    const normalizedRate = this.capSavingsRate(originalRate, methodology)
    const wasAdjusted = Math.abs(normalizedRate - originalRate) > 0.01

    return {
      normalizedRate,
      wasAdjusted,
      originalRate
    }
  }
}
