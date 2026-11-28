import { Navigate, useRoutes } from 'react-router-dom'
import { useAppSelector } from './hooks'
import { Login } from '@/pages/Login'
import { Home } from '@/pages/Home'
import { Search } from '@/pages/Search'
import { Analytics } from '@/pages/Analytics'
import { AdminUsers } from '@/pages/AdminUsers'
import { NotFound } from '@/pages/NotFound'

export function AppRoutes() {
  const authenticated = useAppSelector((state) => state.auth.isAuthenticated)
  return useRoutes([
    { path: '/login', element: <Login /> },
    { path: '/', element: authenticated ? <Home /> : <Navigate to="/login" replace /> },
    { path: '/search', element: authenticated ? <Search /> : <Navigate to="/login" replace /> },
    { path: '/analytics', element: authenticated ? <Analytics /> : <Navigate to="/login" replace /> },
    { path: '/admin/users', element: <AdminUsers /> },
    { path: '*', element: <NotFound /> },
  ])
}
