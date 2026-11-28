export const appConfig = {
  logoText: 'ZUVIRA',
  fallbackOverview: 'No description is available for this title.',
  metricsBatchSize: 20,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL as string | undefined,
  engagementHeartbeatMs: 15000,
  idleThresholdMs: 60000,
  tileImpressionHoldMs: 500,
  tileImpressionVisibleRatio: 0.5,
  impressionDebounceMs: 300,
  analyticsAccess: ['treatment', 'control', 'outside'],
  upliftTarget: 10,
  countryNames: {
    IN: 'India', US: 'United States', KR: 'South Korea', JP: 'Japan',
    FR: 'France', ES: 'Spain', BR: 'Brazil', MX: 'Mexico',
  } as Record<string, string>,
  tilesPerView: { mobile: 3, tablet: 4, desktop: 6, wide: 8 },
  endpoints: {
    metrics: import.meta.env.VITE_METRICS_ENDPOINT as string | undefined,
  },
}
