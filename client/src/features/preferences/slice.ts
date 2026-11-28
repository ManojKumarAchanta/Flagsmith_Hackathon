import { createSlice } from '@reduxjs/toolkit'

interface PreferencesState {
  genreIds: number[]
  popupShown: boolean
}

const saved = localStorage.getItem('stage-preferences')
const initialState: PreferencesState = saved
  ? JSON.parse(saved) as PreferencesState
  : { genreIds: [], popupShown: false }

const preferencesSlice = createSlice({
  name: 'preferences',
  initialState,
  reducers: {
    setGenrePreference: (state, action: { payload: number[] }) => {
      state.genreIds = action.payload
      state.popupShown = true
      localStorage.setItem('stage-preferences', JSON.stringify(state))
    },
    dismissGenrePopup: (state) => {
      state.popupShown = true
      localStorage.setItem('stage-preferences', JSON.stringify(state))
    },
  },
})

export const { setGenrePreference, dismissGenrePopup } = preferencesSlice.actions
export default preferencesSlice.reducer
