import mockUsers from '@/data/mockUsers.json'

export interface MockUser {
  id: string
  name: string
  country: string
  region: string
  lastLogin: string
}

export const authService = {
  listUsers: (): MockUser[] => mockUsers as MockUser[],
  findUser: (id: string): MockUser | undefined =>
    (mockUsers as MockUser[]).find((user) => user.id === id),
}
