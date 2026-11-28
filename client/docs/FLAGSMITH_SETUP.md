# Flagsmith setup

Set `VITE_FLAGSMITH_ENVIRONMENT_ID` in a local `.env`; never commit it.

Create feature `dynamic_rails_experiment` with multivariate variants `treatment` and `control`, plus a default value of `outside`. Allocate the requested split (for example 10% treatment, 10% control, 80% default outside). The app resolves the active variant at login and reads it from Redux.

Create JSON feature `experiment_config` with:

```json
{
  "activeWindowDays": 15,
  "metricsEnabledSegments": ["treatment", "control"],
  "railsOverrides": {},
  "genrePopup": { "enabled": true, "showOncePerUser": true, "maxSelections": 3 },
  "tileHoverDelayMs": 300,
  "railTileLimit": 20,
  "comingSoonCheck": true
}
```

Identify users with their mock or real user ID and send traits:

- `country`
- `region`
- `lastLogin` as ISO 8601
- `isActive`
- `platform`
- `genrePreference`

Optionally add an active-user segment rule: `isActive` is true. If Flagsmith is unreachable or no environment key is configured, the app fails safe to `outside` and disables metrics.
