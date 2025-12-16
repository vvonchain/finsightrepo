interface ForecastResult {
  forecasts: Array<{
    period: number
    value: number
    confidenceLower?: number
    confidenceUpper?: number
  }>
  method: string
  accuracy?: number
  seasonalityDetected: boolean
}

export class ForecastingEngine {
  exponentialSmoothing(
    historical: number[],
    periods: number,
    alpha: number = 0.3
  ): ForecastResult {
    if (historical.length < 3) {
      throw new Error('Insufficient data for forecasting (minimum 3 periods required)')
    }

    // Apply exponential smoothing
    const smoothed = [historical[0]]
    for (let i = 1; i < historical.length; i++) {
      smoothed.push(alpha * historical[i] + (1 - alpha) * smoothed[i - 1])
    }

    // Calculate trend from recent periods
    const n = historical.length
    const recentTrend = n >= 3 ? (historical[n - 1] - historical[n - 3]) / 3 : 0

    // Generate forecasts
    const lastValue = smoothed[smoothed.length - 1]
    const forecasts = []

    for (let i = 1; i <= periods; i++) {
      const forecast = lastValue + (recentTrend * i)
      forecasts.push({
        period: i,
        value: parseFloat(forecast.toFixed(2)),
        confidenceLower: parseFloat((forecast * 0.85).toFixed(2)),
        confidenceUpper: parseFloat((forecast * 1.15).toFixed(2))
      })
    }

    // Detect seasonality
    const avgValue = historical.reduce((sum, val) => sum + val, 0) / historical.length
    const seasonalityScore = historical.reduce((sum, val) => sum + Math.abs(val - avgValue), 0) / historical.length / avgValue

    return {
      forecasts,
      method: 'exponential_smoothing',
      seasonalityDetected: seasonalityScore > 0.2
    }
  }

  simpleMovingAverage(
    historical: number[],
    periods: number,
    windowSize: number = 3
  ): ForecastResult {
    if (historical.length < windowSize) {
      throw new Error(`Insufficient data for ${windowSize}-period moving average`)
    }

    // Calculate moving averages
    const ma = []
    for (let i = windowSize - 1; i < historical.length; i++) {
      const window = historical.slice(i - windowSize + 1, i + 1)
      const avg = window.reduce((sum, val) => sum + val, 0) / windowSize
      ma.push(avg)
    }

    // Use last MA value and trend for forecast
    const lastMA = ma[ma.length - 1]
    const trend = ma.length >= 2 ? (ma[ma.length - 1] - ma[ma.length - 2]) : 0

    const forecasts = []
    for (let i = 1; i <= periods; i++) {
      const forecast = lastMA + (trend * i)
      forecasts.push({
        period: i,
        value: parseFloat(forecast.toFixed(2))
      })
    }

    return {
      forecasts,
      method: `${windowSize}_period_moving_average`,
      seasonalityDetected: false
    }
  }

  detectSeasonality(monthlyData: Array<{ month: number; value: number }>): {
    seasonal: boolean
    peakMonths: number[]
    troughMonths: number[]
    strength: 'strong' | 'moderate' | 'weak'
  } {
    if (monthlyData.length < 12) {
      return { seasonal: false, peakMonths: [], troughMonths: [], strength: 'weak' }
    }

    // Group by month and calculate averages
    const monthlyAvg = new Map<number, number[]>()
    monthlyData.forEach(({ month, value }) => {
      if (!monthlyAvg.has(month)) monthlyAvg.set(month, [])
      monthlyAvg.get(month)!.push(value)
    })

    const avgByMonth = Array.from(monthlyAvg.entries()).map(([month, values]) => ({
      month,
      avg: values.reduce((sum, v) => sum + v, 0) / values.length
    }))

    const sorted = [...avgByMonth].sort((a, b) => b.avg - a.avg)
    const peakMonths = sorted.slice(0, 3).map(m => m.month)
    const troughMonths = sorted.slice(-3).reverse().map(m => m.month)

    const maxAvg = sorted[0].avg
    const minAvg = sorted[sorted.length - 1].avg
    const ratio = minAvg > 0 ? maxAvg / minAvg : 1

    return {
      seasonal: ratio > 1.2,
      peakMonths,
      troughMonths,
      strength: ratio > 1.5 ? 'strong' : ratio > 1.2 ? 'moderate' : 'weak'
    }
  }

  linearRegression(data: number[]): {
    slope: number
    intercept: number
    rSquared: number
    projectedValues: number[]
  } {
    const n = data.length
    const sumX = data.reduce((sum, _, i) => sum + i, 0)
    const sumY = data.reduce((sum, val) => sum + val, 0)
    const sumXY = data.reduce((sum, val, i) => sum + (i * val), 0)
    const sumXX = data.reduce((sum, _, i) => sum + (i * i), 0)

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
    const intercept = (sumY - slope * sumX) / n

    // Calculate R-squared
    const predicted = data.map((_, i) => slope * i + intercept)
    const meanY = sumY / n
    const ssRes = predicted.reduce((sum, pred, i) => sum + Math.pow(data[i] - pred, 2), 0)
    const ssTot = data.reduce((sum, val) => sum + Math.pow(val - meanY, 2), 0)
    const rSquared = ssTot !== 0 ? 1 - (ssRes / ssTot) : 0

    return {
      slope: parseFloat(slope.toFixed(4)),
      intercept: parseFloat(intercept.toFixed(4)),
      rSquared: parseFloat(rSquared.toFixed(4)),
      projectedValues: predicted.map(v => parseFloat(v.toFixed(2)))
    }
  }
}

export const forecastingEngine = new ForecastingEngine()
