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
  authenticate: (externalId: string): Promise<AuthResponse> =>
    apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ externalId }),
    }),
}
