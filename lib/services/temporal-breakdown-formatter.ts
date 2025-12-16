/**
 * TemporalBreakdownFormatter Service
 * Generates standardized temporal analysis (YoY/QoQ/MoM) for CFO-grade responses
 * 
 * Purpose: Every response should include temporal breakdown showing trends,
 * variance, seasonality, and anomalies.
 */

export interface TemporalPeriod {
  period: string
  periodNum: number
  spend: number
  transactionCount?: number
  avgTransaction?: number
}

export interface TemporalComparison {
  period: string
  periodNum: number
  currentSpend: number
  priorSpend: number
  variance: number
  variancePct: number
  trend: '📈' | '📉' | '➡️'
}

export interface TemporalBreakdown {
  granularity: 'yearly' | 'quarterly' | 'monthly'
  periods: TemporalPeriod[]
  comparisons: TemporalComparison[]
  keyPatterns: string[]
  anomalies: string[]
  seasonalityInsight: string | null
}

export class TemporalBreakdownFormatter {
  
  /**
   * Auto-detect optimal granularity based on time span
   */
  static detectGranularity(data: any[]): 'yearly' | 'quarterly' | 'monthly' {
    if (!data || data.length === 0) return 'monthly'
    
    // Check if data has fiscal_year, fiscal_quarter, or fiscal_month
    const hasYear = data.some(row => row.fiscal_year !== undefined)
    const hasQuarter = data.some(row => row.fiscal_quarter !== undefined)
    const hasMonth = data.some(row => row.fiscal_month !== undefined)
    
    // Extract unique years
    const years = new Set(data.map(row => row.fiscal_year).filter(y => y !== undefined && y !== null))
    
    // If multiple years, use yearly or quarterly
    if (years.size > 2) {
      return 'yearly'
    } else if (years.size === 2 || (years.size === 1 && hasQuarter)) {
      return 'quarterly'
    } else {
      return 'monthly'
    }
  }
  
  /**
   * Build temporal breakdown with comparisons and insights
   */
  static buildBreakdown(
    currentData: TemporalPeriod[],
    priorData?: TemporalPeriod[],
    granularity?: 'yearly' | 'quarterly' | 'monthly'
  ): TemporalBreakdown {
    
    const detectedGranularity = granularity || 'quarterly'
    
    // Build comparisons if prior period data available
    const comparisons = priorData 
      ? this.buildComparisons(currentData, priorData, detectedGranularity)
      : []
    
    // Detect key patterns
    const keyPatterns = this.detectPatterns(currentData, detectedGranularity)
    
    // Detect anomalies
    const anomalies = this.detectAnomalies(currentData, detectedGranularity)
    
    // Generate seasonality insight
    const seasonalityInsight = this.detectSeasonality(currentData, detectedGranularity)
    
    return {
      granularity: detectedGranularity,
      periods: currentData,
      comparisons,
      keyPatterns,
      anomalies,
      seasonalityInsight
    }
  }
  
  /**
   * Build period-to-period comparisons
   */
  private static buildComparisons(
    currentData: TemporalPeriod[],
    priorData: TemporalPeriod[],
    granularity: 'yearly' | 'quarterly' | 'monthly'
  ): TemporalComparison[] {
    
    const comparisons: TemporalComparison[] = []
    
    currentData.forEach(current => {
      // Find matching prior period
      const prior = priorData.find(p => p.periodNum === current.periodNum)
      
      if (prior) {
        const variance = current.spend - prior.spend
        const variancePct = prior.spend > 0 ? (variance / prior.spend) * 100 : 0
        
        let trend: '📈' | '📉' | '➡️' = '➡️'
        if (variancePct > 2) trend = '📈'
        else if (variancePct < -2) trend = '📉'
        
        comparisons.push({
          period: current.period,
          periodNum: current.periodNum,
          currentSpend: current.spend,
          priorSpend: prior.spend,
          variance,
          variancePct,
          trend
        })
      }
    })
    
    return comparisons
  }
  
  /**
   * Detect spending patterns
   * FIXED: Only report patterns when there is sufficient data to support them
   * FIXED: Validate trend direction against actual YoY data
   */
  private static detectPatterns(
    data: TemporalPeriod[],
    granularity: 'yearly' | 'quarterly' | 'monthly'
  ): string[] {
    
    const patterns: string[] = []
    
    if (data.length === 0) return patterns
    
    // Calculate average spend
    const avgSpend = data.reduce((sum, p) => sum + p.spend, 0) / data.length
    
    // Find highest and lowest periods
    const sortedBySpend = [...data].sort((a, b) => b.spend - a.spend)
    const highest = sortedBySpend[0]
    const lowest = sortedBySpend[sortedBySpend.length - 1]
    
    // FIXED: Only analyze quarterly patterns if we actually have quarterly data
    if (granularity === 'quarterly') {
      const hasQuarterlyData = data.some(p => 
        p.period.includes('Q1') || p.period.includes('Q2') || 
        p.period.includes('Q3') || p.period.includes('Q4')
      )
      
      if (hasQuarterlyData && data.length >= 4) {
        const q4 = data.find(p => p.period.includes('Q4'))
        if (q4 && q4.spend > avgSpend * 1.3) {
          const pctAboveAvg = ((q4.spend - avgSpend) / avgSpend * 100).toFixed(0)
          patterns.push(`Q4 typically ${pctAboveAvg}% higher than average (year-end spending pattern)`)
        }
        
        const q1 = data.find(p => p.period.includes('Q1'))
        if (q1 && q1.spend < avgSpend * 0.8) {
          patterns.push(`Q1 shows lower activity (budget planning/approval cycle)`)
        }
      }
    }
    
    // FIXED: Only analyze monthly patterns if we actually have monthly data
    if (granularity === 'monthly') {
      const hasMonthlyData = data.some(p => {
        const periodStr = String(p.period).toLowerCase()
        return p.periodNum >= 1 && p.periodNum <= 12 && 
          (periodStr.includes('jan') || periodStr.includes('feb') ||
           periodStr.includes('mar') || periodStr.includes('apr') ||
           periodStr.includes('may') || periodStr.includes('jun') ||
           periodStr.includes('jul') || periodStr.includes('aug') ||
           periodStr.includes('sep') || periodStr.includes('oct') ||
           periodStr.includes('nov') || periodStr.includes('dec'))
      })
      
      if (hasMonthlyData && data.length >= 12) {
        const dec = data.find(p => String(p.period).toLowerCase().includes('dec') || p.periodNum === 12)
        if (dec && dec.spend > avgSpend * 1.4) {
          patterns.push(`December shows significant spike (year-end procurement)`)
        }
        
        const summerMonths = data.filter(p => [6, 7, 8].includes(p.periodNum))
        if (summerMonths.length > 0) {
          const summerAvg = summerMonths.reduce((sum, p) => sum + p.spend, 0) / summerMonths.length
          if (summerAvg < avgSpend * 0.85) {
            patterns.push(`Summer months (Jun-Aug) show reduced activity`)
          }
        }
      }
    }
    
    // FIXED: Only calculate YoY trend when we have comparable year data
    // Look for FY patterns in period names - handle both string and number periods
    if (data.length >= 2) {
      const yearPattern = /FY(\d{4})|20(\d{2})/
      const yearsInData = data.map(p => {
        // FIX: Ensure period is a string before calling match
        const periodStr = String(p.period)
        const match = periodStr.match(yearPattern)
        return match ? parseInt(match[1] || '20' + match[2]) : null
      }).filter(Boolean) as number[]
      
      const uniqueYears = [...new Set(yearsInData)].sort()
      
      if (uniqueYears.length >= 2) {
        // Calculate YoY based on actual year totals
        const yearTotals: Record<number, number> = {}
        data.forEach((p, idx) => {
          if (yearsInData[idx]) {
            yearTotals[yearsInData[idx]] = (yearTotals[yearsInData[idx]] || 0) + p.spend
          }
        })
        
        const priorYear = uniqueYears[uniqueYears.length - 2]
        const currentYear = uniqueYears[uniqueYears.length - 1]
        
        if (yearTotals[priorYear] && yearTotals[currentYear] && yearTotals[priorYear] > 0) {
          const yoyChange = ((yearTotals[currentYear] - yearTotals[priorYear]) / yearTotals[priorYear]) * 100
          if (Math.abs(yoyChange) > 5) {
            const direction = yoyChange > 0 ? 'increased' : 'decreased'
            patterns.push(`FY${currentYear} ${direction} ${Math.abs(yoyChange).toFixed(1)}% vs FY${priorYear}`)
          }
        }
      }
    }
    
    return patterns
  }
  
  /**
   * Detect spending anomalies
   */
  private static detectAnomalies(
    data: TemporalPeriod[],
    granularity: 'yearly' | 'quarterly' | 'monthly'
  ): string[] {
    
    const anomalies: string[] = []
    
    if (data.length < 3) return anomalies
    
    // Calculate mean and standard deviation
    const mean = data.reduce((sum, p) => sum + p.spend, 0) / data.length
    const variance = data.reduce((sum, p) => sum + Math.pow(p.spend - mean, 2), 0) / data.length
    const stdDev = Math.sqrt(variance)
    
    // Find outliers (>2 standard deviations from mean)
    data.forEach((period, index) => {
      const zScore = (period.spend - mean) / stdDev
      
      if (Math.abs(zScore) > 2) {
        const pctDiff = ((period.spend - mean) / mean * 100).toFixed(0)
        const direction = period.spend > mean ? 'spike' : 'drop'
        anomalies.push(`${period.period}: ${direction} of ${Math.abs(parseFloat(pctDiff))}% vs average`)
      }
      
      // Check month-over-month spike (for consecutive periods)
      if (index > 0) {
        const priorSpend = data[index - 1].spend
        const momChange = ((period.spend - priorSpend) / priorSpend * 100)
        
        if (Math.abs(momChange) > 100) {
          const direction = momChange > 0 ? 'increase' : 'decrease'
          anomalies.push(`${period.period}: ${Math.abs(momChange).toFixed(0)}% ${direction} vs prior period`)
        }
      }
    })
    
    return anomalies
  }
  
  /**
   * Detect seasonality patterns
   * FIXED: Only report seasonality when we have sufficient time periods to analyze
   * FIXED: Validate that data actually represents temporal periods, not dimension rows
   */
  private static detectSeasonality(
    data: TemporalPeriod[],
    granularity: 'yearly' | 'quarterly' | 'monthly'
  ): string | null {
    
    // FIXED: Require minimum periods based on granularity
    // Yearly: need at least 2 years
    // Quarterly: need at least 4 quarters
    // Monthly: need at least 6 months
    const minPeriods = granularity === 'yearly' ? 2 : granularity === 'quarterly' ? 4 : 6
    
    if (data.length < minPeriods) {
      console.log(`[TemporalBreakdownFormatter] Skipping seasonality - only ${data.length} periods (need ${minPeriods})`)
      return null
    }
    
    // FIXED: Validate that periods look like actual time periods, not dimension values
    const timePatterns = /Q[1-4]|FY\d{4}|20\d{2}|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/i
    const hasTemporalPeriods = data.some(p => timePatterns.test(p.period))
    
    if (!hasTemporalPeriods) {
      console.log(`[TemporalBreakdownFormatter] Skipping seasonality - periods don't look temporal`)
      return null
    }
    
    // Calculate coefficient of variation
    const mean = data.reduce((sum, p) => sum + p.spend, 0) / data.length
    if (mean === 0) return null
    
    const variance = data.reduce((sum, p) => sum + Math.pow(p.spend - mean, 2), 0) / data.length
    const stdDev = Math.sqrt(variance)
    const coefficientOfVariation = (stdDev / mean) * 100
    
    // FIXED: Only report seasonality for quarterly/monthly data
    if (granularity === 'yearly') {
      // For yearly data, just report variance without calling it "seasonality"
      if (coefficientOfVariation > 20) {
        return `Year-over-year variance: ${coefficientOfVariation.toFixed(0)}%`
      }
      return null
    }
    
    if (coefficientOfVariation > 30) {
      return `High seasonality detected (${coefficientOfVariation.toFixed(0)}% variation) - spending varies significantly by ${granularity === 'quarterly' ? 'quarter' : 'month'}`
    } else if (coefficientOfVariation > 15) {
      return `Moderate seasonality (${coefficientOfVariation.toFixed(0)}% variation)`
    }
    
    return null
  }
  
  /**
   * Format temporal breakdown as markdown section
   * FIXED: Use actual year range from data, not row counts
   */
  static formatTemporalBreakdown(breakdown: TemporalBreakdown): string {
    const parts: string[] = []
    
    parts.push('### 📈 Temporal Analysis')
    parts.push('')
    
    // FIXED: Extract unique fiscal years from period labels to show actual year range
    const yearPattern = /(?:FY)?(\d{4})/g
    const yearsSet = new Set<number>()
    
    breakdown.periods.forEach(p => {
      const matches = String(p.period).matchAll(yearPattern)
      for (const match of matches) {
        const year = parseInt(match[1])
        if (!isNaN(year) && year >= 2020 && year <= 2030) {
          yearsSet.add(year)
        }
      }
    })
    
    const uniqueYears = Array.from(yearsSet).sort()
    let periodDescription: string
    
    if (uniqueYears.length === 0) {
      periodDescription = `${breakdown.periods.length} Periods`
    } else if (uniqueYears.length === 1) {
      periodDescription = `FY${uniqueYears[0]}`
    } else {
      periodDescription = `FY${uniqueYears[0]}-FY${uniqueYears[uniqueYears.length - 1]} (${uniqueYears.length} years)`
    }
    
    parts.push(`**Analysis Period:** ${periodDescription}`)
    parts.push('')
    
    // Comparison table (if available)
    if (breakdown.comparisons.length > 0) {
      parts.push('**Period Comparison:**')
      parts.push('')
      parts.push('| Period | Current | Prior | Variance | Trend |')
      parts.push('|--------|---------|-------|----------|-------|')
      
      breakdown.comparisons.forEach(comp => {
        const varianceStr = comp.variance >= 0 
          ? `+${this.formatCurrency(comp.variance)} (+${comp.variancePct.toFixed(1)}%)`
          : `${this.formatCurrency(comp.variance)} (${comp.variancePct.toFixed(1)}%)`
        
        parts.push(`| ${comp.period} | ${this.formatCurrency(comp.currentSpend)} | ${this.formatCurrency(comp.priorSpend)} | ${varianceStr} | ${comp.trend} |`)
      })
      
      parts.push('')
    } else if (breakdown.periods.length > 0) {
      // Just show periods without comparison
      parts.push('**Spending by Period:**')
      parts.push('')
      parts.push('| Period | Spend | Transactions | Avg/Transaction |')
      parts.push('|--------|-------|--------------|-----------------|')
      
      breakdown.periods.forEach(period => {
        const txnCount = period.transactionCount ? period.transactionCount.toString() : 'N/A'
        const avgTxn = period.avgTransaction ? this.formatCurrency(period.avgTransaction) : 'N/A'
        parts.push(`| ${period.period} | ${this.formatCurrency(period.spend)} | ${txnCount} | ${avgTxn} |`)
      })
      
      parts.push('')
    }
    
    // Key patterns
    if (breakdown.keyPatterns.length > 0) {
      parts.push('**Key Patterns:**')
      breakdown.keyPatterns.forEach(pattern => {
        parts.push(`- ${pattern}`)
      })
      parts.push('')
    }
    
    // Anomalies
    if (breakdown.anomalies.length > 0) {
      parts.push('**⚠️ Anomalies Detected:**')
      breakdown.anomalies.forEach(anomaly => {
        parts.push(`- ${anomaly}`)
      })
      parts.push('')
    }
    
    // Seasonality insight
    if (breakdown.seasonalityInsight) {
      parts.push(`**Seasonality:** ${breakdown.seasonalityInsight}`)
      parts.push('')
    }
    
    return parts.join('\n')
  }
  
  /**
   * Format currency for display
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `$${(amount / 1000).toFixed(0)}K`
    } else {
      return `$${amount.toFixed(0)}`
    }
  }
}
