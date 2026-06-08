import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../services/supabaseClient'

/* ── Helpers ─────────────────────────────────────────────────────── */
function fmtDate(iso) {
  const d = new Date(iso)
  return d.toLocaleDateString('es-AR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}
function Skeleton({ className = '' }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />
}

/* ── Hook ────────────────────────────────────────────────────────── */
function useMisPronósticos(userId) {
  const [data,      setData]      = useState([])   // array de { grupo, preds[] }
  const [stats,     setStats]     = useState({ total: 0, conPuntos: 0, totalPts: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [error,     setError]     = useState(null)

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        /* Grupos del usuario */
        const { data: membs } = await supabase
          .from('prode_group_members')
          .select('group_id')
          .eq('user_id', userId)
        const groupIds = (membs ?? []).map(m => m.group_id)
        if (!groupIds.length) { if (!cancelled) { setData([]); setIsLoading(false) }; return }

        /* Info de grupos */
        const { data: grupos } = await supabase
          .from('prode_groups')
          .select('id, name, tournament:tournament_id(id, name)')
          .in('id', groupIds)

        /* Todos mis pronósticos de esos grupos */
        const { data: preds } = await supabase
          .from('prode_predictions')
          .select('id, match_id, group_id, home_score, away_score, points')
          .eq('user_id', userId)
          .in('group_id', groupIds)
          .order('created_at', { ascending: false })

        /* Ids de partidos involucrados */
        const matchIds = [...new Set((preds ?? []).map(p => p.match_id))]

        /* Datos de partidos */
        let matchMap = {}
        if (matchIds.length) {
          const { data: matches } = await supabase
            .from('prode_matches')
            .select('id, match_date, round, status, home_score, away_score, home_team:home_team_id(name,short_name,logo_url), away_team:away_team_id(name,short_name,logo_url)')
            .in('id', matchIds)
          ;(matches ?? []).forEach(m => { matchMap[m.id] = m })
        }

        /* Agrupar pronósticos por grupo */
        const grupoMap = Object.fromEntries((grupos ?? []).map(g => [g.id, g]))
        const byGroup = {}
        ;(preds ?? []).forEach(p => {
          if (!byGroup[p.group_id]) byGroup[p.group_id] = []
          byGroup[p.group_id].push({ ...p, match: matchMap[p.match_id] ?? null })
        })

        const result = Object.entries(byGroup).map(([gid, ps]) => ({
          grupo: grupoMap[gid] ?? { id: gid, name: '—', tournament: null },
          preds: ps,
        })).sort((a, b) => a.grupo.name.localeCompare(b.grupo.name))

        /* Stats globales */
        const allPreds = preds ?? []
        const totalPts = allPreds.reduce((s, p) => s + (p.points ?? 0), 0)
        const conPts   = allPreds.filter(p => (p.points ?? 0) > 0).length

        if (!cancelled) {
          setData(result)
          setStats({ total: allPreds.length, conPuntos: conPts, totalPts })
        }
      } catch(e) {
        if (!cancelled) setError(e.message ?? 'Error cargando pronósticos.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [userId])

  return { data, stats, isLoading, error }
}

/* ── Prediction Badge ────────────────────────────────────────────── */
function PredBadge({ pred }) {
  if (!pred.match) return null
  const m      = pred.match
  const played = m.status === 'finished' && m.home_score !== null
  const pts    = pred.points ?? 0

  return (
    <article className={`rounded-xl border p-3 space-y-2 transition-all ${
      pts > 0
        ? 'bg-emerald-500/8 border-emerald-500/25'
        : played
          ? 'bg-red-500/5 border-red-500/15'
          : 'bg-white/3 border-white/8'
    }`}>
      {/* Fecha + estado */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{fmtDate(m.match_date)}</span>
        <span className={`px-2 py-0.5 rounded-full font-medium ${
          pts > 0
            ? 'bg-emerald-500/20 text-emerald-400'
            : played
              ? 'bg-red-500/15 text-red-400'
              : 'bg-white/5 text-slate-500'
        }`}>
          {pts > 0 ? `+${pts} pts` : played ? '0 pts' : 'Pendiente'}
        </span>
      </div>

      {/* Equipos */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <img src={m.home_team.logo_url} alt="" className="w-7 h-5 object-contain shrink-0" />
          <span className="text-xs font-semibold text-white truncate">{m.home_team.short_name}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0 text-center">
          {/* Mi pronóstico */}
          <span className="text-sm font-bold text-indigo-300">{pred.home_score}</span>
          <span className="text-slate-600 text-xs mx-0.5">–</span>
          <span className="text-sm font-bold text-indigo-300">{pred.away_score}</span>
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
          <span className="text-xs font-semibold text-white truncate">{m.away_team.short_name}</span>
          <img src={m.away_team.logo_url} alt="" className="w-7 h-5 object-contain shrink-0" />
        </div>
      </div>

      {/* Resultado final si jugado */}
      {played && (
        <p className="text-xs text-center text-slate-500">
          Final: <span className="font-bold text-white">{m.home_score} – {m.away_score}</span>
        </p>
      )}
    </article>
  )
}

/* ── Group Section ───────────────────────────────────────────────── */
function GrupoSection({ grupo, preds, navigate }) {
  const [open, setOpen] = useState(true)
  const pts = preds.reduce((s, p) => s + (p.points ?? 0), 0)

  return (
    <section className="glass overflow-hidden">
      {/* Header clickeable */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-5 hover:bg-white/3 transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xl shrink-0">🗂️</span>
          <div className="text-left min-w-0">
            <p className="font-bold text-white text-sm">{grupo.name}</p>
            {grupo.tournament && (
              <p className="text-xs text-indigo-400 truncate">🏆 {grupo.tournament.name}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <p className="text-sm font-bold text-white">{preds.length} pronóst.</p>
            <p className="text-xs text-emerald-400">{pts} pts totales</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={e => { e.stopPropagation(); navigate(`/grupo/${grupo.id}`) }}
              className="text-xs px-3 py-1 rounded-lg bg-indigo-500/20 text-indigo-300
                hover:bg-indigo-500/30 transition-all"
            >
              Ir al prode →
            </button>
            <span className={`text-slate-400 text-lg transition-transform ${open ? 'rotate-180' : ''}`}>
              ▾
            </span>
          </div>
        </div>
      </button>

      {/* Pronósticos */}
      {open && (
        <div className="px-5 pb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {preds.length === 0
            ? <p className="text-slate-600 text-sm col-span-full text-center py-4">
                Sin pronósticos en este grupo todavía.
              </p>
            : preds.map(p => <PredBadge key={p.id} pred={p} />)
          }
        </div>
      )}
    </section>
  )
}

/* ── Page ────────────────────────────────────────────────────────── */
export default function PronosticosPage() {
  const { user }   = useAuth()
  const navigate   = useNavigate()
  const { data, stats, isLoading, error } = useMisPronósticos(user?.id)

  return (
    <>
      <Navbar />
      <main className="pt-20 pb-12 px-4 max-w-6xl mx-auto space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-white">🔮 Mis pronósticos</h1>
          <p className="text-slate-400 text-sm mt-1">
            Resumen de todos tus pronósticos en cada prode
          </p>
        </div>

        {/* Stats globales */}
        {!isLoading && stats.total > 0 && (
          <section className="grid grid-cols-3 gap-4">
            {[
              { label: 'Pronósticos totales', value: stats.total,    icon: '🔮' },
              { label: 'Con puntos',           value: stats.conPuntos, icon: '✅' },
              { label: 'Puntos acumulados',    value: stats.totalPts, icon: '⭐' },
            ].map(({ label, value, icon }) => (
              <article key={label} className="glass p-4 text-center space-y-1">
                <span className="text-xl">{icon}</span>
                <p className="text-2xl font-black text-white">{value}</p>
                <p className="text-xs text-slate-500">{label}</p>
              </article>
            ))}
          </section>
        )}

        {/* Error */}
        {error && (
          <div className="glass p-4 border-red-500/30 text-red-400 text-sm flex gap-2">
            <span>⚠️</span> {error}
          </div>
        )}

        {/* Loading */}
        {isLoading && (
          <div className="space-y-4">
            {[0,1].map(i => <Skeleton key={i} className="h-64" />)}
          </div>
        )}

        {/* Grupos con pronósticos */}
        {!isLoading && data.length > 0 && (
          <div className="space-y-4">
            {data.map(({ grupo, preds }) => (
              <GrupoSection key={grupo.id} grupo={grupo} preds={preds} navigate={navigate} />
            ))}
          </div>
        )}

        {/* Vacío */}
        {!isLoading && data.length === 0 && !error && (
          <div className="glass p-12 text-center space-y-4">
            <p className="text-5xl">🔮</p>
            <p className="text-white font-semibold text-lg">Todavía no cargaste ningún pronóstico</p>
            <p className="text-slate-400 text-sm">
              Entrá a un grupo desde el Dashboard y empezá a predecir.
            </p>
            <button
              onClick={() => navigate('/dashboard')}
              className="mt-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white
                bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition"
            >
              Ir al Dashboard →
            </button>
          </div>
        )}

      </main>
    </>
  )
}
