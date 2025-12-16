# Temporal Analytics System - Rollout Guide

## Overview
The Temporal Analytics System adds advanced time-series analysis, forecasting, and multi-dimensional trend analysis to FinSight. It operates in parallel with the existing Mastra orchestrator system, with safe fallback mechanisms.

## Architecture

### Components
1. **12 Vercel AI SDK Tools**
   - Comparative: `periodOverPeriodComparison`, `multiPeriodTrendline`
   - Dimensional: `dimensionalTrendAnalysis`, `crossDimensionalCorrelation`, `supplierCommodityEvolution`, `hierarchicalDecomposition`
   - Variance: `varianceAttribution`, `budgetVsForecastAnalysis`, `anomalyExplainer`
   - Forecasting: `timeSeriesForecast`, `seasonalityDetector`, `scenarioModeler`

2. **3 Supporting Services**
   - `TemporalCalculator`: MoM, QoQ, YoY calculations, trend identification
   - `VarianceAnalyzer`: Price-volume-mix decomposition, anomaly detection
   - `ForecastingEngine`: Exponential smoothing, regression, seasonality detection

3. **Integration Layer**
   - `TemporalIntegration`: Query router and orchestrator
   - `ResponseAdapter`: Persona-specific formatting (Quick, Analyst, Executive)

4. **Safety Mechanisms**
   - Feature flags (default: OFF)
   - Try/catch error handling
   - Automatic fallback to Mastra orchestrator
   - Response format compatibility layer

## Feature Flags

### Environment Variables
```bash
# Main toggle - must be enabled for any temporal features
ENABLE_ADVANCED_TEMPORAL=true

# Individual feature toggles (all require ADVANCED_TEMPORAL=true)
ENABLE_FORECASTING=true
ENABLE_VARIANCE_ATTRIBUTION=true
ENABLE_MULTI_DIMENSIONAL_TRENDS=true
ENABLE_SCENARIO_PLANNING=true
```

### Default State
**ALL FLAGS DEFAULT TO FALSE** - Temporal system is completely disabled unless explicitly enabled.

### Rollout Strategy

#### Stage 1: Internal Testing (Current)
```bash
# Enable only core temporal features
ENABLE_ADVANCED_TEMPORAL=true
```
- Test: Q3 vs Q4 comparisons, MoM/YoY queries
- Expected: Temporal system handles comparison queries, others fall back to Mastra

#### Stage 2: Forecasting Beta
```bash
ENABLE_ADVANCED_TEMPORAL=true
ENABLE_FORECASTING=true
```
- Test: "Forecast next 3 months", "Predict Q1 spending"
- Expected: Time series forecasts with confidence intervals

#### Stage 3: Variance Analysis
```bash
ENABLE_ADVANCED_TEMPORAL=true
ENABLE_VARIANCE_ATTRIBUTION=true
```
- Test: "Why did spending change?", "What drove the variance?"
- Expected: Price-volume-mix decomposition, anomaly explanations

#### Stage 4: Multi-Dimensional
```bash
ENABLE_ADVANCED_TEMPORAL=true
ENABLE_MULTI_DIMENSIONAL_TRENDS=true
```
- Test: "Trends by supplier and commodity", "HFM entity evolution"
- Expected: Cross-dimensional correlation analysis

#### Stage 5: Full Rollout
```bash
ENABLE_ADVANCED_TEMPORAL=true
ENABLE_FORECASTING=true
ENABLE_VARIANCE_ATTRIBUTION=true
ENABLE_MULTI_DIMENSIONAL_TRENDS=true
ENABLE_SCENARIO_PLANNING=true
```

## Testing Guide

### Regression Testing (Flags OFF - Default)
**All existing queries should work unchanged**

Test these queries with ALL flags disabled:
1. "Top 10 suppliers by spend"
2. "Show Asheville overhead breakdown"
3. "Professional Services spending by cost center"
4. "Who are the top commodities?"
5. "P2P match rate for Q4"

**Expected**: All queries route through Mastra orchestrator, zero temporal system involvement.

### Temporal Query Testing (Flags ON)

#### With `ENABLE_ADVANCED_TEMPORAL=true`

**Comparison Queries:**
- "Compare Q3 vs Q4 2024 spending"
- "MoM change for Professional Services"
- "YoY growth for Asheville facility"

**Expected**: Temporal system detects comparison patterns, returns period-over-period analysis

**Trend Queries:**
- "Show spending trends over last 12 months"
- "Professional Services evolution over time"

**Expected**: Multi-period trendline with regression analysis

#### With `ENABLE_FORECASTING=true`

**Forecast Queries:**
- "Forecast next 3 months spending"
- "Predict Q1 2025 Professional Services spend"

**Expected**: Time series forecast with confidence intervals, seasonality detection

#### With `ENABLE_VARIANCE_ATTRIBUTION=true`

**Variance Queries:**
- "Why did Q4 spending increase?"
- "What drove the variance in Professional Services?"
- "Explain the spending spike in December"

**Expected**: Price-volume-mix decomposition, primary driver identification

#### With `ENABLE_MULTI_DIMENSIONAL_TRENDS=true`

**Multi-Dimensional Queries:**
- "Trends by supplier and commodity"
- "Cross-dimensional analysis for Asheville"
- "HFM entity evolution by cost center"

**Expected**: Dimensional trend analysis, correlation matrices

## Query Detection Patterns

The temporal system detects these patterns:

### Comparison Keywords
- `Q[1-4] vs Q[1-4]`, `quarter.*compar`
- `mom`, `month.*month`
- `yoy`, `year.*year`
- `compare.*period`

### Forecasting Keywords
- `forecast`, `predict`
- `next.*month`, `next.*quarter`
- `project`, `future.*spend`

### Variance Keywords
- `variance`, `why.*change`
- `what.*driv`, `attribution`
- `anomal`, `spike`, `drop`

### Dimensional Keywords
- `by.*and`, `across.*dimension`
- `hfm.*entity.*commodity`
- `supplier.*commodity.*trend`

### Trend Keywords
- `trend`, `pattern`
- `seasonalit`, `evolution`
- `over.*time`

## Error Handling & Fallback

### Automatic Fallback Scenarios
1. **Feature Flag Disabled**: Returns `null`, uses Mastra
2. **Query Not Recognized**: Returns `null`, uses Mastra
3. **Tool Execution Error**: Catches exception, logs, returns `null`, uses Mastra
4. **Insufficient Data**: Tool returns error object, system falls back

### Monitoring
Check logs for these indicators:
```
[Temporal System] Error, falling back to standard system: <error>
[Temporal Comparison] Query: "<query>"
[Temporal Comparison] New system returned: SUCCESS | FALLBACK
```

## Response Format Compatibility

### Persona Adaptations

**Quick Answer**: Bullet points, top 3 items, concise metrics
```
- Professional Services: ↑ 15.3% (+$1.2M)
- Office Supplies: ↓ 8.1% (-$450K)
```

**Analyst**: Detailed analysis, 8-10 items, full context
```
- Professional Services: Period 1 spend was $7.8M, Period 2 was $9.0M 
  (+15.3% change, $1.2M increase). Transactions: 145 → 178.
```

**Executive**: Board-ready format, bold numbers, slide notes style
```
- Professional Services — ↑15.3% (+$1.2M) — Period 1: $7.8M, Period 2: $9.0M
- Trend: increasing — Based on 12-period analysis, adjusted for seasonality
```

### Data Injection
Temporal results are injected as:
```javascript
mastraResult.temporalInsights = adaptedResponse.content
mastraResult.temporalData = temporalResult
```

This preserves all existing Mastra data while adding temporal insights.

## Performance Expectations

### With Temporal System Enabled
- **Query Detection**: <50ms (regex patterns)
- **Tool Execution**: 200-500ms (database queries)
- **Response Formatting**: <100ms
- **Total Overhead**: ~300-650ms

### Fallback Performance
- **When Disabled**: 0ms overhead (short-circuit at feature flag check)
- **On Error**: ~50ms (try/catch overhead only)

## Database Tables

### Core Tables (Already Exist)
- `baanspending`: Source data for all analysis
- `procurement_to_pay`: P2P reconciliation data

### New Tables (Created by Setup)
- `temporal_forecasts`: Stores generated forecasts
- `dimensional_trends`: Caches dimensional analysis
- `variance_attribution`: Saves variance decompositions

**Note**: Tables are created on-demand, no migration required.

## Security & Data Privacy

### Data Access
- Temporal system uses **same database permissions** as Mastra
- No new data sources or external APIs
- All queries respect existing row-level security

### Sensitive Data
- No PII in temporal tables
- Financial data aggregated only
- Same citation/audit trail as existing system

## Troubleshooting

### Issue: Temporal queries not working
**Check:**
1. Feature flags enabled? (`ENABLE_ADVANCED_TEMPORAL=true`)
2. Query contains temporal keywords? (see patterns above)
3. Check logs for `[Temporal System]` entries
4. Verify database connection

### Issue: Getting Mastra responses for temporal queries
**Likely Cause:**
1. Feature flag disabled (working as designed)
2. Query pattern not recognized (add more keywords)
3. Error occurred (check logs for exception)

### Issue: Incomplete or wrong data
**Check:**
1. Data available for requested period? (2023-2024, Q1-Q2 2025)
2. Dimension values correct? (supplier names, commodities)
3. Sufficient history? (forecasting needs 3+ periods)

## Next Steps

### Immediate (Stage 1)
- [x] Enable `ENABLE_ADVANCED_TEMPORAL=true` in staging
- [ ] Test 10 comparison queries
- [ ] Verify fallback works when flag disabled
- [ ] Monitor logs for errors

### Short-term (Stage 2-4)
- [ ] Enable forecasting, test predictions
- [ ] Enable variance analysis, test decomposition
- [ ] Enable multi-dimensional, test correlations
- [ ] Performance testing with concurrent queries

### Long-term (Stage 5)
- [ ] Full rollout to production
- [ ] User feedback collection
- [ ] Feature enhancement based on usage
- [ ] Add more forecasting models (ARIMA, Prophet)

## Support & Contact

For issues or questions:
1. Check logs: `/tmp/logs/Frontend_*.log`
2. Review this guide: `lib/temporal-analytics/ROLLOUT.md`
3. Code: `lib/temporal-analytics/` directory
4. Integration: `app/api/chat/analyst/route.ts` (lines 79-120)
