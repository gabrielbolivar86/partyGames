import { useEffect, useState } from 'react'
import { Icon } from '../components/Icon'
import { supabase, errorMessage } from '../lib/supabase'
import { useLeaderboard } from '../hooks/useLeaderboard'
import { useMyGames } from '../hooks/useMyGames'
import { useDashboard } from '../hooks/useDashboard'
import LeaderboardList from '../components/LeaderboardList'
import CostumeVote from '../components/CostumeVote'
import CodeHunt from '../components/CodeHunt'
import PersonaGame, { MyFactCard } from '../components/PersonaGame'
import ImpostorGame from '../components/ImpostorGame'
import GiftGame from '../components/GiftGame'
import WolfPlay from '../components/WolfPlay'
import PictureGame from '../components/PictureGame'
import { gameEnabled } from '../lib/games'
import { refreshMe } from '../hooks/useMe'
import { useCostume } from '../hooks/useCostume'
import { SIM, storeKey } from '../lib/device'

// Juegos que pueden aparecer como pestaña
const GAMES = {
  pictures: { icon: 'IconPhoto', name: 'Código Secreto', short: 'Código' },
  wolf: { icon: 'IconMoon', name: 'Hombre Lobo', short: 'Lobo' },
  gift: { icon: 'IconGift', name: 'El Regalo', short: 'Regalo' },
  impostor: { icon: 'IconSpy', name: 'El Impostor', short: 'Impostor' },
  persona: { icon: 'IconUserQuestion', name: '¿Quién es el personaje?', short: 'Personaje', newRound: true },
}
// Caza de códigos y voto de disfraz duran toda la noche: van en el menú, no como pestaña

const OPEN_KEY = storeKey('pg-open-game')
const SEEN_KEY = storeKey('pg-seen-games')
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]') } catch { return [] } }
const writeSeen = (list) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-60))) } catch { /* sin storage */ } }

const label = (g) => (g.id === 'wolf' && g.narrator ? 'Narrar' : GAMES[g.id].short)

export default function Home({ me }) {
  const { data: mg, refresh: refreshGames } = useMyGames()
  const dash = useDashboard()
  // Juegos activos de la fiesta (en vivo desde la pantalla; mientras carga, los de my_status)
  const partyGames = dash.data ? dash.data.games : me.party?.games
  const all = (mg?.games || []).filter((g) => gameEnabled(partyGames, g.id))
  const games = all.filter((g) => GAMES[g.id])
  const onMenu = { codes: all.some((g) => g.id === 'codes'), costume: all.some((g) => g.id === 'costume') }
  const away = !!mg?.away
  const [open, setOpenState] = useState(() => { try { return sessionStorage.getItem(OPEN_KEY) } catch { return null } })
  const [seen, setSeen] = useState(readSeen)

  const markSeen = (key) => setSeen((s) => { if (s.includes(key)) return s; const n = [...s, key]; writeSeen(n); return n })
  const setOpen = (id) => {
    setOpenState(id)
    try { id ? sessionStorage.setItem(OPEN_KEY, id) : sessionStorage.removeItem(OPEN_KEY) } catch { /* sin storage */ }
    const g = games.find((x) => x.id === id)
    if (g) markSeen(g.key)
    window.scrollTo(0, 0)
  }

  // Si el juego abierto terminó/desapareció, volver al menú
  const current = games.find((g) => g.id === open)
  useEffect(() => { if (mg && open && !current) setOpen(null) }, [mg, open, current]) // eslint-disable-line
  // Lo que ya estoy viendo no necesita aviso
  useEffect(() => { if (current && !seen.includes(current.key)) markSeen(current.key) }, [current?.key]) // eslint-disable-line

  // Aviso grande: el juego nuevo (o ronda nueva) que todavía no viste
  const fresh = games.find((g) => g.live && !seen.includes(g.key) && g.id !== open)
  // Modo de pruebas: los simulados entran solos después de mostrar el aviso
  useEffect(() => {
    if (!fresh || !Number(SIM)) return
    const t = setTimeout(() => setOpen(fresh.id), 2500)
    return () => clearTimeout(t)
  }, [fresh?.key]) // eslint-disable-line

  return (
    <>
      {fresh && <StartBanner g={fresh} onEnter={() => setOpen(fresh.id)} onLater={() => markSeen(fresh.key)} />}
      {current ? (
        <div className="game-screen">
          <GameTabs games={games} open={open} setOpen={setOpen} />
          {away && <AwayBar onChange={refreshGames} />}
          <main className="content game-content">
            <GameView id={current.id} me={me} />
          </main>
        </div>
      ) : (
        <Menu me={me} partyGames={partyGames} games={games} onMenu={onMenu} away={away} setOpen={setOpen} refreshGames={refreshGames} />
      )}
    </>
  )
}

function GameView({ id, me }) {
  switch (id) {
    case 'wolf': return <WolfPlay />
    case 'pictures': return <PictureGame />
    case 'gift': return <GiftGame />
    case 'impostor': return <ImpostorGame myId={me.player.id} />
    case 'persona': return <PersonaGame />
    default: return null
  }
}

function GameTabs({ games, open, setOpen }) {
  return (
    <nav className="game-tabs">
      <button className={`game-tab home ${!open ? 'active' : ''}`} onClick={() => setOpen(null)}>
        <Icon name={open ? 'IconArrowLeft' : 'IconHome'} size={18} />Menú
      </button>
      {games.map((g) => (
        <button key={g.id} className={`game-tab ${open === g.id ? 'active' : ''}`} onClick={() => setOpen(g.id)}>
          <Icon name={GAMES[g.id].icon} size={18} />{label(g)}
          {g.attention && open !== g.id && <i className="dot" title="Te toca" />}
        </button>
      ))}
    </nav>
  )
}

function StartBanner({ g, onEnter, onLater }) {
  const info = GAMES[g.id]
  const title = g.id === 'wolf' && g.narrator ? '¡Te toca narrar el Hombre Lobo!'
    : info.newRound && g.status === 'voting' ? `¡Nueva ronda de ${info.name}!` : `¡Empezó ${info.name}!`
  return (
    <div className="start-banner" role="dialog">
      <div className="start-card">
        <div className="hero-emoji"><Icon name={info.icon} size={44} /></div>
        <div className="start-title">{title}</div>
        <button className="btn primary big-btn" onClick={onEnter}>Entrar<Icon name="IconArrowRight" /></button>
        <button className="link-btn" onClick={onLater}>Ahora no</button>
      </div>
    </div>
  )
}

// Las tarjetas que piden algo al invitado suben al principio con order: -1 (la grilla .content respeta order)
const TOP = { order: -1 }

function Menu({ me, partyGames, games, onMenu, away, setOpen, refreshGames }) {
  const { rows, loading } = useLeaderboard()
  const dash = useDashboard()
  const frozen = dash.data?.frozen && dash.data?.mode !== 'final'
  const mine = rows.find((r) => r.player_id === me.player.id)
  const costumeOn = gameEnabled(partyGames, 'costume')
  const personaOn = gameEnabled(partyGames, 'persona')
  // false = se registró cuando el disfraz no estaba activo (undefined en bases sin el script 16)
  const costumePending = costumeOn && me.player.costume_answered === false

  return (
    <main className="content">
      {away && <AwayBar onChange={refreshGames} style={TOP} />}
      {costumePending && <CostumeQuestion style={TOP} />}
      <section className="card me-card">
        <div>
          <h2>{me.player.nickname || me.player.name}</h2>
          {costumeOn && !costumePending && (
            <p className="muted">{me.player.has_costume ? me.player.costume : 'Sin disfraz'}</p>
          )}
        </div>
        <div className="me-score">
          <div className="big">{mine ? mine.points : 0}</div>
          <div className="muted small">{mine ? `puntos · #${mine.rank}` : 'puntos'}</div>
        </div>
      </section>

      <section className="card">
        <h3><Icon name="IconDeviceGamepad2" />Juegos</h3>
        {games.length === 0
          ? <p className="muted">Nada por ahora. ¡Atento a la pantalla!</p>
          : (
            <div className="game-list">
              {games.map((g) => (
                <button key={g.id} className={`game-btn ${g.attention ? 'attention' : ''}`} onClick={() => setOpen(g.id)}>
                  <span className="hero-emoji" style={{ width: 48, height: 48, borderRadius: 14, transform: 'none', boxShadow: 'none' }}><Icon name={GAMES[g.id].icon} size={26} /></span>
                  <span className="grow">
                    <b>{g.id === 'wolf' && g.narrator ? 'Hombre Lobo · narrar' : GAMES[g.id].name}</b>
                    <span className="small muted">{g.attention ? '¡Te toca!' : g.live ? 'En curso' : 'Ver resultado'}</span>
                  </span>
                  <span className="game-btn-go" aria-hidden="true"><Icon name="IconArrowRight" /></span>
                </button>
              ))}
            </div>
          )}
      </section>

      {onMenu.costume && <CostumeVote />}
      {onMenu.codes && <CodeHunt />}

      <section className="card">
        <h3><Icon name="IconTrophy" />Tabla general</h3>
        {frozen && <p className="frozen-note"><Icon name="IconLock" size={16} /> Tabla congelada: los últimos puntos se revelan al final de la noche.</p>}
        {loading ? <p className="muted">Cargando…</p> : <LeaderboardList rows={rows} highlightId={me.player.id} compact />}
      </section>

      {personaOn && <MyFactCard highlight />}
      {!away && <AwayButton onChange={refreshGames} />}
    </main>
  )
}

// Se activó "Mejor disfraz" después de que el invitado se registró: preguntar ahora
function CostumeQuestion({ style }) {
  const { data } = useCostume()
  const [hasCostume, setHasCostume] = useState(true)
  const [costume, setCostume] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  // Si la votación ya cerró, ya no se puede competir
  if (data?.status === 'closed') return null

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    setErr(null)
    const { error } = await supabase.rpc('set_my_costume', { p_has_costume: hasCostume, p_costume: hasCostume ? costume : '' })
    setBusy(false)
    if (error) setErr(errorMessage(error))
    else refreshMe()
  }

  return (
    <form className="card form" style={style} onSubmit={save}>
      <h3><Icon name="IconMasksTheater" />¡Se activó Mejor disfraz!</h3>
      <div className="toggle-row">
        <span>¿Vienes disfrazado?</span>
        <div className="seg">
          <button type="button" className={hasCostume ? 'active' : ''} onClick={() => setHasCostume(true)}>Sí</button>
          <button type="button" className={!hasCostume ? 'active' : ''} onClick={() => setHasCostume(false)}>No</button>
        </div>
      </div>
      {hasCostume && (
        <label>¿De qué vienes disfrazado? *
          <input value={costume} onChange={(e) => setCostume(e.target.value)} maxLength={80} required placeholder="Ej. Momia egipcia" />
        </label>
      )}
      {!hasCostume && <p className="hint">Sin disfraz no compites por el mejor disfraz, pero juegas todo lo demás.</p>}
      {err && <div className="error">{err}</div>}
      <button className="btn primary" disabled={busy || (hasCostume && !costume.trim())}>{busy ? 'Guardando…' : 'Guardar'}</button>
    </form>
  )
}

async function setAway(value, onChange, setErr) {
  const { error } = await supabase.rpc('set_my_away', { p_away: value })
  if (error) setErr?.(errorMessage(error))
  onChange()
}

function AwayButton({ onChange }) {
  const [err, setErr] = useState(null)
  return (
    <div className="away-box">
      <span className="small muted">¿Necesitas hacer algo o ausentarte? Ponte en pausa.</span>
      <button className="btn small ghost-btn" onClick={() => {
        if (window.confirm('¿Ponerte en pausa? No jugarás hasta que vuelvas.')) setAway(true, onChange, setErr)
      }}><Icon name="IconPlayerPause" size={18} />Ponerme en pausa</button>
      {err && <div className="error">{err}</div>}
    </div>
  )
}

function AwayBar({ onChange, style }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="away-bar" style={style}>
      <span className="row"><Icon name="IconPlayerPause" /><b>Estás en pausa</b></span>
      <button className="btn small primary" disabled={busy} onClick={async () => { setBusy(true); await setAway(false, onChange); setBusy(false) }}><Icon name="IconPlayerPlay" size={18} />Ya volví</button>
    </div>
  )
}
