# Metrics schema

Every event follows this TypeScript shape:

```ts
{
  eventId: string
  timestamp: string
  userId: string
  sessionId: string
  segment: 'treatment' | 'control'
  country: string
  region: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  eventType: string
  railId?: string
  railTitle?: string
  railPosition?: number
  tilePosition?: number
  itemKey?: string
  mediaType?: string
  genreIds: number[]
  metadata?: Record<string, string | number | boolean>
}
```

Set `VITE_METRICS_ENDPOINT` to POST batches. With no endpoint, batches are logged to the browser console.
