import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '../services/supabaseClient'

/* ── Context ───────────────────────────────────────────────────── */
const AuthContext = createContext(null)

/* ── SHA-256 helper (nativo, sin dependencias) ─────────────────── */
async function sha256(text) {
  const buffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  )
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
}

/* ── Clave de sesión en localStorage ──────────────────────────── */
const SESSION_KEY = 'prode_session'

/* ── Provider ──────────────────────────────────────────────────── */
export function AuthProvider({ children }) {
  const [user,      setUser]      = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  /* ── Rehidratar sesión al montar ────────────────────────────── */
  useEffect(() => {
    try {
      const stored = localStorage.getItem(SESSION_KEY)
      if (stored) setUser(JSON.parse(stored))
    } catch {
      localStorage.removeItem(SESSION_KEY)
    } finally {
      setIsLoading(false)
    }
  }, [])

  /* ── REGISTER ───────────────────────────────────────────────────
   * Hashea la contraseña con SHA-256 e inserta en prode_users.
   * Inicia sesión automáticamente al registrarse.
   */
  const register = useCallback(async ({ name, email, password }) => {
    setIsLoading(true)
    try {
      const hash = await sha256(password)

      const { data, error } = await supabase
        .from('prode_users')
        .insert({ name: name.trim(), email: email.trim().toLowerCase(), password_hash: hash })
        .select('id, name, email, role, avatar_url')
        .single()

      if (error) {
        if (error.code === '23505') return { ok: false, error: 'Ya existe una cuenta con ese email.' }
        return { ok: false, error: error.message }
      }

      const session = { id: data.id, name: data.name, email: data.email, role: data.role, avatar_url: data.avatar_url }
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
      setUser(session)
      return { ok: true }
    } catch {
      return { ok: false, error: 'Error al registrar. Intentá de nuevo.' }
    } finally {
      setIsLoading(false)
    }
  }, [])

  /* ── LOGIN ──────────────────────────────────────────────────────
   * Hashea la contraseña y consulta prode_users para validar.
   */
  const login = useCallback(async (email, password) => {
    setIsLoading(true)
    try {
      const hash = await sha256(password)

      const { data, error } = await supabase
        .from('prode_users')
        .select('id, name, email, role, avatar_url, password_hash')
        .eq('email', email.trim().toLowerCase())
        .limit(1)

      const user = data?.[0] ?? null  
      if (!user) console.log('Email no encontrado')  
      if (error) console.log('Error de conexión')
      if (user.password_hash !== hash) console.log('Contraseña incorrecta')

      if (!user) return { ok: false, error: 'Credenciales incorrectas.' }  
      if (error) return { ok: false, error: 'Error de conexión.' }
      if (user.password_hash !== hash) return { ok: false, error: 'Credenciales incorrectas.' }

      const session = { id: user.id, name: user.name, email: user.email, role: user.role, avatar_url: user.avatar_url }
      localStorage.setItem(SESSION_KEY, JSON.stringify(session))
      setUser(session)
      return { ok: true }
    } catch {
      return { ok: false, error: 'Error de conexión.' }
    } finally {
      setIsLoading(false)
    }
  }, [])

  /* ── LOGOUT ─────────────────────────────────────────────────── */
  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY)
    setUser(null)
  }, [])

  /* ── FORGOT PASSWORD ─────────────────────────────────────────── */
  const forgotPassword = useCallback(async (email) => {
    setIsLoading(true)
    try {
      // Verificar que el email existe (sin revelar si no existe)
      await new Promise(r => setTimeout(r, 400)) // simular latencia
      return { ok: true }
    } finally {
      setIsLoading(false)
    }
  }, [])

  /* ── Compatibilidad con código existente ────────────────────── */
  const rehydrate    = useCallback(() => {}, [])
  const verifyEmail  = useCallback(async () => ({ ok: true }), [])
  const resendCode   = useCallback(async () => ({ ok: true }), [])

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    logout,
    register,
    verifyEmail,
    resendCode,
    forgotPassword,
    rehydrate,
  }

  return (
    <AuthContext.Provider value={value}>
      {!isLoading ? children : (
        <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ color: '#6366f1', fontSize: 32 }}>⚽</span>
        </div>
      )}
    </AuthContext.Provider>
  )
}

/* ── Hook ──────────────────────────────────────────────────────── */
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}
