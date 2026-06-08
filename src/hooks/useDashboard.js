import { useState, useEffect } from 'react'
import { supabase } from '../services/supabaseClient'
import { useAuth } from '../context/AuthContext'

export function useDashboard() {
  const { user } = useAuth()

  const [tournament,   setTournament]   = useState(null)
  const [nextMatches,  setNextMatches]  = useState([])
  const [userStats,    setUserStats]    = useState({ predictions: 0, points: 0 })
  const [isLoading,    setIsLoading]    = useState(true)
  const [error,        setError]        = useState(null)

  useEffect(() => {
    let cancelled = false

    async function fetchAll() {
      setIsLoading(true)
      setError(null)
      try {
        // 1 ─ Torneo activo
        const { data: tor, error: torErr } = await supabase
          .from('prode_tournaments')
          .select('id, name, description, start_date, end_date')
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(1)
          .single()

        if (torErr && torErr.code !== 'PGRST116') throw torErr

        // 2 ─ Próximos 6 partidos (con equipos)
        const now = new Date().toISOString()
        const { data: matches, error: mErr } = await supabase
          .from('prode_matches')
          .select(`
            id, match_date, venue, round, status, deadline,
            home_team:home_team_id ( name, short_name, logo_url ),
            away_team:away_team_id ( name, short_name, logo_url )
          `)
          .eq('tournament_id', tor?.id ?? '')
          .in('status', ['scheduled', 'live'])
          .gte('match_date', now)
          .order('match_date', { ascending: true })
          .limit(6)

        if (mErr) throw mErr

        // 3 ─ Stats del usuario (predicciones y puntos)
        let stats = { predictions: 0, points: 0 }
        if (user?.id) {
          const { data: pred } = await supabase
            .from('prode_predictions')
            .select('id, points')
            .eq('user_id', user.id)

          if (pred) {
            stats.predictions = pred.length
            stats.points = pred.reduce((acc, p) => acc + (p.points ?? 0), 0)
          }
        }

        if (!cancelled) {
          setTournament(tor ?? null)
          setNextMatches(matches ?? [])
          setUserStats(stats)
        }
      } catch (e) {
        if (!cancelled) setError(e.message ?? 'Error cargando datos.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    fetchAll()
    return () => { cancelled = true }
  }, [user?.id])

  return { tournament, nextMatches, userStats, isLoading, error }
}
