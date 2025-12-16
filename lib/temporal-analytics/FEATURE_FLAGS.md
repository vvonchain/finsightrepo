# Temporal Analytics Feature Flags

## Environment Variables

Add these to your `.env` or `.env.local` file to enable temporal analytics features:

```bash
# Temporal Analytics Feature Flags (default: false)
ENABLE_FORECASTING=false
ENABLE_DIMENSIONAL_TRENDS=false
ENABLE_VARIANCE_ATTRIBUTION=false
ENABLE_ADVANCED_TEMPORAL=false
ENABLE_SCENARIO_PLANNING=false
```

## Features

### ENABLE_FORECASTING
- Time series forecasting for spend predictions
- Seasonality detection
- Confidence intervals
- Scenario modeling

### ENABLE_DIMENSIONAL_TRENDS
- Multi-dimensional trend analysis (HFM Entity, Cost Group, etc.)
- Cross-dimensional correlations
- Hierarchical decomposition
- Supplier-commodity evolution tracking

### ENABLE_VARIANCE_ATTRIBUTION
- Price-volume-mix variance decomposition
- Budget vs Forecast vs Actual analysis
- Anomaly explanation and root cause analysis

### ENABLE_ADVANCED_TEMPORAL
- Master switch for all quarter/month comparisons
- MoM, QoQ, YoY calculations
- Period-over-period analysis

### ENABLE_SCENARIO_PLANNING
- What-if analysis
- Sensitivity modeling
- Impact projections

## Rollout Strategy

1. **Phase 1**: Enable `ENABLE_ADVANCED_TEMPORAL=true` (basic temporal queries)
2. **Phase 2**: Enable `ENABLE_FORECASTING=true` (forecasting capabilities)
3. **Phase 3**: Enable `ENABLE_DIMENSIONAL_TRENDS=true` (multi-dimensional analysis)
4. **Phase 4**: Enable all flags (full rollout)
