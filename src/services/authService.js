/**
 * authService.js
 *
 * Capa de abstracción para las llamadas de autenticación a la API.
 * Reemplaza BASE_URL con la URL real de tu backend.
 */

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

/**
 * @param {string} email
 * @param {string} password
 * @returns {Promise<{user: Object, token: string}>}
 */
export async function apiLogin(email, password) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    const { message } = await res.json().catch(() => ({}))
    throw new Error(message ?? 'Error al iniciar sesión')
  }

  return res.json()
}

/**
 * @returns {Promise<void>}
 */
export async function apiLogout() {
  await fetch(`${BASE_URL}/auth/logout`, { method: 'POST' })
}
