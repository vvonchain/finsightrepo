# Temporal Analytics System

## Overview
Advanced temporal analysis, forecasting, and multi-dimensional trend analytics for FinSight platform.

## Architecture

### Agents (Mastra)
- **Temporal Intelligence Agent**: Orchestrator that routes temporal queries
- **Forecasting Agent**: Time series forecasting and predictions
- **Trend Analysis Agent**: MoM, QoQ, YoY trend detection
- **Dimensional Drill-Down Agent**: Multi-dimensional temporal analysis
- **Variance Attribution Agent**: Root cause analysis for variances
- **Scenario Planning Agent**: What-if analysis and sensitivity modeling

### Tools (Vercel AI SDK)
- **Forecasting Tools**: timeSeriesForecast, seasonalityDetector, scenarioModeler
- **Dimensional Tools**: dimensionalTrendAnalysis, hierarchicalDecomposition, crossDimensionalCorrelation, supplierCommodityEvolution
- **Variance Tools**: varianceAttribution, budgetVsForecastAnalysis, anomalyExplainer
- **Comparative Tools**: periodOverPeriodComparison, multiPeriodTrendline

### Services
- **TemporalCalculator**: MoM, YoY, variance calculations
- **ForecastingEngine**: Statistical forecasting models
- **VarianceAnalyzer**: Price-volume-mix decomposition

## Integration
Uses feature flags for gradual rollout. Isolated from existing system to prevent breaking changes.

## Database Tables
- `temporal_forecasts`: Forecast data with confidence intervals
- `dimensional_trends`: Multi-dimensional trend metrics
- `variance_attribution`: Variance decomposition data
