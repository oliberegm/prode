import { Link } from 'react-router-dom'
import { useLoginForm } from '../hooks/useLoginForm'

export default function LoginPage() {
  const { email, setEmail, password, setPassword,
          error, verified, isLoading, handleSubmit } = useLoginForm()

  return (
    <main className="min-h-dvh flex items-center justify-center px-4">
      {/* Background glow */}
      <div
        aria-hidden
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% -10%, rgba(99,102,241,0.35) 0%, transparent 70%)',
        }}
      />

      <section className="glass w-full max-w-md p-8 space-y-6">
        {/* Banner de verificación exitosa */}
        {verified && (
          <div
            role="status"
            className="flex items-center gap-2 px-4 py-3 rounded-lg bg-green-500/10 border border-green-500/30 text-green-400 text-sm"
          >
            <span>✅</span>
            <span>¡Correo verificado correctamente! Ya podés iniciar sesión.</span>
          </div>
        )}

        {/* Header */}
        <div className="text-center space-y-1">
          <span className="text-4xl">⚽</span>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
            Prode App
          </h1>
          <p className="text-slate-400 text-sm">Ingresá para ver tus pronósticos</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="login-email" className="text-sm text-slate-300 font-medium">
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="demo@prode.com"
              className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="text-sm text-slate-300 font-medium">
                Contraseña
              </label>
              <Link
                to="/forgot-password"
                className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
            />
          </div>

          {/* Error message */}
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm"
            >
              <span aria-hidden>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <button
            id="btn-login"
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-lg font-semibold text-white bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-lg shadow-indigo-500/25"
          >
            {isLoading ? 'Ingresando…' : 'Ingresar'}
          </button>
        </form>

        {/* Register link */}
        <p className="text-center text-sm text-slate-400">
          ¿No tenés cuenta?{' '}
          <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors">
            Registrate gratis
          </Link>
        </p>

        <p className="text-center text-xs text-slate-500">
          Demo: <span className="text-slate-400">demo@prode.com</span> / <span className="text-slate-400">demo1234</span>
        </p>
      </section>
    </main>
  )
}
