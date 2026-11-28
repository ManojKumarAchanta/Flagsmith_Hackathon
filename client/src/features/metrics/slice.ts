import { createSlice } from '@reduxjs/toolkit'
import type { MetricEvent } from '@/types/metrics'

export interface MetricsState {
  events: MetricEvent[]
  sessionId: string
  sessionStartedAt: number
  activeMilliseconds: number
  lastActiveAt: string
}

const sessionId = localStorage.getItem('stage-session-id') ?? crypto.randomUUID()
const savedEvents = localStorage.getItem('stage-metrics')
let parsedEvents: MetricEvent[] = []
if (savedEvents) {
  try { parsedEvents = JSON.parse(savedEvents) as MetricEvent[] } catch { parsedEvents = [] }
}
const initialState: MetricsState = {
  events: parsedEvents,
  sessionId,
  sessionStartedAt: Date.now(),
  activeMilliseconds: 0,
  lastActiveAt: new Date().toISOString(),
}

const metricsSlice = createSlice({
  name: 'metrics',
  initialState,
  reducers: {
    recordEvent: (state, action: { payload: MetricEvent }) => {
      state.events.push(action.payload)
      state.lastActiveAt = action.payload.timestamp
    },
    setSessionId: (state, action: { payload: string }) => {
      state.sessionId = action.payload
      state.sessionStartedAt = Date.now()
      localStorage.setItem('stage-session-id', action.payload)
    },
    addActiveTime: (state, action: { payload: number }) => {
      state.activeMilliseconds += action.payload
      state.lastActiveAt = new Date().toISOString()
    },
  },
})

export const { recordEvent, addActiveTime, setSessionId } = metricsSlice.actions
export default metricsSlice.reducer
