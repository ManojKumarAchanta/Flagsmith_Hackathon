import { apiRequest } from '@/services/apiService'
import type { Segment } from '@/types/experiment'

export interface AdminUserSummary {
  externalId: string
  name: string
  email: string | null
  country: string
  region: string
  language: string
  deviceType: 'mobile' | 'tablet' | 'desktop'
  segment: Segment
  isActive: boolean
  isAdmin: boolean
  hasPassword: boolean
  lastLoginAt: string | null
  bucket: number
  genrePreference: string[]
  sessionCount: number
  totalActiveSeconds: number
  eventCount: number
  lastEventAt: string | null
}

export interface AdminUsersResponse {
  users: AdminUserSummary[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  summary: {
    totalUsers: number
    activeUsers: number
    treatmentUsers: number
    controlUsers: number
    outsideUsers: number
  }
}

export interface AdminUserActivityResponse {
  user: Omit<AdminUserSummary, 'sessionCount' | 'totalActiveSeconds' | 'eventCount' | 'lastEventAt'>
  stats: {
    sessionCount: number
    totalActiveSeconds: number
    eventCount: number
    impressionCount: number
    clickCount: number
    detailOpenCount: number
  }
  sessions: Array<{
    sessionId: string
    segment: Segment
    startedAt: string
    endedAt: string | null
    activeSeconds: number
    deviceType: string
  }>
  events: Array<{
    eventId: string
    sessionId: string
    eventType: string
    railId: string | null
    itemKey: string | null
    mediaType: string | null
    occurredAt: string
    metadata: Record<string, unknown> | null
  }>
}

export interface ListAdminUsersParams {
  page?: number
  limit?: number
  segment?: Segment | ''
  isActive?: 'true' | 'false' | ''
  region?: string
  search?: string
}

export const adminService = {
  listUsers: (adminKey: string, params: ListAdminUsersParams = {}): Promise<AdminUsersResponse> => {
    const query = new URLSearchParams()
    if (params.page) query.set('page', String(params.page))
    if (params.limit) query.set('limit', String(params.limit))
    if (params.segment) query.set('segment', params.segment)
    if (params.isActive) query.set('isActive', params.isActive)
    if (params.region) query.set('region', params.region)
    if (params.search?.trim()) query.set('search', params.search.trim())
    const suffix = query.toString() ? `?${query.toString()}` : ''
    return apiRequest<AdminUsersResponse>(`/admin/users${suffix}`, {
      headers: { 'X-Admin-Key': adminKey },
    })
  },

  getUserActivity: (adminKey: string, userId: string, limit = 50): Promise<AdminUserActivityResponse> =>
    apiRequest<AdminUserActivityResponse>(`/admin/users/${encodeURIComponent(userId)}/activity?limit=${limit}`, {
      headers: { 'X-Admin-Key': adminKey },
    }),

  getAnalyticsOverview: (adminKey: string): Promise<{
    treatment: { users: string; sessions: string; active_seconds: string; impressions: string; clicks: string; detail_opens: string } | null
    control: { users: string; sessions: string; active_seconds: string; impressions: string; clicks: string; detail_opens: string } | null
    ctr: { treatment: number | null; control: number | null }
    engagementSecondsPerUser: { treatment: number; control: number }
    upliftMultiple: number | null
    targetMultiple: number
  }> =>
    apiRequest('/analytics/overview', {
      headers: { 'X-Admin-Key': adminKey },
    }),

  getAnalyticsFunnel: (adminKey: string): Promise<{
    rows: Array<{ segment: Segment; event_type: string; count: string }>
  }> =>
    apiRequest('/analytics/funnel', {
      headers: { 'X-Admin-Key': adminKey },
    }),

  getAnalyticsByRail: (adminKey: string): Promise<{
    rows: Array<{ rail_id: string; segment: Segment; country: string; impressions: string; clicks: string; ctr: number | null; detail_opens: string }>
  }> =>
    apiRequest('/analytics/by-rail', {
      headers: { 'X-Admin-Key': adminKey },
    }),

  getAnalyticsByCountry: (adminKey: string): Promise<{
    rows: Array<{ country: string; segment: Segment; events: string; impressions: string; clicks: string }>
  }> =>
    apiRequest('/analytics/by-country', {
      headers: { 'X-Admin-Key': adminKey },
    }),

  triggerJob: (
    adminKey: string,
    task: 'seed_catalogue' | 'onboard_users' | 'rollout' | 'flagsmith_sync' | 'recompute_scores' | 'refresh_active' | 'refresh_analytics',
    payload: Record<string, unknown> = {},
  ): Promise<{ jobId: string }> =>
    apiRequest('/admin/jobs', {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey },
      body: JSON.stringify({ task, payload }),
    }),

  getJobStatus: (adminKey: string, jobId: string): Promise<{
    id: string
    task: string
    status: 'queued' | 'running' | 'completed' | 'failed'
    result: Record<string, unknown> | null
    error: string | null
  }> =>
    apiRequest(`/admin/jobs/${encodeURIComponent(jobId)}`, {
      headers: { 'X-Admin-Key': adminKey },
    }),

  runRollout: (
    adminKey: string,
    payload: { base: 'total' | 'active'; treatmentPct: number; controlPct: number; dryRun?: boolean },
  ): Promise<{ dryRun?: boolean; treatment?: number; control?: number; outside?: number; jobId?: string }> =>
    apiRequest('/admin/rollout', {
      method: 'POST',
      headers: { 'X-Admin-Key': adminKey },
      body: JSON.stringify(payload),
    }),

  getRolloutStatus: (adminKey: string): Promise<{
    segments: Array<{ segment: Segment; users: string; active_users: string; inactive_users: string }>
    lastFlagsmithSync: { status: string; result: Record<string, unknown> | null; error: string | null; updated_at: string } | null
  }> =>
    apiRequest('/analytics/rollout-status', {
      headers: { 'X-Admin-Key': adminKey },
    }),

  getHealth: (): Promise<{ status: string; database: string; flagsmith: string; version: string }> =>
    apiRequest('/health'),
}
