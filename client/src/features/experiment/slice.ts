import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { ExperimentConfig, Segment } from '@/types/experiment'
import { defaultExperimentConfig } from '@/config/defaultExperimentConfig'
import { flagsmithService, type FlagsmithTraits } from '@/services/flagsmithService'

export const resolveExperiment = createAsyncThunk(
  'experiment/resolve',
  async (payload: { userId: string; traits: FlagsmithTraits }) =>
    flagsmithService.initialize(payload.userId, payload.traits),
)

interface ExperimentState {
  segment: Segment
  config: ExperimentConfig
  status: 'idle' | 'loading' | 'succeeded' | 'failed'
}

const initialState: ExperimentState = {
  segment: 'outside',
  config: defaultExperimentConfig,
  status: 'idle',
}

const experimentSlice = createSlice({
  name: 'experiment',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(resolveExperiment.pending, (state) => { state.status = 'loading' })
      .addCase(resolveExperiment.fulfilled, (state, action) => {
        state.segment = action.payload.segment
        state.config = action.payload.config
        state.status = 'succeeded'
      })
      .addCase(resolveExperiment.rejected, (state) => { state.segment = 'outside'; state.status = 'failed' })
  },
})

export default experimentSlice.reducer
