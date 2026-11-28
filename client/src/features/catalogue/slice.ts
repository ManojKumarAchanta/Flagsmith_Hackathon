import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import type { CatalogueItem } from '@/types/catalogue'
import { loadCatalogue } from '@/services/catalogueService'

export const fetchCatalogue = createAsyncThunk('catalogue/fetch', loadCatalogue)

interface CatalogueState {
  items: CatalogueItem[]
  status: 'idle' | 'loading' | 'succeeded' | 'failed'
  detailItem: CatalogueItem | null
}

const initialState: CatalogueState = { items: [], status: 'idle', detailItem: null }

const catalogueSlice = createSlice({
  name: 'catalogue',
  initialState,
  reducers: {
    openDetail: (state, action: { payload: CatalogueItem }) => { state.detailItem = action.payload },
    closeDetail: (state) => { state.detailItem = null },
  },
  extraReducers: (builder) => {
    builder.addCase(fetchCatalogue.pending, (state) => { state.status = 'loading' })
      .addCase(fetchCatalogue.fulfilled, (state, action) => { state.items = action.payload; state.status = 'succeeded' })
      .addCase(fetchCatalogue.rejected, (state) => { state.status = 'failed' })
  },
})

export const { openDetail, closeDetail } = catalogueSlice.actions
export default catalogueSlice.reducer
