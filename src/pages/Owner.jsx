import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, errorMessage, ensureSession } from '../lib/supabase'
import { hostUrl, joinUrl, dashboardUrl } from '../lib/urls'
import { GAME_CATALOG } from '../lib/games'
import { getTheme } from '../lib/themes'
import ThemePicker from '../components/ThemePicker'
import { Icon } from '../components/Icon'
import { MAX_BOTS, TEST_PREFIX, isTestParty } from '../lib/bots'
import { randomText } from '../lib/lab'

// Panel del dueño de la app: crear fiestas y darles anfitrión (enlace + contraseña)
export default function Owner() {
  const [parties, setParties] = useState(null)
  const [error, setError] = useState(null)
  const [fresh, setFresh] = useState(null) // { slug, name, password } recién creada o con clave nueva

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('owner_list_parties')
    if (error) setError(errorMessage(error))
    else { setError(null); setParties(data) }
  }, [])

  useEffect(() => {
    (async () => {
      const err = await ensureSession()
      if (err) setError(err)
      else load()
    })()
  }, [load])

  return (
    <div className="screen">
      <header className="topbar">
        <div className="brand"><Icon name="IconCrown" size={26} /><span>Mis fiestas</span></div>
      </header>
      <main className="content">
        {error && (
          <section className="card">
            <div className="error">{error}</div>
            <p className="hint">Si eres el dueño: registra este dispositivo en tu fiesta y corre <code>supabase/12_hacerme_dueno.sql</code>.</p>
          </section>
        )}
        {fresh && <HostCard info={fresh} onClose={() => setFresh(null)} />}
        {parties && <CreateParty onCreated={(info) => { setFresh(info); load() }} />}
        {parties && <TestParties parties={parties.filter((p) => isTestParty(p.slug))} />}
        {parties?.filter((p) => !isTestParty(p.slug)).map((p) => (
          <PartyRow key={p.id} p={p} onPassword={(password) => setFresh({ slug: p.slug, name: p.name, password })} onDeleted={load} />
        ))}
      </main>
    </div>
  )
}

// Modo de pruebas: una fiesta aparte con jugadores simulados (ver Lab.jsx)
function TestParties({ parties }) {
  const navigate = useNavigate()
  const [count, setCount] = useState(8)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function create() {
    setBusy(true)
    setError(null)
    const slug = TEST_PREFIX + randomText(5)
    const { error } = await supabase.rpc('owner_create_party', { p_name: 'Fiesta de prueba', p_slug: slug, p_password: randomText(12), p_theme: 'fiesta' })
    setBusy(false)
    if (error) setError(errorMessage(error))
    else navigate(`/owner/pruebas/${slug}?n=${count}`)
  }

  return (
    <section className="card form">
      <h3><Icon name="IconUsers" />Modo de pruebas</h3>
      <p className="hint">Prueba los juegos sin invitados: jugadores simulados, la TV y todos los celulares en una sola página. No toca los puntos ni los invitados de tus fiestas. No lo uses durante una fiesta, porque puede hacer más lentos los celulares.</p>
      <label>¿Cuántos jugadores simulados?
        <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
          {Array.from({ length: MAX_BOTS - 2 }, (_, i) => i + 3).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      {error && <div className="error">{error}</div>}
      <button className="btn secondary" disabled={busy} onClick={create}>{busy ? 'Creando…' : 'Crear fiesta de prueba'}</button>
      {parties.map((p) => (
        <a key={p.id} className="btn small" href={`#/owner/pruebas/${p.slug}`}>
          Seguir la del {new Date(p.created_at).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} ({p.players} dentro)
        </a>
      ))}
    </section>
  )
}

const randomPassword = () => randomText(8)

function slugify(text) {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
}

function CreateParty({ onCreated }) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [password, setPassword] = useState(randomPassword)
  const [theme, setTheme] = useState('fiesta')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.rpc('owner_create_party', { p_name: name, p_slug: slug, p_password: password, p_theme: theme })
    setBusy(false)
    if (error) return setError(errorMessage(error))
    onCreated({ slug: data.slug, name: name.trim(), password })
    setName(''); setSlug(''); setSlugTouched(false); setPassword(randomPassword()); setTheme('fiesta')
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h3><Icon name="IconPlus" />Nueva fiesta</h3>
      <label>Nombre de la fiesta
        <input value={name} maxLength={60} required placeholder="Ej. Halloween en casa de Ana"
          onChange={(e) => { setName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)) }} />
      </label>
      <label>Enlace (lo que va en la URL)
        <input value={slug} required maxLength={40} placeholder="halloween-ana"
          onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)) }} />
      </label>
      {slug && <p className="small muted">{joinUrl(slug)}</p>}
      <label>Contraseña del anfitrión
        <div className="row nowrap">
          <input value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required autoComplete="off" />
          <button className="btn small ghost-btn" type="button" onClick={() => setPassword(randomPassword())} title="Generar otra" aria-label="Generar otra contraseña"><Icon name="IconDice5" /></button>
        </div>
      </label>
      <div>
        <span className="small">Tema (el anfitrión lo puede cambiar después)</span>
        <ThemePicker value={theme} onChange={setTheme} />
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy}>{busy ? 'Creando…' : 'Crear fiesta'}</button>
    </form>
  )
}

// Lo que le mandas al anfitrión. La contraseña solo se ve aquí (en la base queda cifrada).
function HostCard({ info, onClose }) {
  const message = `🎃 ¡Tu fiesta "${info.name}" está lista!\n` +
    `Entra como anfitrión: ${hostUrl(info.slug)}\n` +
    `Contraseña: ${info.password}\n` +
    `Ahí verás el enlace para tus invitados y el de la TV.`
  return (
    <section className="card form">
      <h3><Icon name="IconKey" />Datos para el anfitrión</h3>
      <p className="hint">Cópialos ahora: la contraseña no se vuelve a mostrar (puedes generar otra cuando quieras).</p>
      <CopyLine label="Enlace de anfitrión" value={hostUrl(info.slug)} />
      <CopyLine label="Contraseña" value={info.password} />
      <CopyLine label="Mensaje completo" value={message} multiline />
      <button className="btn small ghost-btn" onClick={onClose}>Listo</button>
    </section>
  )
}

export function CopyLine({ label, value, multiline }) {
  const [done, setDone] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { /* sin portapapeles */ }
  }
  return (
    <div className="copy-line">
      <span className="small muted">{label}</span>
      <div className="row nowrap">
        {multiline
          ? <textarea readOnly value={value} rows={4} onFocus={(e) => e.target.select()} />
          : <input readOnly value={value} onFocus={(e) => e.target.select()} />}
        <button className="btn small" type="button" onClick={copy} aria-label="Copiar"><Icon name={done ? 'IconCheck' : 'IconCopy'} /></button>
      </div>
    </div>
  )
}

function PartyRow({ p, onPassword, onDeleted }) {
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState(null)
  const games = GAME_CATALOG.filter((g) => p.games?.includes(g.id)).map((g) => g.emoji).join(' ')

  async function newPassword() {
    if (!window.confirm(`¿Generar una contraseña nueva para "${p.name}"? La anterior deja de funcionar (los anfitriones que ya entraron siguen dentro).`)) return
    const password = randomPassword()
    const { error } = await supabase.rpc('owner_set_password', { p_slug: p.slug, p_password: password })
    if (error) setError(errorMessage(error))
    else onPassword(password)
  }

  async function remove() {
    const { error } = await supabase.rpc('owner_delete_party', { p_slug: p.slug, p_confirm: confirm })
    if (error) setError(errorMessage(error))
    else onDeleted()
  }

  return (
    <section className="card form">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ margin: 0 }}>{p.name}</h3>
          <div className="small muted">/{p.slug} · {p.players} invitados · {p.hosts} anfitrión(es) · {getTheme(p.theme).name} {games && `· ${games}`}</div>
        </div>
        <button className="btn small ghost-btn" onClick={() => setOpen((o) => !o)}>{open ? 'Cerrar' : 'Ver'}</button>
      </div>
      {open && (
        <>
          <CopyLine label="Anfitrión (con contraseña)" value={hostUrl(p.slug)} />
          <CopyLine label="Invitados" value={joinUrl(p.slug)} />
          <CopyLine label="Pantalla / TV" value={dashboardUrl(p.slug)} />
          <div className="row">
            <a className="btn small" href={`#/p/${p.slug}/`}>Abrir fiesta</a>
            <button className="btn small" onClick={newPassword}><Icon name="IconKey" />{p.has_password ? 'Nueva contraseña' : 'Crear contraseña'}</button>
          </div>
          <details>
            <summary className="small muted">Borrar fiesta…</summary>
            <p className="hint">Se borran sus invitados, puntos y juegos. Escribe <code>{p.slug}</code> para confirmar.</p>
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button className="btn danger" disabled={confirm !== p.slug} onClick={remove}><Icon name="IconTrash" />Borrar para siempre</button>
          </details>
          {error && <div className="error">{error}</div>}
        </>
      )}
    </section>
  )
}
