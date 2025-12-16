export class TemporalCalculator {
  calculateMoM(currentMonth: number, previousMonth: number): number | null {
    if (!previousMonth || previousMonth === 0) return null
    return ((currentMonth - previousMonth) / previousMonth) * 100
  }

  calculateQoQ(currentQuarter: number, previousQuarter: number): number | null {
    if (!previousQuarter || previousQuarter === 0) return null
    return ((currentQuarter - previousQuarter) / previousQuarter) * 100
  }

  calculateYoY(currentPeriod: number, priorYearPeriod: number): number | null {
    if (!priorYearPeriod || priorYearPeriod === 0) return null
    return ((currentPeriod - priorYearPeriod) / priorYearPeriod) * 100
  }

  identifyTrend(values: number[]): {
    trend: 'growth' | 'decline' | 'stable' | 'volatile'
    volatility: number
    avgChange: number
  } {
    if (values.length < 2) {
      return { trend: 'stable', volatility: 0, avgChange: 0 }
    }

    const changes = []
    for (let i = 1; i < values.length; i++) {
      const change = this.calculateMoM(values[i], values[i - 1])
      if (change !== null) changes.push(change)
    }

    if (changes.length === 0) {
      return { trend: 'stable', volatility: 0, avgChange: 0 }
    }

    const avgChange = changes.reduce((sum, val) => sum + val, 0) / changes.length
    const variance = changes.reduce((sum, val) => sum + Math.pow(val - avgChange, 2), 0) / changes.length
    const volatility = Math.sqrt(variance)

    let trend: 'growth' | 'decline' | 'stable' | 'volatile'
    if (volatility > 20) {
      trend = 'volatile'
    } else if (avgChange > 5) {
      trend = 'growth'
    } else if (avgChange < -5) {
      trend = 'decline'
    } else {
      trend = 'stable'
    }

    return {
      trend,
      volatility: parseFloat(volatility.toFixed(2)),
      avgChange: parseFloat(avgChange.toFixed(2))
    }
  }

  formatTrendIndicator(changePct: number): string {
    if (changePct > 0) return `↑ ${changePct.toFixed(1)}%`
    if (changePct < 0) return `↓ ${Math.abs(changePct).toFixed(1)}%`
    return '→ 0%'
  }

  calculateCAGR(startValue: number, endValue: number, periods: number): number | null {
    if (startValue <= 0 || periods <= 0) return null
    return (Math.pow(endValue / startValue, 1 / periods) - 1) * 100
  }
}

export const temporalCalculator = new TemporalCalculator()
