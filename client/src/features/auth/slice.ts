import { createSlice } from '@reduxjs/toolkit'
import type { MockUser } from '@/services/authService'

interface AuthState {
  user: MockUser | null
  isAuthenticated: boolean
  token: string | null
}

const saved = localStorage.getItem('stage-auth')
const initialState: AuthState = saved
  ? { user: JSON.parse(saved) as MockUser, isAuthenticated: true, token: localStorage.getItem('stage-token') }
  : { user: null, isAuthenticated: false, token: null }

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login: (state, action: { payload: { user: MockUser; token?: string } }) => {
      state.user = action.payload.user
      state.isAuthenticated = true
      state.token = action.payload.token ?? null
      localStorage.setItem('stage-auth', JSON.stringify(action.payload.user))
      if (action.payload.token) localStorage.setItem('stage-token', action.payload.token)
    },
    updateUserLocation: (state, action: { payload: { country: string; region: string } }) => {
      if (!state.user) return
      state.user = { ...state.user, country: action.payload.country, region: action.payload.region }
      localStorage.setItem('stage-auth', JSON.stringify(state.user))
    },
    logout: (state) => {
      state.user = null
      state.isAuthenticated = false
      state.token = null
      localStorage.removeItem('stage-auth')
      localStorage.removeItem('stage-token')
      localStorage.removeItem('stage-session-id')
    },
  },
})

export const { login, updateUserLocation, logout } = authSlice.actions
export default authSlice.reducer
