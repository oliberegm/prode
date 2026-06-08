import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../services/supabaseClient'

/* ── Helpers ─────────────────────────────────────────────────────── */
function fmtDate(iso) {
  const d = new Date(iso)
  return {
    date: d.toLocaleDateString('es-AR', { day:'2-digit', month:'short', timeZone:'America/Argentina/Buenos_Aires' }),
    time: d.toLocaleTimeString('es-AR', { hour:'2-digit', minute:'2-digit', timeZone:'America/Argentina/Buenos_Aires' }),
  }
}
function deadlinePassed(dl) { return dl && new Date(dl) < new Date() }
function Skeleton({ className='' }) { return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} /> }

const MEDAL = { 1:'🥇', 2:'🥈', 3:'🥉' }

/* ── Guardar / actualizar pronóstico ─────────────────────────────── */
async function upsertPrediction({ userId, matchId, groupId, home, away, existingId }) {
  if (home === '' || away === '') return { ok: false, error: 'Ingresá ambos scores.' }
  try {
    if (existingId) {
      const { error } = await supabase
        .from('prode_predictions')
        .update({ home_score: Number(home), away_score: Number(away) })
        .eq('id', existingId)
      return error ? { ok: false, error: error.message } : { ok: true }
    } else {
      const { error } = await supabase
        .from('prode_predictions')
        .insert({ user_id: userId, match_id: matchId, group_id: groupId, home_score: Number(home), away_score: Number(away) })
      return error ? { ok: false, error: error.message } : { ok: true }
    }
  } catch(e) {
    return { ok: false, error: e.message }
  }
}

/* ── Hook ────────────────────────────────────────────────────────── */
function useGrupoDetalle(grupoId, userId) {
  const [grupo,      setGrupo]      = useState(null)
  const [leaderboard,setLeaderboard]= useState([])
  const [matches,    setMatches]    = useState([])
  const [myPreds,    setMyPreds]    = useState({})   // matchId → {id, home_score, away_score, points}
  const [isLoading,  setIsLoading]  = useState(true)
  const [error,      setError]      = useState(null)
  const [tick,       setTick]       = useState(0)
  const reload = useCallback(() => setTick(t => t+1), [])

  useEffect(() => {
    if (!grupoId || !userId) return
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        /* Grupo + torneo */
        const { data: g, error: gErr } = await supabase
          .from('prode_groups')
          .select('id, name, description, max_members, invite_code, is_private, owner_id, tournament:tournament_id(id, name, start_date, end_date)')
          .eq('id', grupoId)
          .single()
        if (gErr) throw gErr
        if (!cancelled) setGrupo(g)

        /* Miembros del grupo */
        const { data: membs } = await supabase
          .from('prode_group_members')
          .select('user_id, role')
          .eq('group_id', grupoId)
        const memberIds = (membs ?? []).map(m => m.user_id)

        /* Datos de usuarios */
        const { data: users } = await supabase
          .from('prode_users')
          .select('id, name, avatar_url')
          .in('id', memberIds)
        const userMap = Object.fromEntries((users ?? []).map(u => [u.id, u]))

        /* Partidos del torneo */
        let matchList = []
        if (g.tournament?.id) {
          const { data: ms } = await supabase
            .from('prode_matches')
            .select('id, match_date, venue, round, status, deadline, home_score, away_score, home_team:home_team_id(name,short_name,logo_url), away_team:away_team_id(name,short_name,logo_url)')
            .eq('tournament_id', g.tournament.id)
            .order('match_date', { ascending: true })
          matchList = ms ?? []
        }
        if (!cancelled) setMatches(matchList)
        const matchIds = matchList.map(m => m.id)

        /* Predicciones de todos los miembros filtradas por group_id (leaderboard) */
        let predAll = []
        if (matchIds.length && memberIds.length) {
          const { data: pa } = await supabase
            .from('prode_predictions')
            .select('user_id, match_id, points')
            .eq('group_id', grupoId)
            .in('user_id', memberIds)
            .in('match_id', matchIds)
          predAll = pa ?? []
        }

        /* Leaderboard */
        const pointsMap = {}
        predAll.forEach(p => {
          pointsMap[p.user_id] = (pointsMap[p.user_id] ?? 0) + (p.points ?? 0)
        })
        const board = (membs ?? []).map(m => ({
          id:     m.user_id,
          name:   userMap[m.user_id]?.name ?? '?',
          role:   m.role,
          points: pointsMap[m.user_id] ?? 0,
        })).sort((a,b) => b.points - a.points).map((u,i) => ({ ...u, rank: i+1 }))
        if (!cancelled) setLeaderboard(board)

        /* Mis pronósticos filtrados por group_id */
        if (matchIds.length) {
          const { data: myP } = await supabase
            .from('prode_predictions')
            .select('id, match_id, home_score, away_score, points')
            .eq('user_id', userId)
            .eq('group_id', grupoId)
            .in('match_id', matchIds)
          const map = {}
          ;(myP ?? []).forEach(p => { map[p.match_id] = p })
          if (!cancelled) setMyPreds(map)
        }
      } catch(e) {
        if (!cancelled) setError(e.message ?? 'Error cargando datos.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [grupoId, userId, tick])

  return { grupo, leaderboard, matches, myPreds, isLoading, error, reload }
}

/* ── Prediction Input Row ─────────────────────────────────────────── */
function MatchRow({ match, pred, userId, groupId, onSaved }) {
  const closed = deadlinePassed(match.deadline)
  const { date, time } = fmtDate(match.match_date)
  const [home,    setHome]    = useState(pred?.home_score ?? '')
  const [away,    setAway]    = useState(pred?.away_score ?? '')
  const [saving,  setSaving]  = useState(false)
  const [saveErr, setSaveErr] = useState('')

  /* Sync si cambia pred desde afuera (reload) */
  useEffect(() => {
    setHome(pred?.home_score ?? '')
    setAway(pred?.away_score ?? '')
  }, [pred?.home_score, pred?.away_score])

  const isNew     = !pred?.id
  const hasChange = String(home) !== String(pred?.home_score ?? '') || String(away) !== String(pred?.away_score ?? '')
  const canSave   = !closed && home !== '' && away !== '' && (isNew || hasChange)

  const handleSave = async () => {
    setSaving(true)
    setSaveErr('')
    const res = await upsertPrediction({ userId, matchId: match.id, groupId, home, away, existingId: pred?.id })
    if (res.ok) { onSaved() }
    else { setSaveErr(res.error) }
    setSaving(false)
  }

  const hasFinalScore = match.status === 'finished' && match.home_score !== null

  return (
    <div className={`rounded-xl border transition-all ${
      pred ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-white/3 border-white/8 hover:border-white/15'
    }`}>
      <div className="px-4 pt-3 pb-2 space-y-2">
        {/* Meta */}
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{date} · {time} hs · {match.venue?.split(' ').slice(-1)[0]}</span>
          {pred && !isNew && <span className="text-emerald-400">✓ cargado</span>}
          {hasFinalScore && (
            <span className="text-yellow-400 font-bold">
              Final: {match.home_score} - {match.away_score}
            </span>
          )}
        </div>

        {/* Equipos + Inputs */}
        <div className="flex items-center gap-2">
          {/* Local */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <img src={match.home_team.logo_url} alt="" className="w-8 h-5 object-contain shrink-0" />
            <span className="text-xs font-semibold text-white truncate">{match.home_team.short_name}</span>
          </div>

          {/* Score inputs */}
          <div className="flex items-center gap-1.5 shrink-0">
            <input
              type="text" inputMode="numeric" maxLength={2}
              disabled={closed}
              value={home}
              onChange={e => setHome(e.target.value.replace(/\D/g,'').slice(0,2))}
              className="w-11 h-9 text-center rounded-lg bg-white/10 border border-white/15 text-white text-base font-bold
                disabled:opacity-30 disabled:cursor-not-allowed
                focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
            />
            <span className="text-slate-600 font-bold text-sm">–</span>
            <input
              type="text" inputMode="numeric" maxLength={2}
              disabled={closed}
              value={away}
              onChange={e => setAway(e.target.value.replace(/\D/g,'').slice(0,2))}
              className="w-11 h-9 text-center rounded-lg bg-white/10 border border-white/15 text-white text-base font-bold
                disabled:opacity-30 disabled:cursor-not-allowed
                focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
            />
          </div>

          {/* Visitante */}
          <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
            <span className="text-xs font-semibold text-white truncate">{match.away_team.short_name}</span>
            <img src={match.away_team.logo_url} alt="" className="w-8 h-5 object-contain shrink-0" />
          </div>
        </div>

        {/* Puntos ganados */}
        {pred?.points > 0 && (
          <p className="text-xs text-center text-emerald-400 font-semibold">+{pred.points} puntos ganados</p>
        )}

        {/* Botón guardar */}
        {!closed && canSave && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full py-1.5 rounded-lg text-xs font-semibold transition-all
              bg-indigo-500/25 text-indigo-300 hover:bg-indigo-500/40
              disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? '⏳ Guardando…' : pred?.id ? '💾 Actualizar' : '💾 Guardar pronóstico'}
          </button>
        )}
        {closed && (
          <p className="text-xs text-center text-slate-600 pb-1">🔒 Cerrado para pronósticos</p>
        )}
        {saveErr && <p className="text-xs text-red-400 text-center">{saveErr}</p>}
      </div>
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────────── */
export default function GrupoDetallePage() {
  const { grupoId }   = useParams()
  const { user }      = useAuth()
  const navigate      = useNavigate()
  const { grupo, leaderboard, matches, myPreds, isLoading, error, reload } = useGrupoDetalle(grupoId, user?.id)

  /* Filtros de partidos */
  const [filter, setFilter] = useState('all')  // 'all' | 'pending' | 'mine'
  const now = new Date().toISOString()

  const filteredMatches = matches.filter(m => {
    if (filter === 'pending') return !myPreds[m.id] && m.match_date >= now
    if (filter === 'mine')    return !!myPreds[m.id]
    return true
  })

  /* Agrupar por round */
  const grouped = filteredMatches.reduce((acc, m) => {
    ;(acc[m.round] = acc[m.round] || []).push(m)
    return acc
  }, {})

  const myEntry = leaderboard.find(u => u.id === user?.id)
  const totalPreds = Object.keys(myPreds).length

  return (
    <>
      <Navbar />
      <main className="pt-20 pb-12 px-4 max-w-7xl mx-auto space-y-6">

        {/* ── Breadcrumb / Header ── */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => navigate('/dashboard')}
            className="text-slate-400 hover:text-white transition-colors text-sm flex items-center gap-1"
          >
            ← Dashboard
          </button>
          <span className="text-slate-700">/</span>
          {isLoading
            ? <Skeleton className="h-5 w-32" />
            : <h1 className="text-lg font-bold text-white">{grupo?.name}</h1>
          }
          {grupo?.tournament && (
            <span className="text-xs px-3 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/20">
              🏆 {grupo.tournament.name}
            </span>
          )}
        </div>

        {error && (
          <div className="glass p-4 border-red-500/30 text-red-400 text-sm flex gap-2">
            <span>⚠️</span> {error}
          </div>
        )}

        {/* ── Mi posición (summary bar) ── */}
        {!isLoading && myEntry && (
          <section className="glass p-4 flex items-center gap-6 flex-wrap">
            <div className="text-center">
              <p className="text-3xl font-black text-white">#{myEntry.rank}</p>
              <p className="text-xs text-slate-500">Mi posición</p>
            </div>
            <div className="w-px h-10 bg-white/10" />
            <div className="text-center">
              <p className="text-3xl font-black text-white">{myEntry.points}</p>
              <p className="text-xs text-slate-500">Mis puntos</p>
            </div>
            <div className="w-px h-10 bg-white/10" />
            <div className="text-center">
              <p className="text-3xl font-black text-white">{totalPreds}</p>
              <p className="text-xs text-slate-500">Pronósticos</p>
            </div>
            <div className="w-px h-10 bg-white/10" />
            <div className="text-center">
              <p className="text-3xl font-black text-white">{leaderboard.length}</p>
              <p className="text-xs text-slate-500">Participantes</p>
            </div>
            {grupo?.invite_code && (
              <button
                title="Copiar código de invitación"
                onClick={() => navigator.clipboard?.writeText(grupo.invite_code)}
                className="ml-auto flex items-center gap-2 text-xs text-slate-400 hover:text-indigo-300 transition-colors
                  bg-white/5 px-3 py-2 rounded-lg border border-white/10 hover:border-indigo-500/30"
              >
                🔗 <span className="font-mono">{grupo.invite_code}</span>
                <span>📋</span>
              </button>
            )}
          </section>
        )}

        {/* ── Layout 2 columnas ── */}
        {isLoading
          ? <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Skeleton className="h-96" />
              <Skeleton className="h-96" />
            </div>
          : (
            <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">

              {/* ── Col izquierda: Leaderboard ── */}
              <section className="glass p-5 space-y-3 sticky top-24">
                <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">
                  Tabla de posiciones
                </h2>
                {leaderboard.length === 0
                  ? <p className="text-slate-600 text-sm text-center py-4">Sin participantes aún.</p>
                  : <ul className="space-y-1.5">
                      {leaderboard.map(u => (
                        <li key={u.id}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                            u.id === user?.id
                              ? 'bg-indigo-500/20 border border-indigo-500/30'
                              : 'bg-white/3 hover:bg-white/5'
                          }`}
                        >
                          <span className="w-7 text-center font-black text-sm shrink-0">
                            {MEDAL[u.rank] ?? <span className="text-slate-600">{u.rank}</span>}
                          </span>
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600
                            flex items-center justify-center text-xs font-bold text-white shrink-0">
                            {u.name[0].toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-medium truncate ${u.id === user?.id ? 'text-indigo-200' : 'text-white'}`}>
                              {u.name} {u.id === user?.id && <span className="text-xs text-indigo-400">(vos)</span>}
                            </p>
                            {u.role === 'admin' && <p className="text-xs text-violet-400">Admin</p>}
                          </div>
                          <span className="font-bold text-white text-sm shrink-0">{u.points} pts</span>
                        </li>
                      ))}
                    </ul>
                }
              </section>

              {/* ── Col derecha: Partidos ── */}
              <section className="space-y-4">
                {/* Filtros */}
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-white mr-2">Pronósticos</h2>
                  {[
                    { key:'all',     label:`Todos (${matches.length})` },
                    { key:'pending', label:`Sin cargar` },
                    { key:'mine',    label:`Mis cargados (${totalPreds})` },
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => setFilter(key)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                        filter === key
                          ? 'bg-indigo-500 text-white'
                          : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Partidos agrupados por ronda */}
                {Object.keys(grouped).length === 0 && (
                  <div className="glass p-8 text-center text-slate-500">
                    <p className="text-2xl mb-2">✅</p>
                    <p className="text-sm">No hay partidos en esta vista.</p>
                  </div>
                )}

                {Object.entries(grouped).map(([round, ms]) => (
                  <div key={round} className="space-y-2">
                    <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider px-1">
                      {round}
                    </p>
                    {ms.map(m => (
                      <MatchRow
                        key={m.id}
                        match={m}
                        pred={myPreds[m.id] ?? null}
                        userId={user?.id}
                        groupId={grupoId}
                        onSaved={reload}
                      />
                    ))}
                  </div>
                ))}
              </section>

            </div>
          )
        }

      </main>
    </>
  )
}
