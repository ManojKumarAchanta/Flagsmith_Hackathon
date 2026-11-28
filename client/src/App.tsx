import { useEffect } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { store } from '@/app/store'
import { AppRoutes } from '@/app/routes'
import { flagsmithService } from '@/services/flagsmithService'

export default function App() {
  useEffect(() => {
    void flagsmithService.initTheme()
  }, [])

  return (
    <Provider store={store}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </Provider>
  )
}
