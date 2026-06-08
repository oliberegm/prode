import { useState, useEffect, useCallback } from 'react'
import Navbar from '../components/Navbar'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../services/supabaseClient'

/* ══════════════════════════════════════════════════════════════════
   Hook
══════════════════════════════════════════════════════════════════ */
function useGrupos() {
  const { user } = useAuth()
  const [grupos,      setGrupos]      = useState([])
  const [tournaments, setTournaments] = useState([])
  const [isLoading,   setIsLoading]   = useState(true)
  const [error,       setError]       = useState(null)
  const [tick,        setTick]        = useState(0)

  const reload = useCallback(() => setTick(t => t + 1), [])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        // Torneos disponibles para asignar
        const { data: tours, error: tErr } = await supabase
          .from('prode_tournaments')
          .select('id, name')
          .order('start_date', { ascending: false })

        if (tErr) throw tErr
        if (!cancelled) setTournaments(tours ?? [])

        if (!user?.id) return

        // Membresías del usuario
        const { data: memberships, error: mErr } = await supabase
          .from('prode_group_members')
          .select('group_id')
          .eq('user_id', user.id)

        if (mErr) throw mErr
        const memberGroupIds = (memberships ?? []).map(m => m.group_id)

        // Grupos donde el usuario es owner O miembro
        const orFilter = `owner_id.eq.${user.id}${
          memberGroupIds.length ? `,id.in.(${memberGroupIds.join(',')})` : ''
        }`

        const { data: g, error: gErr } = await supabase
          .from('prode_groups')
          .select('id, name, description, invite_code, is_private, max_members, owner_id, created_at, tournament:tournament_id ( id, name )')
          .or(orFilter)
          .order('created_at', { ascending: false })

        if (gErr) throw gErr

        // Contar miembros por grupo
        const groupIds = (g ?? []).map(gr => gr.id)
        let memberCounts = {}
        if (groupIds.length > 0) {
          const { data: counts } = await supabase
            .from('prode_group_members')
            .select('group_id')
            .in('group_id', groupIds)
          ;(counts ?? []).forEach(({ group_id }) => {
            memberCounts[group_id] = (memberCounts[group_id] ?? 0) + 1
          })
        }

        const enriched = (g ?? []).map(gr => ({
          ...gr,
          member_count: memberCounts[gr.id] ?? 0,
        }))

        if (!cancelled) setGrupos(enriched)
      } catch (e) {
        if (!cancelled) setError(e.message ?? 'Error cargando grupos.')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [user?.id, tick])

  return { grupos, tournaments, isLoading, error, reload }
}

/* ══════════════════════════════════════════════════════════════════
   Modal — Crear grupo
══════════════════════════════════════════════════════════════════ */
const inputCls = `w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white
  placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition text-sm`

function Field({ label, id, children }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm text-slate-300 font-medium block">{label}</label>
      {children}
    </div>
  )
}

function ModalNuevoGrupo({ tournaments, onClose, onCreated }) {
  const { user } = useAuth()
  const [form, setForm] = useState({
    name:          '',
    description:   '',
    tournament_id: tournaments[0]?.id ?? '',
    is_private:    false,
    max_members:   50,
  })
  const [saving, setSaving] = useState(false)
  const [err,    setErr]    = useState('')

  const set = k => v => setForm(f => ({ ...f, [k]: v }))

  const handleSubmit = async e => {
    e.preventDefault()
    if (!form.name.trim()) return setErr('El nombre es obligatorio.')
    if (!user?.id)         return setErr('Sesión expirada, volvé a loguearte.')

    setSaving(true)
    setErr('')
    try {
      const { data: grupo, error: gErr } = await supabase
        .from('prode_groups')
        .insert({
          name:          form.name.trim(),
          description:   form.description.trim() || null,
          tournament_id: form.tournament_id || null,
          owner_id:      user.id,
          is_private:    form.is_private,
          max_members:   Number(form.max_members),
        })
        .select('id')
        .single()

      if (gErr) throw gErr

      await supabase.from('prode_group_members').insert({
        group_id: grupo.id,
        user_id:  user.id,
        role:     'admin',
      })

      onCreated()
    } catch (e) {
      setErr(e.message ?? 'Error al crear el grupo.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(4px)' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <div className="glass w-full max-w-md p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">🏆 Nuevo grupo</h2>
          <button onClick={onClose} aria-label="Cerrar"
            className="text-slate-400 hover:text-white transition-colors text-2xl leading-none">×</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Nombre del grupo *" id="g-name">
            <input id="g-name" type="text" maxLength={60}
              value={form.name} onChange={e => set('name')(e.target.value)}
              placeholder="Ej: La Banda del Prode" required className={inputCls} />
          </Field>

          <Field label="Descripción" id="g-desc">
            <textarea id="g-desc" rows={2} maxLength={200}
              value={form.description} onChange={e => set('description')(e.target.value)}
              placeholder="Opcional" className={`${inputCls} resize-none`} />
          </Field>

          <Field label="Torneo asignado" id="g-tournament">
            <select id="g-tournament" value={form.tournament_id}
              onChange={e => set('tournament_id')(e.target.value)} className={inputCls}>
              <option value="">— Sin torneo —</option>
              {tournaments.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>

          <Field label={`Máximo de miembros: ${form.max_members}`} id="g-max">
            <input id="g-max" type="range" min={2} max={100} step={1}
              value={form.max_members} onChange={e => set('max_members')(e.target.value)}
              className="w-full accent-indigo-500" />
          </Field>

          <label className="flex items-center gap-3 cursor-pointer select-none">
            <div role="switch" aria-checked={form.is_private}
              onClick={() => set('is_private')(!form.is_private)}
              className={`relative w-10 h-5 rounded-full transition-colors duration-200 ${
                form.is_private ? 'bg-indigo-500' : 'bg-white/10'}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200 ${
                form.is_private ? 'translate-x-5' : ''}`} />
            </div>
            <span className="text-sm text-slate-300">Grupo privado (solo por código de invitación)</span>
          </label>

          {err && (
            <p role="alert" className="text-red-400 text-sm flex gap-1 items-center">
              <span>⚠️</span> {err}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-slate-400 bg-white/5 hover:bg-white/10 transition">
              Cancelar
            </button>
            <button id="btn-crear-grupo" type="submit" disabled={saving}
              className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white
                bg-gradient-to-r from-indigo-500 to-violet-500
                hover:from-indigo-400 hover:to-violet-400
                disabled:opacity-50 disabled:cursor-not-allowed transition-all">
              {saving ? 'Creando…' : 'Crear grupo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Grupo Card
══════════════════════════════════════════════════════════════════ */
function GrupoCard({ grupo, userId }) {
  const isOwner    = grupo.owner_id === userId
  const memberCount = grupo.member_count ?? 0

  return (
    <article className="glass p-5 space-y-4 hover:border-indigo-500/40 transition-all duration-200">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold text-white truncate">{grupo.name}</h2>
          {grupo.tournament && (
            <p className="text-xs text-indigo-300 mt-0.5 truncate">🏆 {grupo.tournament.name}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {isOwner && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300">Admin</span>
          )}
          {grupo.is_private && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-slate-400">🔒 Privado</span>
          )}
        </div>
      </div>

      {grupo.description && (
        <p className="text-sm text-slate-400 line-clamp-2">{grupo.description}</p>
      )}

      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>👥 {memberCount} / {grupo.max_members} miembros</span>
        {grupo.invite_code && (
          <button
            title="Copiar código de invitación"
            onClick={() => navigator.clipboard?.writeText(grupo.invite_code)}
            className="flex items-center gap-1 hover:text-indigo-300 transition-colors"
          >
            <span className="font-mono bg-white/5 px-2 py-0.5 rounded">{grupo.invite_code}</span>
            <span>📋</span>
          </button>
        )}
      </div>
    </article>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Skeleton
══════════════════════════════════════════════════════════════════ */
function Skeleton({ className = '' }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />
}

/* ══════════════════════════════════════════════════════════════════
   Page
══════════════════════════════════════════════════════════════════ */
export default function GruposPage() {
  const { user } = useAuth()
  const { grupos, tournaments, isLoading, error, reload } = useGrupos()
  const [showModal, setShowModal] = useState(false)

  const handleCreated = () => {
    setShowModal(false)
    reload()
  }

  return (
    <>
      <Navbar />
      <main className="pt-20 pb-12 px-4 max-w-6xl mx-auto space-y-6">

        <div className="flex items-center justify-between gap-4 flex-wrap">
          <h1 className="text-2xl font-bold text-white">👥 Grupos</h1>
          <button
            id="btn-nuevo-grupo"
            onClick={() => setShowModal(true)}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-white
              bg-gradient-to-r from-indigo-500 to-violet-500
              hover:from-indigo-400 hover:to-violet-400
              transition-all duration-200 shadow-lg shadow-indigo-500/25"
          >
            + Nuevo grupo
          </button>
        </div>

        {error && (
          <div className="glass p-4 border-red-500/30 text-red-400 text-sm flex gap-2 items-center">
            <span>⚠️</span> {error}
          </div>
        )}

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36" />)}
          </div>
        )}

        {!isLoading && grupos.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {grupos.map(g => (
              <li key={g.id}>
                <GrupoCard grupo={g} userId={user?.id} />
              </li>
            ))}
          </ul>
        )}

        {!isLoading && grupos.length === 0 && !error && (
          <div className="glass p-12 text-center space-y-4">
            <p className="text-5xl">👥</p>
            <p className="text-white font-semibold">Aún no pertenecés a ningún grupo</p>
            <p className="text-slate-400 text-sm">Creá uno o pedí el código de invitación a alguien.</p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white
                bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition"
            >
              Crear mi primer grupo
            </button>
          </div>
        )}
      </main>

      {showModal && (
        <ModalNuevoGrupo
          tournaments={tournaments}
          onClose={() => setShowModal(false)}
          onCreated={handleCreated}
        />
      )}
    </>
  )
}
