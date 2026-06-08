import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../services/supabaseClient'

/* ── Helpers ─────────────────────────────────────────────────────── */
function Skeleton({ className = '' }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />
}

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' }

/* ── Hook ────────────────────────────────────────────────────────── */
function useMisGrupos(userId) {
  const [grupos,    setGrupos]    = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error,     setError]     = useState(null)
  const [tick,      setTick]      = useState(0)

  const reload = () => setTick(t => t + 1)

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        /* 1 ─ Grupos en los que participa el usuario */
        const { data: membs, error: mErr } = await supabase
          .from('prode_group_members')
          .select('group_id, role')
          .eq('user_id', userId)
        if (mErr) throw mErr
        if (!membs?.length) { if (!cancelled) { setGrupos([]); setIsLoading(false) }; return }

        const groupIds = membs.map(m => m.group_id)
        const roleMap  = Object.fromEntries(membs.map(m => [m.group_id, m.role]))

        /* 2 ─ Info de cada grupo + torneo */
        const { data: grps, error: gErr } = await supabase
          .from('prode_groups')
          .select('id, name, description, max_members, invite_code, is_private, tournament:tournament_id(id, name)')
          .in('id', groupIds)
          .order('created_at', { ascending: false })
        if (gErr) throw gErr

        /* 3 ─ Todos los miembros de esos grupos */
        const { data: allMembs } = await supabase
          .from('prode_group_members')
          .select('group_id, user_id')
          .in('group_id', groupIds)

        /* 4 ─ Datos de usuarios */
        const allUserIds = [...new Set((allMembs ?? []).map(m => m.user_id))]
        const { data: users } = await supabase
          .from('prode_users')
          .select('id, name')
          .in('id', allUserIds)
        const userMap = Object.fromEntries((users ?? []).map(u => [u.id, u]))


        /* 6 ─ Predicciones (puntos) filtradas por group_id */
        let predMap = {}   // `${userId}_${groupId}` → points
        if (allUserIds.length && groupIds.length) {
          const { data: preds } = await supabase
            .from('prode_predictions')
            .select('user_id, group_id, points')
            .in('user_id', allUserIds)
            .in('group_id', groupIds)
          ;(preds ?? []).forEach(p => {
            if (!p.group_id) return
            const key = `${p.user_id}_${p.group_id}`
            predMap[key] = (predMap[key] ?? 0) + (p.points ?? 0)
          })
        }

        /* 7 ─ Armar estructura final */
        const gruposEnriquecidos = (grps ?? []).map(g => {
          const tid         = g.tournament?.id
          const membsOfGrp  = (allMembs ?? []).filter(m => m.group_id === g.id)
          const membsConPts = membsOfGrp.map(m => ({
            id:     m.user_id,
            name:   userMap[m.user_id]?.name ?? '?',
            points: predMap[`${m.user_id}_${g.id}`] ?? 0,
          })).sort((a, b) => b.points - a.points).map((u, i) => ({ ...u, rank: i + 1 }))

          const myEntry = membsConPts.find(u => u.id === userId)

          return {
            ...g,
            myRole:       roleMap[g.id] ?? 'member',
            memberCount:  membsOfGrp.length,
            leaderboard:  membsConPts,
            myPoints:     myEntry?.points ?? 0,
            myRank:       myEntry?.rank   ?? membsConPts.length,
          }
        })

        if (!cancelled) setGrupos(gruposEnriquecidos)
      } catch (e) {
        if (!cancelled) setError(e.message ?? 'Error cargando grupos.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [userId, tick])

  return { grupos, isLoading, error, reload }
}

/* ── Group Card ──────────────────────────────────────────────────── */
function GrupoCard({ grupo, userId, onClick }) {
  const top4 = grupo.leaderboard.slice(0, 4)

  return (
    <article
      onClick={onClick}
      className="glass p-5 space-y-4 cursor-pointer
        hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-500/10
        active:scale-[0.98] transition-all duration-200 group"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-bold text-white text-base truncate group-hover:text-indigo-200 transition-colors">
            {grupo.name}
          </h2>
          {grupo.tournament
            ? <p className="text-xs text-indigo-400 mt-0.5 truncate">🏆 {grupo.tournament.name}</p>
            : <p className="text-xs text-slate-600 mt-0.5">Sin torneo asignado</p>
          }
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {grupo.myRole === 'admin' && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300">Admin</span>
          )}
          <span className="text-xs text-slate-500">👥 {grupo.memberCount}</span>
        </div>
      </div>

      {/* Mi posición highlight */}
      <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20">
        <span className="text-2xl font-black text-indigo-400">#{grupo.myRank}</span>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-400">Mi posición</p>
          <p className="text-lg font-bold text-white leading-none">{grupo.myPoints} pts</p>
        </div>
        <span className="text-xs text-indigo-400 group-hover:translate-x-1 transition-transform">→</span>
      </div>

      {/* Top 4 */}
      {top4.length > 0 && (
        <ul className="space-y-1.5">
          {top4.map(u => (
            <li key={u.id}
              className={`flex items-center gap-2 text-xs ${u.id === userId ? 'text-indigo-300 font-semibold' : 'text-slate-400'}`}
            >
              <span className="w-5 shrink-0 text-center">
                {MEDAL[u.rank] ?? `${u.rank}.`}
              </span>
              <span className="flex-1 truncate">{u.name}{u.id === userId ? ' (vos)' : ''}</span>
              <span className="font-bold text-white">{u.points}</span>
            </li>
          ))}
        </ul>
      )}

      {top4.length === 0 && (
        <p className="text-xs text-slate-600 text-center py-1">Sin pronósticos aún — ¡empezá primero!</p>
      )}
    </article>
  )
}

/* ── Join Group Card ─────────────────────────────────────────────── */
function JoinGroupCard({ userId, onJoined }) {
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [err, setErr] = useState('')
  const [success, setSuccess] = useState('')

  const handleJoin = async (e) => {
    e.preventDefault()
    if (!code.trim()) return
    setJoining(true)
    setErr('')
    setSuccess('')

    try {
      // 1. Buscar grupo por código de invitación
      const { data: grupo, error: gErr } = await supabase
        .from('prode_groups')
        .select('id, name, max_members')
        .eq('invite_code', code.trim().toUpperCase())
        .maybeSingle()

      if (gErr) throw gErr
      if (!grupo) {
        setErr('Código no válido o grupo no encontrado.')
        setJoining(false)
        return
      }

      // 2. Verificar si ya es miembro
      const { data: member, error: mErr } = await supabase
        .from('prode_group_members')
        .select('role')
        .eq('group_id', grupo.id)
        .eq('user_id', userId)
        .maybeSingle()

      if (mErr) throw mErr
      if (member) {
        setErr('Ya eres miembro de este grupo.')
        setJoining(false)
        return
      }

      // 3. Verificar cantidad actual de miembros
      const { count, error: countErr } = await supabase
        .from('prode_group_members')
        .select('*', { count: 'exact', head: true })
        .eq('group_id', grupo.id)

      if (countErr) throw countErr
      if (count >= grupo.max_members) {
        setErr('El grupo ya alcanzó el límite de miembros.')
        setJoining(false)
        return
      }

      // 4. Unirse
      const { error: insErr } = await supabase
        .from('prode_group_members')
        .insert({
          group_id: grupo.id,
          user_id: userId,
          role: 'member'
        })

      if (insErr) throw insErr

      setSuccess(`¡Te uniste a "${grupo.name}"!`)
      setCode('')
      if (onJoined) {
        setTimeout(() => {
          onJoined(grupo.id)
        }, 1200)
      }
    } catch (error) {
      setErr(error.message || 'Error al unirse.')
    } finally {
      setJoining(false)
    }
  }

  return (
    <article className="glass p-5 flex flex-col justify-between border-dashed border-2 border-indigo-500/20 hover:border-indigo-500/40 transition-all duration-200">
      <div className="space-y-3">
        <div>
          <h2 className="font-bold text-white text-base">🔗 Unirse a un grupo</h2>
          <p className="text-xs text-slate-400 mt-1">Ingresá el código de invitación para registrarte en ese prode.</p>
        </div>
        <form onSubmit={handleJoin} className="space-y-3">
          <input
            type="text"
            placeholder="Ej: ABC123XYZ"
            value={code}
            onChange={e => setCode(e.target.value.toUpperCase().trim())}
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition text-sm font-mono uppercase"
          />
          {err && <p className="text-xs text-red-400 flex gap-1 items-center"><span>⚠️</span> {err}</p>}
          {success && <p className="text-xs text-emerald-400 flex gap-1 items-center"><span>✅</span> {success}</p>}
          <button
            type="submit"
            disabled={joining || !code.trim()}
            className="w-full py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition duration-200"
          >
            {joining ? 'Uniéndose...' : 'Unirse al grupo'}
          </button>
        </form>
      </div>
    </article>
  )
}

/* ── Page ────────────────────────────────────────────────────────── */
export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { grupos, isLoading, error, reload } = useMisGrupos(user?.id)

  return (
    <>
      <Navbar />
      <main className="pt-20 pb-12 px-4 max-w-6xl mx-auto space-y-8">

        {/* Hero */}
        <section className="glass p-6 flex items-center gap-4">
          <div className="w-14 h-14 shrink-0 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600
            flex items-center justify-center text-2xl font-bold select-none">
            {user?.name?.[0]?.toUpperCase() ?? '?'}
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">¡Hola, {user?.name}! 👋</h1>
            <p className="text-slate-400 text-sm">
              {isLoading
                ? 'Cargando tus prodes…'
                : grupos.length > 0
                  ? `Estás en ${grupos.length} prode${grupos.length > 1 ? 's' : ''}. Seleccioná uno para ver el detalle.`
                  : 'Aún no pertenecés a ningún prode. ¡Creá o uníte a uno!'
              }
            </p>
          </div>
        </section>

        {/* Error */}
        {error && (
          <div className="glass p-4 border-red-500/30 text-red-400 text-sm flex gap-2">
            <span>⚠️</span> {error}
          </div>
        )}

        {/* Skeletons */}
        {isLoading && (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0,1,2].map(i => <Skeleton key={i} className="h-52" />)}
          </div>
        )}

        {/* Cards de grupos */}
        {!isLoading && grupos.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-4">Mis prodes</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {grupos.map(g => (
                <GrupoCard
                  key={g.id}
                  grupo={g}
                  userId={user?.id}
                  onClick={() => navigate(`/grupo/${g.id}`)}
                />
              ))}
              <JoinGroupCard userId={user?.id} onJoined={(groupId) => { reload(); navigate(`/grupo/${groupId}`) }} />
            </div>
          </section>
        )}

        {/* Vacío */}
        {!isLoading && grupos.length === 0 && !error && (
          <div className="max-w-md mx-auto space-y-6">
            <div className="glass p-12 text-center space-y-4">
              <p className="text-5xl">⚽</p>
              <p className="text-white font-semibold text-lg">No estás en ningún prode todavía</p>
              <p className="text-slate-400 text-sm">Creá un grupo o pedí el código de invitación a alguien.</p>
              <button
                onClick={() => navigate('/grupos')}
                className="mt-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white
                  bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition"
              >
                Ir a Grupos →
              </button>
            </div>
            
            <JoinGroupCard userId={user?.id} onJoined={(groupId) => { reload(); navigate(`/grupo/${groupId}`) }} />
          </div>
        )}

      </main>
    </>
  )
}
