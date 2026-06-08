/**
 * pronosticosService.js
 *
 * Capa de abstracción para las llamadas de pronósticos a la API.
 */

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

/**
 * @param {string} token
 * @returns {Promise<Array>}
 */
export async function fetchPronosticos(token) {
  const res = await fetch(`${BASE_URL}/pronosticos`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error('Error al obtener pronósticos')
  return res.json()
}

/**
 * @param {{ partidoId: string, local: number, visitante: number }} data
 * @param {string} token
 * @returns {Promise<Object>}
 */
export async function guardarPronostico(data, token) {
  const res = await fetch(`${BASE_URL}/pronosticos`, {
    method:  'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization:  `Bearer ${token}`,
    },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error('Error al guardar pronóstico')
  return res.json()
}
