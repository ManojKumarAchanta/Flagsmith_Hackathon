import { configureStore } from '@reduxjs/toolkit'
import authReducer from '@/features/auth/slice'
import catalogueReducer from '@/features/catalogue/slice'
import experimentReducer from '@/features/experiment/slice'
import preferencesReducer from '@/features/preferences/slice'
import metricsReducer from '@/features/metrics/slice'
import { metricsListener } from '@/features/metrics/listeners'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    catalogue: catalogueReducer,
    experiment: experimentReducer,
    preferences: preferencesReducer,
    metrics: metricsReducer,
  },
  middleware: (getDefault) => getDefault().prepend(metricsListener.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
