/**
 * usePronosticos
 *
 * Hook para gestionar el estado local de los pronósticos de un usuario.
 * Conectar con la API real en src/services/pronosticosService.js
 *
 * @example
 *   const { pronosticos, guardar, isLoading } = usePronosticos()
 */
import { useState, useCallback } from 'react'

export function usePronosticos() {
  const [pronosticos, setPronosticos] = useState([])
  const [isLoading,   setIsLoading]   = useState(false)
  const [error,       setError]       = useState(null)

  const guardar = useCallback(async (partidoId, local, visitante) => {
    setIsLoading(true)
    try {
      // TODO: llamar a pronosticosService.guardar(...)
      setPronosticos(prev => {
        const idx = prev.findIndex(p => p.partidoId === partidoId)
        const entry = { partidoId, local, visitante }
        return idx >= 0
          ? prev.map((p, i) => (i === idx ? entry : p))
          : [...prev, entry]
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false)
    }
  }, [])

  return { pronosticos, guardar, isLoading, error }
}
