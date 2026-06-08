import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const NAV_LINKS = [
  { to: '/dashboard',   label: '🏠 Dashboard'   },
  { to: '/grupos',      label: '👥 Grupos'      },
  { to: '/pronosticos', label: '🔮 Pronósticos' },
]

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <header className="fixed top-0 inset-x-0 z-50 glass border-b border-white/10">
      <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center gap-6">

        {/* Logo */}
        <NavLink
          to="/dashboard"
          className="shrink-0 text-lg font-bold bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent select-none"
        >
          ⚽ Prode
        </NavLink>

        {/* Separador */}
        <span className="h-5 w-px bg-white/10 shrink-0" />

        {/* Links principales */}
        <ul className="flex items-center gap-1 flex-1">
          {NAV_LINKS.map(({ to, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'text-slate-400 hover:text-white hover:bg-white/5'
                  }`
                }
              >
                {label}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Admin link — separado con barra */}
        {user?.role === 'admin' && (
          <>
            <span className="h-5 w-px bg-white/10 shrink-0" />
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `shrink-0 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 border ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'text-amber-400 border-amber-500/25 hover:bg-amber-500/10'
                }`
              }
            >
              ⚙️ Admin
            </NavLink>
          </>
        )}

        {/* Separador */}
        <span className="h-5 w-px bg-white/10 shrink-0" />

        {/* Usuario + logout */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm text-slate-400 hidden md:block max-w-[140px] truncate">
            {user?.name}
            {user?.role === 'admin' && (
              <span className="text-xs text-amber-500 ml-1">· admin</span>
            )}
          </span>
          <button
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg text-sm font-medium text-red-400
              hover:bg-red-500/10 border border-transparent hover:border-red-500/20
              transition-all duration-200"
          >
            Salir
          </button>
        </div>

      </nav>
    </header>
  )
}
