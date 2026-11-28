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
}
