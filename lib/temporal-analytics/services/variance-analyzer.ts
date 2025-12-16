interface PriceVolumeData {
  period1: { price: number; volume: number }
  period2: { price: number; volume: number }
}

interface VarianceBreakdown {
  totalVariance: number
  priceEffect: number
  volumeEffect: number
  mixEffect: number
  priceEffectPct: number
  volumeEffectPct: number
  mixEffectPct: number
  primaryDriver: 'price' | 'volume' | 'mix'
}

export class VarianceAnalyzer {
  decomposeVariance(data: PriceVolumeData): VarianceBreakdown {
    const { period1, period2 } = data
    
    // Price-Volume-Mix decomposition
    const priceEffect = (period2.price - period1.price) * period1.volume
    const volumeEffect = (period2.volume - period1.volume) * period1.price
    const mixEffect = (period2.price - period1.price) * (period2.volume - period1.volume)
    
    const totalVariance = (period2.price * period2.volume) - (period1.price * period1.volume)
    
    const priceEffectPct = totalVariance !== 0 ? (priceEffect / totalVariance) * 100 : 0
    const volumeEffectPct = totalVariance !== 0 ? (volumeEffect / totalVariance) * 100 : 0
    const mixEffectPct = totalVariance !== 0 ? (mixEffect / totalVariance) * 100 : 0
    
    // Determine primary driver
    let primaryDriver: 'price' | 'volume' | 'mix'
    const absPrice = Math.abs(priceEffect)
    const absVolume = Math.abs(volumeEffect)
    const absMix = Math.abs(mixEffect)
    
    if (absPrice > absVolume && absPrice > absMix) {
      primaryDriver = 'price'
    } else if (absVolume > absMix) {
      primaryDriver = 'volume'
    } else {
      primaryDriver = 'mix'
    }
    
    return {
      totalVariance: parseFloat(totalVariance.toFixed(2)),
      priceEffect: parseFloat(priceEffect.toFixed(2)),
      volumeEffect: parseFloat(volumeEffect.toFixed(2)),
      mixEffect: parseFloat(mixEffect.toFixed(2)),
      priceEffectPct: parseFloat(priceEffectPct.toFixed(1)),
      volumeEffectPct: parseFloat(volumeEffectPct.toFixed(1)),
      mixEffectPct: parseFloat(mixEffectPct.toFixed(1)),
      primaryDriver
    }
  }

  explainVariance(breakdown: VarianceBreakdown): string {
    const { totalVariance, primaryDriver, priceEffectPct, volumeEffectPct } = breakdown
    
    if (totalVariance === 0) {
      return 'No variance detected between periods'
    }
    
    const direction = totalVariance > 0 ? 'increase' : 'decrease'
    const amount = Math.abs(totalVariance)
    
    let explanation = `Total variance is ${direction} of $${amount.toLocaleString()}. `
    
    if (primaryDriver === 'price') {
      explanation += `Price changes account for ${Math.abs(priceEffectPct).toFixed(0)}% of this variance. `
    } else if (primaryDriver === 'volume') {
      explanation += `Volume changes account for ${Math.abs(volumeEffectPct).toFixed(0)}% of this variance. `
    } else {
      explanation += `Mixed price and volume effects account for the variance. `
    }
    
    return explanation
  }

  identifyAnomalies(values: number[], threshold: number = 2): number[] {
    if (values.length < 3) return []
    
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length
    const stdDev = Math.sqrt(variance)
    
    return values
      .map((val, idx) => {
        const zScore = stdDev !== 0 ? (val - mean) / stdDev : 0
        return Math.abs(zScore) >= threshold ? idx : -1
      })
      .filter(idx => idx !== -1)
  }

  calculateBudgetVariance(actual: number, budget: number): {
    variance: number
    variancePct: number
    status: 'over' | 'under' | 'on_track'
  } {
    const variance = actual - budget
    const variancePct = budget !== 0 ? (variance / budget) * 100 : 0
    
    let status: 'over' | 'under' | 'on_track'
    if (variancePct > 5) {
      status = 'over'
    } else if (variancePct < -5) {
      status = 'under'
    } else {
      status = 'on_track'
    }
    
    return {
      variance: parseFloat(variance.toFixed(2)),
      variancePct: parseFloat(variancePct.toFixed(1)),
      status
    }
  }
}

export const varianceAnalyzer = new VarianceAnalyzer()
