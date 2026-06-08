import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'
import { supabase } from '../services/supabaseClient'

/* ══════════════════════════════════════════════════════════════════
   Helpers
══════════════════════════════════════════════════════════════════ */
function fmtDate(iso) {
  return new Date(iso).toLocaleString('es-AR', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: 'America/Argentina/Buenos_Aires',
  })
}

function getResult(h, a) {
  if (h > a) return 'L'   // local gana
  if (a > h) return 'V'   // visitante gana
  return 'E'               // empate
}

function calcPoints(predH, predA, realH, realA) {
  if (predH === realH && predA === realA) return 3            // exacto
  if (getResult(predH, predA) === getResult(realH, realA)) return 1  // resultado correcto
  return 0
}

function Skeleton({ className = '' }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />
}

function Toast({ msg, type = 'ok' }) {
  if (!msg) return null
  return (
    <div className={`fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold animate-bounce-once ${
      type === 'ok' ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'
    }`}>
      {type === 'ok' ? '✅' : '⚠️'} {msg}
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   TAB: RESULTADOS
══════════════════════════════════════════════════════════════════ */
function TabResultados({ onToast }) {
  const [tournaments, setTournaments] = useState([])
  const [selTour,     setSelTour]     = useState('')
  const [matches,     setMatches]     = useState([])
  const [scores,      setScores]      = useState({})   // matchId → {home, away}
  const [saving,      setSaving]      = useState({})
  const [loading,     setLoading]     = useState(false)

  /* Cargar torneos */
  useEffect(() => {
    supabase.from('prode_tournaments').select('id, name').order('start_date', { ascending: false })
      .then(({ data }) => {
        setTournaments(data ?? [])
        if (data?.[0]) setSelTour(data[0].id)
      })
  }, [])

  /* Cargar partidos del torneo seleccionado */
  useEffect(() => {
    if (!selTour) return
    setLoading(true)
    supabase.from('prode_matches')
      .select('id, match_date, round, status, venue, home_score, away_score, home_team:home_team_id(name,short_name,logo_url), away_team:away_team_id(name,short_name,logo_url)')
      .eq('tournament_id', selTour)
      .order('match_date', { ascending: true })
      .then(({ data }) => {
        setMatches(data ?? [])
        const init = {}
        ;(data ?? []).forEach(m => {
          init[m.id] = { home: m.home_score ?? '', away: m.away_score ?? '' }
        })
        setScores(init)
        setLoading(false)
      })
  }, [selTour])

  const setScore = (matchId, side, val) => {
    const clean = val.replace(/\D/g, '').slice(0, 2)
    setScores(s => ({ ...s, [matchId]: { ...s[matchId], [side]: clean } }))
  }

  const saveResult = async (match) => {
    const f = scores[match.id] ?? {}
    if (f.home === '' || f.away === '') return onToast('Ingresá ambos scores', 'err')

    setSaving(s => ({ ...s, [match.id]: true }))
    try {
      const homeScore = Number(f.home)
      const awayScore = Number(f.away)

      /* 1 — Actualizar partido */
      const { error: mErr } = await supabase
        .from('prode_matches')
        .update({ home_score: homeScore, away_score: awayScore, status: 'finished' })
        .eq('id', match.id)
      if (mErr) throw mErr

      /* 2 — Calcular puntos de todas las predicciones de este partido */
      const { data: preds } = await supabase
        .from('prode_predictions')
        .select('id, home_score, away_score')
        .eq('match_id', match.id)

      if (preds?.length) {
        const updates = preds.map(p => ({
          id: p.id,
          points: calcPoints(p.home_score, p.away_score, homeScore, awayScore),
        }))
        /* Actualizar puntos uno a uno (Supabase free no soporta bulk update fácil) */
        await Promise.all(updates.map(u =>
          supabase.from('prode_predictions').update({ points: u.points }).eq('id', u.id)
        ))
      }

      /* 3 — Reflejar en estado local */
      setMatches(ms => ms.map(m2 =>
        m2.id === match.id
          ? { ...m2, home_score: homeScore, away_score: awayScore, status: 'finished' }
          : m2
      ))
      onToast(`Resultado guardado y ${preds?.length ?? 0} pronóstico(s) actualizados`)
    } catch(e) {
      onToast(e.message ?? 'Error al guardar', 'err')
    } finally {
      setSaving(s => ({ ...s, [match.id]: false }))
    }
  }

  /* Agrupar por ronda */
  const grouped = matches.reduce((acc, m) => {
    ;(acc[m.round] = acc[m.round] || []).push(m)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Selector de torneo */}
      <div className="flex items-center gap-3 flex-wrap">
        <label className="text-sm text-slate-400 font-medium shrink-0">Torneo:</label>
        <select
          value={selTour}
          onChange={e => setSelTour(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm
            focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          {tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <span className="text-xs text-slate-500">{matches.length} partidos</span>
      </div>

      {loading && <Skeleton className="h-64" />}

      {!loading && Object.entries(grouped).map(([round, ms]) => (
        <div key={round} className="space-y-2">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">{round}</p>
          {ms.map(m => {
            const f = scores[m.id] ?? { home: '', away: '' }
            const isDone = m.status === 'finished'
            const scoreChanged = isDone
              ? String(f.home) !== String(m.home_score) || String(f.away) !== String(m.away_score)
              : f.home !== '' || f.away !== ''

            return (
              <article key={m.id} className={`rounded-xl border px-4 py-3 space-y-2 transition-all ${
                isDone ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-white/3 border-white/8'
              }`}>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{fmtDate(m.match_date)} · {m.venue?.split(',')[0]}</span>
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${
                    isDone ? 'bg-emerald-500/20 text-emerald-400' : 'bg-white/5 text-slate-500'
                  }`}>
                    {isDone ? '✅ Finalizado' : '🕐 Programado'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Local */}
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <img src={m.home_team.logo_url} alt="" className="w-8 h-6 object-contain shrink-0" />
                    <span className="text-sm font-semibold text-white truncate">{m.home_team.short_name}</span>
                  </div>

                  {/* Score inputs */}
                  <div className="flex items-center gap-2 shrink-0">
                    <input type="text" inputMode="numeric" maxLength={2}
                      value={f.home}
                      onChange={e => setScore(m.id, 'home', e.target.value)}
                      className="w-12 h-10 text-center rounded-lg bg-white/10 border border-white/15 text-white text-lg font-black
                        focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                    />
                    <span className="text-slate-600 font-bold">–</span>
                    <input type="text" inputMode="numeric" maxLength={2}
                      value={f.away}
                      onChange={e => setScore(m.id, 'away', e.target.value)}
                      className="w-12 h-10 text-center rounded-lg bg-white/10 border border-white/15 text-white text-lg font-black
                        focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                    />
                  </div>

                  {/* Visitante */}
                  <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                    <span className="text-sm font-semibold text-white truncate">{m.away_team.short_name}</span>
                    <img src={m.away_team.logo_url} alt="" className="w-8 h-6 object-contain shrink-0" />
                  </div>
                </div>

                {(scoreChanged || isDone) && (
                  <button
                    onClick={() => saveResult(m)}
                    disabled={saving[m.id]}
                    className="w-full py-1.5 rounded-lg text-xs font-bold transition-all
                      bg-indigo-500/25 text-indigo-300 hover:bg-indigo-500/40
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving[m.id]
                      ? '⏳ Guardando y calculando puntos…'
                      : isDone && !scoreChanged
                        ? '🔄 Recalcular puntos'
                        : '💾 Guardar resultado + calcular puntos'}
                  </button>
                )}
              </article>
            )
          })}
        </div>
      ))}

      {!loading && matches.length === 0 && (
        <div className="glass p-10 text-center text-slate-500">
          <p className="text-2xl mb-2">📭</p>
          <p>No hay partidos para este torneo.</p>
        </div>
      )}
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   TAB: TORNEOS
══════════════════════════════════════════════════════════════════ */
function TabTorneos({ onToast }) {
  const [tournaments, setTournaments] = useState([])
  const [loading,     setLoading]     = useState(true)
  const [form,        setForm]        = useState({ name:'', description:'', start_date:'', end_date:'', is_active:false })
  const [editing,     setEditing]     = useState(null)   // id del torneo en edición
  const [saving,      setSaving]      = useState(false)

  const loadTournaments = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('prode_tournaments')
      .select('id, name, description, start_date, end_date, is_active')
      .order('start_date', { ascending: false })
    setTournaments(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { loadTournaments() }, [loadTournaments])

  const inputCls = `w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white text-sm
    placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition`

  const startEdit = (t) => {
    setEditing(t.id)
    setForm({
      name:        t.name,
      description: t.description ?? '',
      start_date:  t.start_date?.slice(0,10) ?? '',
      end_date:    t.end_date?.slice(0,10)   ?? '',
      is_active:   t.is_active,
    })
  }

  const resetForm = () => { setEditing(null); setForm({ name:'', description:'', start_date:'', end_date:'', is_active:false }) }

  const handleSubmit = async e => {
    e.preventDefault()
    if (!form.name.trim()) return onToast('El nombre es obligatorio', 'err')
    setSaving(true)
    try {
      const payload = {
        name:        form.name.trim(),
        description: form.description.trim() || null,
        start_date:  form.start_date || null,
        end_date:    form.end_date   || null,
        is_active:   form.is_active,
      }
      if (editing) {
        const { error } = await supabase.from('prode_tournaments').update(payload).eq('id', editing)
        if (error) throw error
        onToast('Torneo actualizado')
      } else {
        const { error } = await supabase.from('prode_tournaments').insert(payload)
        if (error) throw error
        onToast('Torneo creado')
      }
      resetForm()
      loadTournaments()
    } catch(e) {
      onToast(e.message ?? 'Error', 'err')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (t) => {
    const { error } = await supabase.from('prode_tournaments').update({ is_active: !t.is_active }).eq('id', t.id)
    if (error) return onToast(error.message, 'err')
    onToast(`Torneo ${!t.is_active ? 'activado' : 'desactivado'}`)
    loadTournaments()
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Formulario */}
      <section className="glass p-6 space-y-4">
        <h3 className="font-bold text-white">{editing ? '✏️ Editar torneo' : '➕ Nuevo torneo'}</h3>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Nombre *</label>
            <input type="text" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))}
              placeholder="Copa Mundial 2026" className={inputCls} required />
          </div>
          <div>
            <label className="text-xs text-slate-400 font-medium block mb-1">Descripción</label>
            <textarea rows={2} value={form.description} onChange={e => setForm(f => ({...f, description: e.target.value}))}
              placeholder="Descripción opcional" className={`${inputCls} resize-none`} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 font-medium block mb-1">Fecha inicio</label>
              <input type="date" value={form.start_date} onChange={e => setForm(f => ({...f, start_date: e.target.value}))} className={inputCls} />
            </div>
            <div>
              <label className="text-xs text-slate-400 font-medium block mb-1">Fecha fin</label>
              <input type="date" value={form.end_date} onChange={e => setForm(f => ({...f, end_date: e.target.value}))} className={inputCls} />
            </div>
          </div>
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <div role="switch" aria-checked={form.is_active}
              onClick={() => setForm(f => ({...f, is_active: !f.is_active}))}
              className={`relative w-10 h-5 rounded-full transition-colors ${form.is_active ? 'bg-indigo-500' : 'bg-white/10'}`}>
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.is_active ? 'translate-x-5' : ''}`} />
            </div>
            <span className="text-sm text-slate-300">Torneo activo</span>
          </label>
          <div className="flex gap-2 pt-1">
            {editing && (
              <button type="button" onClick={resetForm}
                className="flex-1 py-2 rounded-lg text-sm text-slate-400 bg-white/5 hover:bg-white/10 transition">
                Cancelar
              </button>
            )}
            <button type="submit" disabled={saving}
              className="flex-1 py-2 rounded-lg text-sm font-bold text-white
                bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition
                disabled:opacity-50 disabled:cursor-not-allowed">
              {saving ? 'Guardando…' : editing ? 'Actualizar' : 'Crear torneo'}
            </button>
          </div>
        </form>
      </section>

      {/* Lista de torneos */}
      <section className="space-y-3">
        <h3 className="font-bold text-white">📋 Torneos existentes</h3>
        {loading && <Skeleton className="h-40" />}
        {!loading && tournaments.length === 0 && (
          <div className="glass p-8 text-center text-slate-500 text-sm">Sin torneos.</div>
        )}
        {!loading && tournaments.map(t => (
          <div key={t.id} className={`glass p-4 space-y-3 ${t.is_active ? 'border-indigo-500/30' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-white text-sm">{t.name}</p>
                {t.description && <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>}
                {t.start_date && (
                  <p className="text-xs text-slate-500 mt-1">
                    {new Date(t.start_date).toLocaleDateString('es-AR')}
                    {t.end_date ? ` → ${new Date(t.end_date).toLocaleDateString('es-AR')}` : ''}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                {t.is_active && <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">Activo</span>}
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => startEdit(t)}
                className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/5 text-slate-300 hover:bg-white/10 transition">
                ✏️ Editar
              </button>
              <button onClick={() => toggleActive(t)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
                  t.is_active
                    ? 'bg-red-500/15 text-red-400 hover:bg-red-500/25'
                    : 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                }`}>
                {t.is_active ? '⏸ Desactivar' : '▶ Activar'}
              </button>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   TAB: PARTIDOS
══════════════════════════════════════════════════════════════════ */
const EMPTY_MATCH = {
  tournament_id: '', round: '', match_date: '', deadline: '',
  venue: '', home_team_id: '', away_team_id: '',
}

function TabPartidos({ onToast }) {
  const [tournaments, setTournaments] = useState([])
  const [selTour,     setSelTour]     = useState('')
  const [teams,       setTeams]       = useState([])
  const [matches,     setMatches]     = useState([])
  const [loading,     setLoading]     = useState(false)
  const [form,        setForm]        = useState(EMPTY_MATCH)
  const [editingId,   setEditingId]   = useState(null)
  const [saving,      setSaving]      = useState(false)
  const [showForm,    setShowForm]    = useState(false)

  const inputCls = `w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm
    placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition`

  /* Cargar torneos y equipos */
  useEffect(() => {
    Promise.all([
      supabase.from('prode_tournaments').select('id,name').order('start_date',{ascending:false}),
      supabase.from('prode_teams').select('id,name,short_name,logo_url').order('name'),
    ]).then(([{ data: ts }, { data: tms }]) => {
      setTournaments(ts ?? [])
      setTeams(tms ?? [])
      if (ts?.[0]) { setSelTour(ts[0].id); setForm(f => ({ ...f, tournament_id: ts[0].id })) }
    })
  }, [])

  /* Cargar partidos */
  const loadMatches = useCallback(async (tid) => {
    if (!tid) return
    setLoading(true)
    const { data } = await supabase
      .from('prode_matches')
      .select('id, match_date, deadline, round, status, venue, home_score, away_score, home_team:home_team_id(id,name,short_name,logo_url), away_team:away_team_id(id,name,short_name,logo_url)')
      .eq('tournament_id', tid)
      .order('match_date', { ascending: true })
    setMatches(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { if (selTour) loadMatches(selTour) }, [selTour, loadMatches])

  const handleTourChange = (tid) => {
    setSelTour(tid)
    setForm(f => ({ ...f, tournament_id: tid }))
    resetForm()
  }

  const startNew = () => {
    setEditingId(null)
    setForm({ ...EMPTY_MATCH, tournament_id: selTour })
    setShowForm(true)
  }

  const startEdit = (m) => {
    setEditingId(m.id)
    // Convertir ISO a datetime-local (quitar segundos y zona)
    const toLocal = (iso) => iso ? new Date(iso).toISOString().slice(0,16) : ''
    setForm({
      tournament_id: selTour,
      round:         m.round ?? '',
      match_date:    toLocal(m.match_date),
      deadline:      toLocal(m.deadline),
      venue:         m.venue ?? '',
      home_team_id:  m.home_team.id,
      away_team_id:  m.away_team.id,
    })
    setShowForm(true)
  }

  const resetForm = () => {
    setEditingId(null)
    setForm({ ...EMPTY_MATCH, tournament_id: selTour })
    setShowForm(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const { tournament_id, round, match_date, home_team_id, away_team_id } = form
    if (!tournament_id || !round || !match_date || !home_team_id || !away_team_id)
      return onToast('Completá torneo, ronda, fecha y ambos equipos', 'err')
    if (home_team_id === away_team_id)
      return onToast('El local y visitante no pueden ser el mismo equipo', 'err')

    setSaving(true)
    try {
      const payload = {
        tournament_id,
        round:        form.round.trim(),
        match_date:   form.match_date,
        deadline:     form.deadline || null,
        venue:        form.venue.trim() || null,
        home_team_id: form.home_team_id,
        away_team_id: form.away_team_id,
        status:       'scheduled',
      }

      if (editingId) {
        const { error } = await supabase.from('prode_matches').update(payload).eq('id', editingId)
        if (error) throw error
        onToast('Partido actualizado')
      } else {
        const { error } = await supabase.from('prode_matches').insert(payload)
        if (error) throw error
        onToast('Partido creado')
      }
      resetForm()
      loadMatches(selTour)
    } catch(e) {
      onToast(e.message ?? 'Error', 'err')
    } finally {
      setSaving(false)
    }
  }

  const deleteMatch = async (matchId) => {
    if (!confirm('¿Eliminar este partido? También se borrarán sus pronósticos.')) return
    const { error } = await supabase.from('prode_matches').delete().eq('id', matchId)
    if (error) return onToast(error.message, 'err')
    onToast('Partido eliminado')
    loadMatches(selTour)
  }

  const grouped = matches.reduce((acc, m) => { ;(acc[m.round] = acc[m.round] || []).push(m); return acc }, {})

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <label className="text-sm text-slate-400 font-medium shrink-0">Torneo:</label>
        <select value={selTour} onChange={e => handleTourChange(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-white text-sm
            focus:outline-none focus:ring-2 focus:ring-indigo-500">
          {tournaments.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <span className="text-xs text-slate-500">{matches.length} partidos</span>
        <button onClick={startNew}
          className="ml-auto px-4 py-2 rounded-lg text-sm font-bold text-white
            bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition">
          ➕ Nuevo partido
        </button>
      </div>

      {/* Formulario inline */}
      {showForm && (
        <section className="glass p-5 space-y-4 border-indigo-500/30">
          <h3 className="font-bold text-white text-sm">{editingId ? '✏️ Editar partido' : '➕ Nuevo partido'}</h3>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Ronda / Fase *</label>
              <input type="text" value={form.round} onChange={e => setForm(f=>({...f,round:e.target.value}))}
                placeholder="Fase de Grupos · Fecha 1" className={inputCls} required />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Estadio / Sede</label>
              <input type="text" value={form.venue} onChange={e => setForm(f=>({...f,venue:e.target.value}))}
                placeholder="Estadio Azteca, México" className={inputCls} />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Fecha y hora del partido *</label>
              <input type="datetime-local" value={form.match_date} onChange={e => setForm(f=>({...f,match_date:e.target.value}))}
                className={inputCls} required />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Deadline de pronósticos</label>
              <input type="datetime-local" value={form.deadline} onChange={e => setForm(f=>({...f,deadline:e.target.value}))}
                className={inputCls} />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Equipo Local *</label>
              <select value={form.home_team_id} onChange={e => setForm(f=>({...f,home_team_id:e.target.value}))}
                className={inputCls} required>
                <option value="">— Seleccioná local —</option>
                {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Equipo Visitante *</label>
              <select value={form.away_team_id} onChange={e => setForm(f=>({...f,away_team_id:e.target.value}))}
                className={inputCls} required>
                <option value="">— Seleccioná visitante —</option>
                {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 flex gap-2 pt-1">
              <button type="button" onClick={resetForm}
                className="flex-1 py-2 rounded-lg text-sm text-slate-400 bg-white/5 hover:bg-white/10 transition">
                Cancelar
              </button>
              <button type="submit" disabled={saving}
                className="flex-1 py-2 rounded-lg text-sm font-bold text-white
                  bg-gradient-to-r from-indigo-500 to-violet-500 hover:opacity-90 transition
                  disabled:opacity-50 disabled:cursor-not-allowed">
                {saving ? 'Guardando…' : editingId ? 'Actualizar partido' : 'Crear partido'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Listado */}
      {loading && <Skeleton className="h-64" />}

      {!loading && Object.entries(grouped).map(([round, ms]) => (
        <div key={round} className="space-y-2">
          <p className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">{round}</p>
          {ms.map(m => (
            <article key={m.id} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/3 border border-white/8 hover:border-white/15 transition">
              {/* Equipos */}
              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                <img src={m.home_team.logo_url} alt="" className="w-7 h-5 object-contain shrink-0" />
                <span className="text-sm font-semibold text-white truncate">{m.home_team.short_name}</span>
              </div>
              <div className="shrink-0 text-center space-y-0.5">
                <p className="text-xs font-bold text-slate-500">
                  {m.status === 'finished' ? `${m.home_score} – ${m.away_score}` : 'vs'}
                </p>
                <p className="text-xs text-slate-600">{fmtDate(m.match_date)}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
                <span className="text-sm font-semibold text-white truncate">{m.away_team.short_name}</span>
                <img src={m.away_team.logo_url} alt="" className="w-7 h-5 object-contain shrink-0" />
              </div>
              {/* Acciones */}
              <div className="flex gap-1 shrink-0 ml-2">
                <button onClick={() => startEdit(m)}
                  className="px-2 py-1 rounded-lg text-xs bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white transition">
                  ✏️
                </button>
                <button onClick={() => deleteMatch(m.id)}
                  className="px-2 py-1 rounded-lg text-xs bg-red-500/10 text-red-400 hover:bg-red-500/20 transition">
                  🗑️
                </button>
              </div>
            </article>
          ))}
        </div>
      ))}

      {!loading && matches.length === 0 && (
        <div className="glass p-10 text-center text-slate-500">
          <p className="text-2xl mb-2">📭</p>
          <p className="text-sm">No hay partidos. Creá el primero con el botón "Nuevo partido".</p>
        </div>
      )}
    </div>
  )
}

/* ══════════════════════════════════════════════════════════════════
   Page
══════════════════════════════════════════════════════════════════ */
const TABS = [
  { key: 'resultados', label: '⚽ Resultados' },
  { key: 'partidos',   label: '📅 Partidos'   },
  { key: 'torneos',    label: '🏆 Torneos'     },
]

export default function AdminPage() {
  const navigate  = useNavigate()
  const [tab,     setTab]   = useState('resultados')
  const [toast,   setToast] = useState(null)

  const showToast = (msg, type = 'ok') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  return (
    <>
      <Navbar />
      <main className="pt-20 pb-12 px-4 max-w-6xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-white">⚙️ Panel de administración</h1>
            <p className="text-slate-400 text-sm mt-0.5">Gestión de torneos, partidos y resultados</p>
          </div>
          <button onClick={() => navigate('/dashboard')}
            className="ml-auto text-sm text-slate-400 hover:text-white transition-colors">
            ← Dashboard
          </button>
        </div>

        {/* Tabs */}
        <nav className="flex gap-1 border-b border-white/10">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-5 py-2.5 text-sm font-semibold rounded-t-lg transition-all -mb-px ${
                tab === t.key
                  ? 'bg-white/8 text-white border border-b-transparent border-white/15'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        {/* Content */}
        <div>
          {tab === 'resultados' && <TabResultados onToast={showToast} />}
          {tab === 'partidos'   && <TabPartidos   onToast={showToast} />}
          {tab === 'torneos'    && <TabTorneos    onToast={showToast} />}
        </div>

      </main>

      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </>
  )
}
