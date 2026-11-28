import mockUsers from '@/data/mockUsers.json'
import { apiRequest } from '@/services/apiService'
import type { Segment } from '@/types/experiment'

export interface MockUser {
  id: string
  name: string
  country: string
  region: string
  lastLogin: string
  segment?: Segment
  genrePreference?: string[]
}

export interface SignupPayload {
  externalId?: string
  name: string
  email?: string
  password: string
  country: string
  region: string
  language?: string
  deviceType?: 'mobile' | 'tablet' | 'desktop'
}

export interface AuthResponse {
  token: string
  sessionId: string
  user: {
    userId: string
    name: string
    country: string
    region: string
    lastLogin: string
    segment: Segment
    genrePreference: string[]
  }
}

export const authService = {
  listUsers: (): MockUser[] => mockUsers as MockUser[],
  findUser: (id: string): MockUser | undefined =>
    (mockUsers as MockUser[]).find((user) => user.id === id),
  authenticate: (externalId: string, password?: string): Promise<AuthResponse> =>
    apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(password ? { externalId, password } : { externalId }),
    }),
  signup: (payload: SignupPayload): Promise<AuthResponse> =>
    apiRequest<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLocation: (payload: { country: string; region: string; language?: string }): Promise<{ country: string; region: string; language: string }> =>
    apiRequest('/users/me/location', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
}
