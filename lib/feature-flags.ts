export const TEMPORAL_FEATURES = {
  FORECASTING: process.env.ENABLE_FORECASTING === 'true',
  MULTI_DIMENSIONAL_TRENDS: process.env.ENABLE_MULTI_DIMENSIONAL_TRENDS === 'true',
  VARIANCE_ATTRIBUTION: process.env.ENABLE_VARIANCE_ATTRIBUTION === 'true',
  ADVANCED_TEMPORAL: process.env.ENABLE_ADVANCED_TEMPORAL === 'true',
  SCENARIO_PLANNING: process.env.ENABLE_SCENARIO_PLANNING === 'true'
} as const

export function isTemporalFeatureEnabled(feature: keyof typeof TEMPORAL_FEATURES): boolean {
  return TEMPORAL_FEATURES[feature] === true
}

export function areAllTemporalFeaturesEnabled(): boolean {
  return Object.values(TEMPORAL_FEATURES).every(flag => flag === true)
}

export function getEnabledTemporalFeatures(): string[] {
  return Object.entries(TEMPORAL_FEATURES)
    .filter(([_, enabled]) => enabled)
    .map(([feature]) => feature)
}
