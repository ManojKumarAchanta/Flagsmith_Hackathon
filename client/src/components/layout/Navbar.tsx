import { Link, useNavigate } from 'react-router-dom'
import { appConfig } from '@/config/app.config'
import { useAppDispatch, useAppSelector } from '@/app/hooks'
import { logout } from '@/features/auth/slice'

export function Navbar() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const user = useAppSelector((state) => state.auth.user)
  return (
    <nav className="fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between bg-gradient-to-b from-black px-4 md:px-8">
      <Link to="/" className="text-2xl font-black text-primary">{appConfig.logoText}</Link>
      <div className="flex items-center gap-4">
        <Link to="/search" className="text-sm hover:text-muted">Search</Link>
        <Link to="/analytics" className="hidden text-sm hover:text-muted sm:block">Analytics</Link>
        <Link to="/admin/users" className="text-sm hover:text-muted">Users & Activity</Link>
        {user && <button onClick={() => { dispatch(logout()); navigate('/login') }} className="rounded-full bg-elevated px-3 py-1 text-sm">{user.name}</button>}
      </div>
    </nav>
  )
}
