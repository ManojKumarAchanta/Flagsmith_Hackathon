import { createSlice } from '@reduxjs/toolkit'
import type { MockUser } from '@/services/authService'

interface AuthState {
  user: MockUser | null
  isAuthenticated: boolean
}

const saved = localStorage.getItem('stage-auth')
const initialState: AuthState = saved
  ? { user: JSON.parse(saved) as MockUser, isAuthenticated: true }
  : { user: null, isAuthenticated: false }

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login: (state, action: { payload: MockUser }) => {
      state.user = action.payload
      state.isAuthenticated = true
      localStorage.setItem('stage-auth', JSON.stringify(action.payload))
    },
    logout: (state) => {
      state.user = null
      state.isAuthenticated = false
      localStorage.removeItem('stage-auth')
    },
  },
})

export const { login, logout } = authSlice.actions
export default authSlice.reducer
