interface TemporalResult {
  comparison_type?: string
  dimension?: string
  comparisons?: any[]
  forecasts?: any[]
  attributions?: any[]
  trends?: any[]
  [key: string]: any
}

interface StandardResponse {
  content: string
  citations?: any[]
  artifacts?: any[]
  thinking?: any[]
}

export class ResponseAdapter {
  adaptToPersona(result: TemporalResult, persona: 'quick' | 'detailed' | 'executive'): StandardResponse {
    if (!result) {
      return { content: '' }
    }

    switch (persona) {
      case 'quick':
        return this.formatQuick(result)
      case 'detailed':
        return this.formatDetailed(result)
      case 'executive':
        return this.formatExecutive(result)
      default:
        return this.formatQuick(result)
    }
  }

  private formatQuick(result: TemporalResult): StandardResponse {
    let content = ''

    // Handle comparison results
    if (result.comparisons) {
      content = this.formatQuickComparison(result)
    }
    // Handle forecast results
    else if (result.forecasts) {
      content = this.formatQuickForecast(result)
    }
    // Handle variance results
    else if (result.attributions) {
      content = this.formatQuickVariance(result)
    }
    // Handle trend results
    else if (result.trends || result.data_points) {
      content = this.formatQuickTrend(result)
    }

    return { content }
  }

  private formatQuickComparison(result: TemporalResult): string {
    const top = result.comparisons?.slice(0, 3) || []
    return top.map(c => {
      const trend = c.change_pct > 0 ? '↑' : c.change_pct < 0 ? '↓' : '→'
      return `- **${c.dimension_value}**: ${trend} ${Math.abs(c.change_pct)}% (${c.trend === 'increase' ? '+' : ''}$${Math.abs(c.change_abs).toLocaleString()})`
    }).join('\n')
  }

  private formatQuickForecast(result: TemporalResult): string {
    const forecasts = result.forecasts || []
    if (forecasts.length === 0) return 'No forecast available'
    
    const first = forecasts[0]
    const range = first.confidence_lower && first.confidence_upper
      ? ` (±$${((first.confidence_upper - first.confidence_lower) / 2).toLocaleString()})`
      : ''
    
    return `Forecast next period: **$${first.forecasted_spend?.toLocaleString()}${range}**\n- Based on ${result.historical_periods || 'historical'} periods\n- Trend: ${result.model_info?.trend_detected || 'stable'}`
  }

  private formatQuickVariance(result: TemporalResult): string {
    const top = result.attributions?.slice(0, 3) || []
    return top.map(a => {
      return `- **${a.dimension_value}**: $${Math.abs(a.total_variance).toLocaleString()} variance (${a.primary_driver} driven)`
    }).join('\n')
  }

  private formatQuickTrend(result: TemporalResult): string {
    const trend = result.trendline
    if (!trend) return 'Trend data unavailable'
    
    return `- Trend: ${trend.direction} (${trend.slope > 0 ? '+' : ''}${trend.slope.toFixed(1)}/period)\n- R² = ${trend.r_squared} (${trend.r_squared > 0.8 ? 'strong' : 'moderate'} fit)`
  }

  private formatDetailed(result: TemporalResult): StandardResponse {
    let content = ''

    if (result.comparisons) {
      content = this.formatDetailedComparison(result)
    } else if (result.forecasts) {
      content = this.formatDetailedForecast(result)
    } else if (result.attributions) {
      content = this.formatDetailedVariance(result)
    } else if (result.trends || result.data_points) {
      content = this.formatDetailedTrend(result)
    }

    return { content }
  }

  private formatDetailedComparison(result: TemporalResult): string {
    const items = result.comparisons?.slice(0, 10) || []
    return items.map(c => {
      return `- **${c.dimension_value}**: Period 1 spend was **$${c.period1_spend.toLocaleString()}**, Period 2 was **$${c.period2_spend.toLocaleString()}** (${c.change_pct > 0 ? '+' : ''}$${Math.abs(c.change_abs).toLocaleString()} ${c.trend}). Transactions: ${c.period1_transactions || 0} → ${c.period2_transactions || 0}.`
    }).join('\n')
  }

  private formatDetailedForecast(result: TemporalResult): string {
    const forecasts = result.forecasts || []
    const model = result.model_info || {}
    
    let text = `Using ${model.method || 'statistical'} forecasting on ${result.historical_periods || 'historical'} periods:\n\n`
    
    forecasts.forEach((f: any) => {
      text += `- Period ${f.period}: **$${f.forecasted_spend?.toLocaleString()}**`
      if (f.confidence_lower && f.confidence_upper) {
        text += ` (confidence range: $${f.confidence_lower.toLocaleString()} - $${f.confidence_upper.toLocaleString()})`
      }
      text += '\n'
    })
    
    if (model.seasonality_detected) {
      text += `\n**Note**: Seasonality detected, forecasts adjusted accordingly.`
    }
    
    return text
  }

  private formatDetailedVariance(result: TemporalResult): string {
    const items = result.attributions?.slice(0, 8) || []
    return items.map(a => {
      return `- **${a.dimension_value}**: Total variance **$${Math.abs(a.total_variance).toLocaleString()}** driven primarily by **${a.primary_driver}**. Price effect: $${a.price_effect.toLocaleString()}, Volume effect: $${a.volume_effect.toLocaleString()}.`
    }).join('\n')
  }

  private formatDetailedTrend(result: TemporalResult): string {
    const data = result.data_points || result.trends || []
    const trend = result.trendline
    
    let text = `Analyzed **${data.length}** periods:\n\n`
    
    data.slice(0, 12).forEach((d: any) => {
      text += `- ${d.period}: **$${d.spend?.toLocaleString() || d.metric_value?.toLocaleString()}** (${d.transactions || 0} transactions)\n`
    })
    
    if (trend) {
      const correlation = trend.r_squared > 0.8 ? 'strong' : trend.r_squared > 0.5 ? 'moderate' : 'weak'
      text += `\n**Trend Analysis**: ${trend.direction} trend with slope of ${trend.slope.toFixed(2)}/period, indicating ${correlation} correlation.`
      
      if (trend.projected_next_3) {
        text += `\n\n**Projections**: Next 3 periods forecast at $${trend.projected_next_3.map((p: any) => p.spend.toLocaleString()).join(', $')}.`
      }
    }
    
    return text
  }

  private formatExecutive(result: TemporalResult): StandardResponse {
    let content = ''

    if (result.comparisons) {
      content = this.formatExecutiveComparison(result)
    } else if (result.forecasts) {
      content = this.formatExecutiveForecast(result)
    } else if (result.attributions) {
      content = this.formatExecutiveVariance(result)
    } else if (result.trends || result.data_points) {
      content = this.formatExecutiveTrend(result)
    }

    return { content }
  }

  private formatExecutiveComparison(result: TemporalResult): string {
    const top = result.comparisons?.slice(0, 5) || []
    return top.map(c => {
      const change = c.change_pct > 0 ? '↑' : '↓'
      return `- **${c.dimension_value} — ${change} ${c.change_pct > 0 ? '+' : ''}$${Math.abs(c.change_abs).toLocaleString()}** — Period 1: $${c.period1_spend.toLocaleString()}, Period 2: $${c.period2_spend.toLocaleString()}`
    }).join('\n')
  }

  private formatExecutiveForecast(result: TemporalResult): string {
    const forecasts = result.forecasts || []
    const first = forecasts[0]
    if (!first) return 'No forecast available'
    
    const model = result.model_info || {}
    const trend = model.trend_detected || 'stable'
    
    return `- **$${first.forecasted_spend?.toLocaleString()} forecasted** — Next period projection ${first.confidence_lower ? `(confidence: $${first.confidence_lower.toLocaleString()}-$${first.confidence_upper?.toLocaleString()})` : ''}\n- **${trend} trend** — Based on ${result.historical_periods || 0}-period analysis${model.seasonality_detected ? ', adjusted for seasonality' : ''}\n- **${forecasts.length}-period outlook** — ${forecasts.map((f: any) => `$${f.forecasted_spend?.toLocaleString()}`).join(', ')}`
  }

  private formatExecutiveVariance(result: TemporalResult): string {
    const top = result.attributions?.slice(0, 5) || []
    return top.map(a => {
      return `- **${a.dimension_value} — $${Math.abs(a.total_variance).toLocaleString()} variance** — ${a.primary_driver}-driven, requires ${a.total_variance > 0 ? 'cost control review' : 'volume increase investigation'}`
    }).join('\n')
  }

  private formatExecutiveTrend(result: TemporalResult): string {
    const trend = result.trendline
    const data = result.data_points || result.trends || []
    
    if (!trend) return 'Trend analysis unavailable'
    
    const direction = trend.direction === 'increasing' ? '↑' : trend.direction === 'decreasing' ? '↓' : '→'
    const quality = trend.r_squared > 0.8 ? 'high confidence' : trend.r_squared > 0.5 ? 'moderate confidence' : 'low confidence'
    
    return `- **${direction} ${trend.direction} trend** — Slope of ${Math.abs(trend.slope).toFixed(1)}/period, ${quality}\n- **${data.length} periods analyzed** — Recent: $${data[data.length - 1]?.spend?.toLocaleString() || data[data.length - 1]?.metric_value?.toLocaleString()}\n- **Projection** — Next 3 periods: ${trend.projected_next_3?.map((p: any) => `$${p.spend.toLocaleString()}`).join(', ')}`
  }

  formatCitations(result: TemporalResult): any[] {
    // Convert data sources to citations format
    const citations = []
    
    if (result.comparisons && result.comparisons.length > 0) {
      citations.push({
        number: 1,
        source: 'baanspending',
        recordId: 0,
        field: result.dimension || 'temporal_comparison',
        value: `${result.comparisons.length} items analyzed`,
        relevanceScore: 0.9,
        confidenceScore: 0.9
      })
    }
    
    return citations
  }

  formatArtifacts(result: TemporalResult): any[] {
    // Format as artifacts for side panel
    const artifacts = []
    
    if (result.comparisons || result.forecasts || result.attributions) {
      artifacts.push({
        type: 'data',
        title: 'Temporal Analysis Results',
        data: result
      })
    }
    
    return artifacts
  }
}

export const responseAdapter = new ResponseAdapter()
