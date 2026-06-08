import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ForgotPasswordPage() {
  const { forgotPassword, isLoading } = useAuth()

  const [email,   setEmail]   = useState('')
  const [sent,    setSent]    = useState(false)
  const [error,   setError]   = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const result = await forgotPassword(email.trim().toLowerCase())
    if (result.ok) {
      setSent(true)
    } else {
      setError(result.error)
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center px-4">
      {/* Glow */}
      <div
        aria-hidden
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 50% 40% at 50% 0%, rgba(245,158,11,0.18) 0%, transparent 70%)',
        }}
      />

      <section className="glass w-full max-w-md p-8 space-y-6">
        {!sent ? (
          <>
            {/* Header */}
            <div className="text-center space-y-2">
              <div className="text-5xl">🔑</div>
              <h1 className="text-2xl font-bold text-white">Recuperar contraseña</h1>
              <p className="text-slate-400 text-sm leading-relaxed">
                Ingresá tu correo y te enviaremos las instrucciones para restablecer tu contraseña.
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="forgot-email" className="text-sm text-slate-300 font-medium">
                  Correo electrónico
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  autoComplete="email"
                  required
                  className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white
                             placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 transition"
                />
              </div>

              {error && (
                <p role="alert" className="text-red-400 text-sm text-center">
                  {error}
                </p>
              )}

              <button
                id="btn-forgot"
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 rounded-lg font-semibold text-white
                           bg-gradient-to-r from-amber-500 to-orange-500
                           hover:from-amber-400 hover:to-orange-400
                           disabled:opacity-50 disabled:cursor-not-allowed
                           transition-all duration-200 shadow-lg shadow-amber-500/20"
              >
                {isLoading ? 'Enviando…' : 'Enviar instrucciones'}
              </button>
            </form>
          </>
        ) : (
          /* ── Estado: enviado ────────────────────────────────── */
          <div className="text-center space-y-4 py-4">
            <div className="text-6xl animate-bounce">📬</div>
            <h2 className="text-xl font-bold text-white">¡Correo enviado!</h2>
            <p className="text-slate-400 text-sm leading-relaxed">
              Si existe una cuenta con{' '}
              <span className="text-amber-300 font-medium">{email}</span>,
              recibirás las instrucciones para recuperar tu contraseña.
            </p>
            <p className="text-slate-500 text-xs">
              Revisá tu carpeta de spam si no lo encontrás.
            </p>

            {/* Botón para reenviar */}
            <button
              id="btn-resend-forgot"
              onClick={() => setSent(false)}
              className="text-sm text-amber-400 hover:text-amber-300 transition-colors font-medium"
            >
              ¿No lo recibiste? Reenviar
            </button>
          </div>
        )}

        {/* Footer links */}
        <div className="flex justify-center gap-4 text-sm text-slate-500">
          <Link to="/login" className="hover:text-slate-300 transition-colors">
            ← Iniciar sesión
          </Link>
          <span>·</span>
          <Link to="/register" className="hover:text-slate-300 transition-colors">
            Crear cuenta
          </Link>
        </div>
      </section>
    </main>
  )
}
