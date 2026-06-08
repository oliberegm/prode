import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const CODE_LENGTH = 6

export default function VerifyEmailPage() {
  const { verifyEmail, resendCode, isLoading } = useAuth()
  const navigate  = useNavigate()
  const location  = useLocation()

  // El email puede venir de navigation state o de la URL
  const email = location.state?.email ?? ''

  const [digits,  setDigits]  = useState(Array(CODE_LENGTH).fill(''))
  const [error,   setError]   = useState('')
  const [success, setSuccess] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  const inputRefs = useRef([])

  // Redirige si no hay email
  useEffect(() => {
    if (!email) navigate('/register', { replace: true })
  }, [email, navigate])

  // Countdown para reenvío
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setTimeout(() => setResendCooldown(c => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  /* ── Manejo de cada dígito ──────────────────────────────────── */
  const handleDigit = useCallback((index, value) => {
    // Aceptar sólo dígitos
    const digit = value.replace(/\D/g, '').slice(-1)
    setDigits(prev => {
      const next = [...prev]
      next[index] = digit
      return next
    })
    setError('')

    // Avanzar al siguiente campo
    if (digit && index < CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus()
    }
  }, [])

  const handleKeyDown = useCallback((index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }, [digits])

  const handlePaste = useCallback((e) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH)
    if (!pasted) return
    const next = Array(CODE_LENGTH).fill('')
    pasted.split('').forEach((ch, i) => { next[i] = ch })
    setDigits(next)
    // Mover foco al último dígito pegado
    const lastIdx = Math.min(pasted.length, CODE_LENGTH - 1)
    inputRefs.current[lastIdx]?.focus()
  }, [])

  /* ── Submit ─────────────────────────────────────────────────── */
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    const code = digits.join('')
    if (code.length < CODE_LENGTH) {
      return setError('Ingresá los 6 dígitos del código.')
    }

    const result = await verifyEmail(email, code)
    if (result.ok) {
      // Supabase inicia sesión automáticamente al verificar el OTP
      navigate('/dashboard', { replace: true })
    } else {
      setError(result.error)
      setDigits(Array(CODE_LENGTH).fill(''))
      inputRefs.current[0]?.focus()
    }
  }

  /* ── Reenviar código ────────────────────────────────────────── */
  const handleResend = async () => {
    if (resendCooldown > 0) return
    setSuccess('')
    setError('')
    const result = await resendCode(email)
    if (result.ok) {
      setSuccess('Código reenviado. Revisá tu correo.')
      setResendCooldown(60)
    } else {
      setError(result.error ?? 'Error al reenviar.')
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
            'radial-gradient(ellipse 50% 40% at 50% 0%, rgba(99,102,241,0.28) 0%, transparent 70%)',
        }}
      />

      <section className="glass w-full max-w-md p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="text-5xl">📧</div>
          <h1 className="text-2xl font-bold text-white">Verificá tu correo</h1>
          <p className="text-slate-400 text-sm leading-relaxed">
            Enviamos un código de 6 dígitos a{' '}
            <span className="text-indigo-300 font-medium">{email}</span>
          </p>
          <p className="text-slate-500 text-xs">
            Revisá también tu carpeta de spam.
          </p>
        </div>

        {/* OTP inputs */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="flex justify-center gap-2" role="group" aria-label="Código de verificación">
            {digits.map((digit, i) => (
              <input
                key={i}
                id={`otp-${i}`}
                ref={el => { inputRefs.current[i] = el }}
                type="text"
                inputMode="numeric"
                pattern="\d*"
                maxLength={1}
                value={digit}
                onChange={e => handleDigit(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                onPaste={i === 0 ? handlePaste : undefined}
                autoFocus={i === 0}
                aria-label={`Dígito ${i + 1}`}
                className={`
                  w-12 h-14 text-center text-xl font-bold rounded-xl
                  bg-white/5 border-2 text-white
                  focus:outline-none focus:ring-0 transition-all duration-150
                  ${digit
                    ? 'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/20'
                    : 'border-white/10 hover:border-white/20'}
                  caret-transparent
                `}
              />
            ))}
          </div>

          {/* Mensajes */}
          {error && (
            <p role="alert" className="text-red-400 text-sm text-center">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="text-green-400 text-sm text-center">
              {success}
            </p>
          )}

          <button
            id="btn-verify"
            type="submit"
            disabled={isLoading || digits.join('').length < CODE_LENGTH}
            className="w-full py-2.5 rounded-lg font-semibold text-white
                       bg-gradient-to-r from-indigo-500 to-violet-500
                       hover:from-indigo-400 hover:to-violet-400
                       disabled:opacity-40 disabled:cursor-not-allowed
                       transition-all duration-200 shadow-lg shadow-indigo-500/25"
          >
            {isLoading ? 'Verificando…' : 'Verificar cuenta'}
          </button>
        </form>

        {/* Reenviar */}
        <div className="text-center space-y-1">
          <p className="text-slate-500 text-sm">¿No recibiste el código?</p>
          <button
            id="btn-resend"
            onClick={handleResend}
            disabled={resendCooldown > 0}
            className="text-sm text-indigo-400 hover:text-indigo-300 disabled:text-slate-600
                       disabled:cursor-not-allowed transition-colors font-medium"
          >
            {resendCooldown > 0 ? `Reenviar en ${resendCooldown}s` : 'Reenviar código'}
          </button>
        </div>

        <p className="text-center text-sm text-slate-500">
          <Link to="/register" className="text-slate-400 hover:text-white transition-colors">
            ← Volver al registro
          </Link>
        </p>
      </section>
    </main>
  )
}
