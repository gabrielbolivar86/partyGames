import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { supabase, setParty } from '../lib/supabase'
import { storeKey } from '../lib/device'
import { joinUrl } from '../lib/urls'
import { applyTheme } from '../lib/themes'
import { ALL_GAME_IDS } from '../lib/games'
import { BOTS, MAX_BOTS, botByName, isTestParty } from '../lib/bots'
import { becomeHost, call, joinBot, runBot } from '../lib/lab'
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh'
import { Icon } from '../components/Icon'
import { CopyLine } from './Owner'

/**
 * Modo de pruebas (#/owner/pruebas/<fiesta>): la TV, el anfitrión y los celulares de los
 * jugadores simulados en una sola página. Cada pantalla es la app real en un marco aparte.
 */
export default function LabScope() {
  const slug = useParams().slug.toLowerCase()
  if (!isTestParty(slug)) {
    return <div className="screen center"><div className="card"><h2>Esta no es una fiesta de prueba</h2><a className="btn" href="#/owner">Volver a Mis fiestas</a></div></div>
  }
  setParty(slug) // antes de que los hijos pidan datos
  return <Lab key={slug} slug={slug} />
}

const PHONE = { w: 390, h: 780 }
const TV = { w: 1280, h: 720 }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

function Lab({ slug }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const wide = useWide()
  const [ready, setReady] = useState(false)
  const [bots, setBots] = useState([])
  const [busy, setBusy] = useState('Preparando la fiesta de prueba…')
  const [error, setError] = useState(null)
  const [people, setPeople] = useState([]) // personas reales que entraron con el enlace
  const [pending, setPending] = useState([])
  const [turns, setTurns] = useState({})
  const [manual, setManual] = useManual(slug)
  const [tab, setTab] = useState('host')
  const [big, setBig] = useState(null)
  const started = useRef(false)
  const adding = useRef(false)

  const attempt = async (fn) => {
    setError(null)
    try { await fn() } catch (e) { setError(e.message) }
    setBusy(null)
  }

  // Entran de a uno: cada uno es un registro de verdad
  async function add(list, players) {
    adding.current = true
    try {
      for (const [i, bot] of list.entries()) {
        setBusy(`Entran los jugadores: ${i + 1} de ${list.length}`)
        const joined = await joinBot(bot, players.find((p) => p.name === bot.name))
        setBots((b) => [...b.filter((x) => x.n !== joined.n), joined].sort((x, y) => x.n - y.n))
        await wait(150)
      }
    } finally { adding.current = false }
  }

  useEffect(() => {
    applyTheme('fiesta')
    document.title = 'Modo de pruebas'
    if (started.current) return
    started.current = true
    attempt(async () => {
      await becomeHost(slug)
      const players = await call(supabase, 'admin_players')
      let list = BOTS.filter((b) => players.some((p) => p.name === b.name))
      if (!list.length) {
        const n = Math.min(MAX_BOTS, Math.max(0, Number(params.get('n')) || 0))
        list = BOTS.slice(0, n)
        // Fiesta recién creada: todos los juegos que esta versión conoce
        if (n) await supabase.rpc('admin_set_games', { p_games: ALL_GAME_IDS })
      }
      try {
        const key = storeKey('pg-admin-mode', 'host')
        if (localStorage.getItem(key) === null) localStorage.setItem(key, '1')
      } catch { /* sin storage */ }
      setReady(true)
      await add(list, players)
    })
  }, []) // eslint-disable-line

  // Quién más entró, y a quién sacaron desde el panel del anfitrión
  const refresh = useCallback(async () => {
    if (adding.current) return
    const [a, b] = await Promise.all([supabase.rpc('admin_players'), supabase.rpc('admin_pending')])
    if (adding.current) return
    if (a.data) {
      setPeople(a.data.filter((p) => !p.is_admin && !botByName(p.name)))
      setBots((list) => (list.every((x) => a.data.some((p) => p.player_id === x.id)) ? list : list.filter((x) => a.data.some((p) => p.player_id === x.id))))
    }
    if (b.data) setPending(b.data)
  }, [])
  useEffect(() => { if (ready && !busy) refresh() }, [ready, busy, refresh])
  useRealtimeRefresh(['players', 'player_devices'], refresh, { enabled: ready, fallbackMs: 10000 })

  // Un bucle por simulado; "manual" se lee en cada vuelta
  const manualRef = useRef(manual)
  manualRef.current = manual
  const loops = useRef(new Map())
  useEffect(() => {
    for (const bot of bots) {
      if (loops.current.has(bot.id)) continue
      loops.current.set(bot.id, runBot(bot, {
        isAuto: () => !manualRef.current.includes(bot.n),
        onTurn: (on) => setTurns((t) => (!!t[bot.n] === on ? t : { ...t, [bot.n]: on })),
      }))
    }
    for (const [id, stop] of loops.current) if (!bots.some((b) => b.id === id)) { stop(); loops.current.delete(id) }
  }, [bots])
  useEffect(() => () => { loops.current.forEach((stop) => stop()); loops.current.clear() }, [])

  const setAuto = (n, on) => setManual(on ? manual.filter((x) => x !== n) : [...manual, n])
  const allAuto = bots.length > 0 && bots.every((b) => !manual.includes(b.n))
  const free = BOTS.filter((b) => !bots.some((x) => x.n === b.n))

  const addOne = () => attempt(async () => add([free[0]], await call(supabase, 'admin_players')))
  const remove = (bot) => {
    if (!window.confirm(`¿Sacar a ${bot.name} de la prueba?`)) return
    attempt(async () => {
      await call(supabase, 'admin_delete_player', { p_player_id: bot.id })
      setBots((b) => b.filter((x) => x.n !== bot.n))
      setBig(null)
      setTab('host')
    })
  }
  const approveAll = () => attempt(async () => {
    for (const p of pending) await call(supabase, 'admin_resolve_device', { p_device_id: p.device_id, p_approve: true })
    await refresh()
  })
  const destroy = () => {
    if (!window.confirm('¿Borrar esta fiesta de prueba? Se borran sus jugadores, puntos y partidas.')) return
    attempt(async () => {
      loops.current.forEach((stop) => stop())
      loops.current.clear()
      await call(supabase, 'owner_delete_party', { p_slug: slug, p_confirm: slug })
      navigate('/owner')
    })
  }

  const screens = ready ? [
    { id: 'tv', name: 'TV', icon: 'IconDeviceTv', path: 'dashboard', size: TV },
    { id: 'host', name: 'Anfitrión (tú)', icon: 'IconKey', path: '', size: PHONE },
    ...bots.map((b) => ({ id: String(b.n), name: b.name, path: '', size: PHONE, bot: b })),
  ] : []
  const shown = wide ? screens : screens.filter((s) => s.id === (screens.some((x) => x.id === tab) ? tab : 'host'))

  return (
    <div className="lab">
      <header className="topbar">
        <div className="brand"><Icon name="IconUsers" size={26} /><span>Modo de pruebas</span></div>
        <a className="btn small" href="#/owner"><Icon name="IconArrowLeft" size={18} />Mis fiestas</a>
      </header>

      {error && <div className="error" role="alert">{error}</div>}
      {busy && <div className="alert" role="status">{busy}</div>}
      {pending.length > 0 && !busy && (
        <div className="alert lab-line">
          <span className="grow">Quiere entrar: <b>{pending.map((p) => p.name).join(', ')}</b></span>
          <button className="btn small" onClick={approveAll}>Aprobar</button>
        </div>
      )}

      {ready && (
        <section className="card lab-bar">
          <label className="switch">
            <input type="checkbox" checked={allAuto} onChange={(e) => setManual(e.target.checked ? [] : bots.map((b) => b.n))} />
            <i /><span>Los simulados juegan solos</span>
          </label>
          <button className="btn small" disabled={!!busy || !free.length} onClick={addOne}><Icon name="IconPlus" size={18} />Agregar jugador</button>
          <span className="small muted">{bots.length} simulados{people.length > 0 && ` y ${people.length} de verdad: ${people.map((p) => p.nickname || p.name).join(', ')}`}</span>
          <details>
            <summary>Invitar a alguien de verdad</summary>
            <div className="lab-invite">
              <div className="qr-box"><QRCodeSVG value={joinUrl(slug)} size={150} marginSize={2} /></div>
              <div className="grow"><CopyLine label="Enlace para su celular" value={joinUrl(slug)} /><p className="hint">Cuando se registre, lo apruebas aquí arriba.</p></div>
            </div>
          </details>
          <details>
            <summary>Terminar</summary>
            <button className="btn small danger" disabled={!!busy} onClick={destroy}><Icon name="IconTrash" size={18} />Borrar la fiesta de prueba</button>
          </details>
        </section>
      )}

      {!wide && ready && (
        <nav className="lab-tabs" aria-label="Pantallas">
          {screens.map((s) => (
            <button key={s.id} type="button" className={`chip ${shown[0]?.id === s.id ? 'active' : ''}`} aria-pressed={shown[0]?.id === s.id} onClick={() => setTab(s.id)}>
              {s.name}{s.bot && turns[s.bot.n] && <i className="dot" title="Le toca" />}
            </button>
          ))}
        </nav>
      )}

      <main className={wide ? 'lab-grid' : 'lab-single'}>
        {shown.map((s, i) => (
          <Screen key={s.id} s={s} slug={slug} delay={wide ? i * 350 : 0} wide={wide} big={big === s.id}
            onBig={() => setBig(big === s.id ? null : s.id)} turn={s.bot && turns[s.bot.n]}
            auto={s.bot && !manual.includes(s.bot.n)} onAuto={(on) => setAuto(s.bot.n, on)}
            onRemove={busy ? null : () => remove(s.bot)} />
        ))}
      </main>
      {big && <button className="lab-shade" aria-label="Cerrar la pantalla grande" onClick={() => setBig(null)} />}
    </div>
  )
}

function Screen({ s, slug, delay, wide, big, onBig, turn, auto, onAuto, onRemove }) {
  const box = useRef(null)
  const cell = useRef(null)
  const [hold, setHold] = useState(null) // alto de su lugar mientras está en grande, para que nada se mueva
  const [scale, setScale] = useState(0.5)
  const [on, setOn] = useState(delay === 0)
  useEffect(() => {
    // Se abren una por una, para no pedir todo al servidor en el mismo instante
    if (on) return
    const t = setTimeout(() => setOn(true), delay)
    return () => clearTimeout(t)
  }, []) // eslint-disable-line
  useEffect(() => {
    const fit = () => {
      const w = box.current?.clientWidth
      if (w) setScale(big ? Math.min(w / s.size.w, (window.innerHeight - 110) / s.size.h) : w / s.size.w)
    }
    fit()
    const obs = new ResizeObserver(fit)
    obs.observe(box.current)
    window.addEventListener('resize', fit)
    return () => { obs.disconnect(); window.removeEventListener('resize', fit) }
  }, [big, s.size.w, s.size.h])

  const kind = s.id === 'tv' ? 'tv' : s.id === 'host' ? 'host' : 'phone'
  const src = `${window.location.pathname}?sim=${s.id}#/p/${slug}/${s.path}`
  return (
    <div ref={cell} className={`lab-cell ${kind}`} style={big ? { height: hold } : undefined}>
    <section className={`lab-screen ${kind} ${big ? 'big' : ''} ${turn ? 'turn' : ''}`} aria-label={s.name}>
      <header>
        <b className="grow">{s.icon && <Icon name={s.icon} size={18} />}{s.name}</b>
        {turn && <span className="lab-turn">Le toca</span>}
        {wide && <button type="button" className="lab-btn" onClick={() => { if (!big) setHold(cell.current.offsetHeight); onBig() }} aria-label={big ? 'Achicar' : 'Agrandar'} title={big ? 'Achicar' : 'Agrandar'}><Icon name={big ? 'IconX' : 'IconSearch'} size={18} /></button>}
      </header>
      <div className="lab-view" ref={box}>
        <div style={{ width: s.size.w * scale, height: s.size.h * scale }}>
          {on && <iframe title={s.name} src={src} width={s.size.w} height={s.size.h} style={{ transform: `scale(${scale})` }} />}
        </div>
      </div>
      {s.bot && (
        <footer>
          <label className="check"><input type="checkbox" checked={auto} onChange={(e) => onAuto(e.target.checked)} /> Juega solo</label>
          {onRemove && <button type="button" className="lab-btn" onClick={onRemove} aria-label={`Sacar a ${s.name}`} title="Sacar"><Icon name="IconTrash" size={18} /></button>}
        </footer>
      )}
    </section>
    </div>
  )
}

function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 900px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 900px)')
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

// A quiénes manejo yo (se recuerda al recargar)
function useManual(slug) {
  const key = `pg-lab-${slug}`
  const [list, setList] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] } })
  const save = (next) => { setList(next); try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* sin storage */ } }
  return [list, save]
}
