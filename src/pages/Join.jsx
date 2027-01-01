import { useEffect, useMemo, useState } from 'react'
import { ThemeIcon } from '../components/Icon'
import { supabase, errorMessage } from '../lib/supabase'
import FactTips from '../components/FactTips'
import { gameEnabled } from '../lib/games'
import { useDashboard } from '../hooks/useDashboard'
import { storeKey } from '../lib/device'

export default function Join({ party, notice, clearNotice, onDone }) {
  const [tab, setTab] = useState('new')

  return (
    <div className="screen join">
      <div className="hero">
        <div className="hero-emoji"><ThemeIcon size={40} /></div>
        <h1 className="display">{party?.name || 'Juegos de fiesta'}</h1>
        <p className="muted">Regístrate para sumar puntos durante la noche</p>
      </div>

      {notice && (
        <div className="alert" onClick={clearNotice}>{notice}</div>
      )}

      <div className="tabs">
        <button className={tab === 'new' ? 'active' : ''} onClick={() => setTab('new')}>Soy nuevo</button>
        <button className={tab === 'link' ? 'active' : ''} onClick={() => setTab('link')}>Ya tengo perfil</button>
      </div>

      {tab === 'new' ? <RegisterForm party={party} onDone={onDone} /> : <LinkForm partyId={party?.id} onDone={onDone} />}
    </div>
  )
}

function RegisterForm({ party, onDone }) {
  // Solo se pregunta lo que usan los juegos activos de la fiesta
  // (en vivo: el anfitrión puede apagarlos mientras este formulario está abierto)
  const dash = useDashboard()
  const games = dash.data ? dash.data.games : party?.games
  // Con la votación ya cerrada tampoco se pregunta: ya no se puede competir
  const askCostume = gameEnabled(games, 'costume') && dash.data?.costume?.status !== 'closed'
  const askFact = gameEnabled(games, 'persona')
  const [form, setForm] = useState({
    name: '', nickname: '', hasCostume: true, costume: '', funFact: '',
  })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  async function submit(e) {
    e.preventDefault()
    setSending(true)
    setError(null)
    const { data, error } = await supabase.rpc('register_player', {
      p_name: form.name,
      p_nickname: form.nickname,
      p_has_costume: askCostume && form.hasCostume,
      p_costume: askCostume ? form.costume : '',
      p_fun_fact: askFact ? form.funFact : '',
      p_fun_fact_opt_in: askFact && form.funFact.trim() !== '',
    })
    setSending(false)
    if (error) setError(errorMessage(error))
    else {
      try { localStorage.removeItem(storeKey('pg-costume-seen')) } catch { /* sin storage */ }
      onDone(data)
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <label>Nombre *
        <input value={form.name} onChange={set('name')} maxLength={40} required autoComplete="given-name" placeholder="Ej. Ana Pérez" />
      </label>
      <label>Apodo
        <input value={form.nickname} onChange={set('nickname')} maxLength={30} placeholder="Cómo te dicen" />
      </label>

      {askCostume && <>
        <div className="toggle-row">
          <span>¿Vienes disfrazado?</span>
          <div className="seg">
            <button type="button" className={form.hasCostume ? 'active' : ''} onClick={() => setForm({ ...form, hasCostume: true })}>Sí</button>
            <button type="button" className={!form.hasCostume ? 'active' : ''} onClick={() => setForm({ ...form, hasCostume: false })}>No</button>
          </div>
        </div>
        {form.hasCostume && (
          <label>¿De qué vienes disfrazado? *
            <input value={form.costume} onChange={set('costume')} maxLength={80} required placeholder="Ej. Momia egipcia" />
          </label>
        )}
        {!form.hasCostume && <p className="hint">Sin disfraz no compites por el mejor disfraz, pero juegas todo lo demás.</p>}
      </>}

      {askFact && (
        <div className="fact-block">
          <label>Un dato curioso o anécdota tuya <span className="muted small">(opcional)</span>
            <textarea value={form.funFact} onChange={set('funFact')} maxLength={200} rows={3}
              placeholder="Escribe tu dato aquí…" />
          </label>
          <FactTips />
        </div>
      )}

      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={sending}>{sending ? 'Enviando…' : 'Entrar a la fiesta'}</button>
    </form>
  )
}

function LinkForm({ partyId, onDone }) {
  const [players, setPlayers] = useState([])
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!partyId) return
    supabase.from('players').select('id, name, nickname, costume').eq('event_id', partyId).eq('approved', true).order('name')
      .then(({ data, error }) => error ? setError(error.message) : setPlayers(data || []))
  }, [partyId])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? players.filter((p) => `${p.name} ${p.nickname || ''}`.toLowerCase().includes(q)) : players
  }, [players, query])

  async function submit() {
    if (!selected) return
    setSending(true)
    setError(null)
    const { data, error } = await supabase.rpc('request_link', { p_player_id: selected })
    setSending(false)
    if (error) setError(errorMessage(error))
    else onDone(data)
  }

  return (
    <div className="card form">
      <p className="hint">¿Cambiaste de celular? Busca tu nombre y el admin te aprueba.</p>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar tu nombre…" />
      <div className="pick-list">
        {filtered.map((p) => (
          <button key={p.id} type="button" className={`pick ${selected === p.id ? 'active' : ''}`} onClick={() => setSelected(p.id)}>
            <strong>{p.name}</strong>
            {p.nickname && <span className="muted"> “{p.nickname}”</span>}
          </button>
        ))}
        {filtered.length === 0 && <p className="muted">No hay coincidencias.</p>}
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={!selected || sending} onClick={submit}>
        {sending ? 'Enviando…' : 'Solicitar acceso'}
      </button>
    </div>
  )
}
