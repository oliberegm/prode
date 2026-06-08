import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

/* ── Input helper ────────────────────────────────────────────── */
function Field({ id, label, type = 'text', value, onChange, placeholder, autoComplete }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm text-slate-300 font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
        className="w-full px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500
                   focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
      />
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────── */
export default function RegisterPage() {
  const { register, isLoading } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (form.password.length < 8) {
      return setError('La contraseña debe tener al menos 8 caracteres.')
    }
    if (form.password !== form.confirm) {
      return setError('Las contraseñas no coinciden.')
    }

    const result = await register({
      name:     form.name.trim(),
      email:    form.email.trim().toLowerCase(),
      password: form.password,
    })

    if (result.ok) {
      navigate('/dashboard', { replace: true })
    } else {
      setError(result.error)
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center px-4 py-12">
      {/* Glow background */}
      <div
        aria-hidden
        className="fixed inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% -10%, rgba(139,92,246,0.3) 0%, transparent 70%)',
        }}
      />

      <section className="glass w-full max-w-md p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-1">
          <span className="text-4xl">⚽</span>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            Crear cuenta
          </h1>
          <p className="text-slate-400 text-sm">Completá tus datos para registrarte</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field
            id="reg-name"
            label="Nombre completo"
            value={form.name}
            onChange={set('name')}
            placeholder="Juan Pérez"
            autoComplete="name"
          />
          <Field
            id="reg-email"
            label="Correo electrónico"
            type="email"
            value={form.email}
            onChange={set('email')}
            placeholder="tu@correo.com"
            autoComplete="email"
          />
          <Field
            id="reg-password"
            label="Contraseña"
            type="password"
            value={form.password}
            onChange={set('password')}
            placeholder="Mínimo 8 caracteres"
            autoComplete="new-password"
          />
          <Field
            id="reg-confirm"
            label="Confirmar contraseña"
            type="password"
            value={form.confirm}
            onChange={set('confirm')}
            placeholder="Repetí tu contraseña"
            autoComplete="new-password"
          />

          {/* Indicador de fortaleza */}
          {form.password && (
            <PasswordStrength password={form.password} />
          )}

          {error && (
            <p role="alert" className="text-red-400 text-sm text-center">
              {error}
            </p>
          )}

          <button
            id="btn-register"
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 rounded-lg font-semibold text-white
                       bg-gradient-to-r from-violet-500 to-indigo-500
                       hover:from-violet-400 hover:to-indigo-400
                       disabled:opacity-50 disabled:cursor-not-allowed
                       transition-all duration-200 shadow-lg shadow-violet-500/25"
          >
            {isLoading ? 'Registrando…' : 'Crear cuenta'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-400">
          ¿Ya tenés cuenta?{' '}
          <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors">
            Iniciá sesión
          </Link>
        </p>
      </section>
    </main>
  )
}

/* ── Password strength indicator ─────────────────────────────── */
function PasswordStrength({ password }) {
  const checks = [
    { label: '8+ caracteres',       pass: password.length >= 8 },
    { label: 'Mayúscula',           pass: /[A-Z]/.test(password) },
    { label: 'Número',              pass: /\d/.test(password) },
    { label: 'Carácter especial',   pass: /[^A-Za-z0-9]/.test(password) },
  ]
  const score = checks.filter(c => c.pass).length
  const colors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-500']
  const labels  = ['Muy débil', 'Débil', 'Regular', 'Fuerte']

  return (
    <div className="space-y-2">
      {/* Barra */}
      <div className="flex gap-1">
        {[0, 1, 2, 3].map(i => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-all duration-300 ${
              i < score ? colors[score - 1] : 'bg-white/10'
            }`}
          />
        ))}
      </div>
      {/* Label */}
      <p className={`text-xs font-medium ${score >= 3 ? 'text-green-400' : score === 2 ? 'text-yellow-400' : 'text-red-400'}`}>
        {labels[score - 1] ?? 'Muy débil'}
      </p>
      {/* Checks */}
      <ul className="grid grid-cols-2 gap-1">
        {checks.map(({ label, pass }) => (
          <li key={label} className={`text-xs flex items-center gap-1 ${pass ? 'text-green-400' : 'text-slate-500'}`}>
            <span>{pass ? '✓' : '○'}</span> {label}
          </li>
        ))}
      </ul>
    </div>
  )
}
