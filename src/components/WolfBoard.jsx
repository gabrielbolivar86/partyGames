import { useMemo } from 'react'
import { useLiveRpc } from '../hooks/useLiveRpc'
import { useCountdown } from '../hooks/usePersona'
import { roleOf, phaseOf } from '../lib/wolfRoles'
import { WolfResult } from './WolfPlay'
import { RoundTrack, HowToPlay, WolfSky, WolfConfetti } from './WolfBits'

const ORDER = ['lobo', 'vidente', 'bruja', 'cazador', 'aldeano']

// Pantalla del Hombre Lobo: fase, mesa en círculo, baraja con cartas tachadas, resultados
export default function WolfBoard() {
  const { data: v } = useLiveRpc('wolf_public_view', ['wolf_state'], { debounceMs: 150 })
  // Nombre elegido para la bruja ("Bruja" o "Yatiri")
  const { data: witchName } = useLiveRpc('wolf_witch_name', ['wolf_state'], { debounceMs: 300 })
  const wn = { witchName }
  const offset = useMemo(() => (v?.now ? new Date(v.now).getTime() - Date.now() : 0), [v?.now])
  const left = useCountdown(v?.ends_at, offset)

  if (!v) return <div className="reveal"><p className="muted">Cargando…</p></div>
  if (v.status === 'none') return <div className="reveal"><h1 className="spooky reveal-title">🐺 Hombre Lobo</h1><p className="reveal-sub">Muy pronto…</p></div>

  if (v.status === 'lobby' || v.status === 'setup') {
    return (
      <div className="reveal">
        <h1 className="spooky reveal-title">🐺 Hombre Lobo</h1>
        <p className="reveal-sub wolf-lobby-sub">{v.status === 'lobby' ? <>Abran el juego en su celular. Narra <b>{v.narrator}</b></> : '🃏 Preparando las cartas…'}</p>
        <HowToPlay big />
        <div className="wolf-lobby">{v.players.map((p) => <span key={p.id} className="check-chip on wolf-chip">{p.name}</span>)}</div>
      </div>
    )
  }

  const p = phaseOf(v.phase, wn)
  const finished = v.status === 'finished'
  const isNight = v.phase === 'night' || v.phase === 'night_witch'

  return (
    <div className={`wolf-screen ${isNight ? 'night' : ''}`}>
      <WolfSky phase={v.phase} />
      {finished && <WolfConfetti winner={v.winner} />}
      <div className="wolf-banner">
        <span key={v.phase} className="wolf-banner-emoji">{finished ? (v.winner === 'wolves' ? '🐺' : '🏡') : p.emoji}</span>
        <div>
          <div className="wolf-banner-title">
            {finished ? (v.winner === 'wolves' ? '¡Ganaron los lobos!' : '¡Ganó la aldea!')
              : (isNight ? `Noche ${v.night_no}` : `${p.label}${v.day_no ? ` · día ${v.day_no}` : ''}`)}
          </div>
          {!finished && <div className="wolf-banner-sub">{p.tv}</div>}
        </div>
        {!finished && v.ends_at && <div className={`wolf-clock ${left > 0 && left <= 10 ? 'hot' : ''}`}>{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '⏰'}</div>}
      </div>

      <RoundTrack phase={v.phase} big />

      <div className="wolf-body">
        <Circle players={v.players} showVotes={v.phase === 'vote' || v.phase === 'mayor'} wn={wn} />
        <aside className="wolf-side">
          {v.phase === 'dealt' && v.deck && <Explain deck={v.deck} wn={wn} />}
          {v.last_result && !(v.phase === 'duty' && v.last_result.type === 'mayor') && ['dawn', 'verdict', 'mayor', 'debate', 'duty', 'finished'].includes(v.phase) && <WolfResult key={`${v.phase}-${v.day_no}`} r={v.last_result} big />}
          {v.deck && !['dealt', 'verdict', 'duty'].includes(v.phase) && !finished && <DeckProgress deck={v.deck} players={v.players} wn={wn} />}
          {(v.phase === 'vote' || v.phase === 'mayor') && (
            <div className="reveal-sub">🗳 {v.players.filter((x) => x.voted).length} de {v.players.filter((x) => x.alive).length} votaron</div>
          )}
        </aside>
      </div>
    </div>
  )
}

function Circle({ players, showVotes, wn }) {
  const n = players.length || 1
  return (
    <div className="wolf-circle">
      <div className="wolf-campfire" aria-hidden="true">🔥</div>
      {players.map((pl, i) => {
        const ang = (i / n) * 2 * Math.PI - Math.PI / 2
        const r = roleOf(pl.role, wn)
        return (
          <div key={pl.id} className={`wolf-seat ${pl.alive ? '' : 'dead'} ${showVotes && pl.voted ? 'voted' : ''}`}
            style={{ left: `${50 + 42 * Math.cos(ang)}%`, top: `${50 + 42 * Math.sin(ang)}%` }}>
            <div className="seat-name">{pl.mayor ? '🎖️ ' : ''}{pl.name}</div>
            {!pl.alive && <div className="seat-role">👻 {r.emoji} {r.name}</div>}
            {pl.alive && pl.role && <div className="seat-role">{r.emoji} {r.name}</div>}
            {pl.alive && pl.away && <div className="seat-role">⏸️ en pausa</div>}
            {showVotes && pl.alive && !pl.away && <div className="seat-vote">{pl.voted ? '✅' : '⏳'}</div>}
          </div>
        )
      })}
    </div>
  )
}

// Baraja con cartas tachadas a medida que muere cada rol (no revela nada nuevo: los muertos ya son públicos)
function DeckProgress({ deck, players, wn }) {
  const dead = {}
  players.filter((p) => !p.alive && p.role).forEach((p) => { dead[p.role] = (dead[p.role] || 0) + 1 })
  return (
    <div className="deck-progress">
      <h3>🃏 Cartas en juego</h3>
      {ORDER.filter((k) => deck[k]).map((k) => {
        const r = roleOf(k, wn)
        return (
          <div key={k} className="deck-line">
            <span className="deck-name">{r.name}</span>
            <span>{Array.from({ length: deck[k] }, (_, i) => (
              <span key={i} className={`deck-card ${i < (dead[k] || 0) ? 'gone' : ''}`}>{r.emoji}</span>
            ))}</span>
          </div>
        )
      })}
      <div className="small muted">En juego: {players.filter((p) => p.alive).length} · Fantasmas: {players.filter((p) => !p.alive).length}</div>
    </div>
  )
}

function Explain({ deck, wn }) {
  return (
    <div className="wolf-explain">
      <h3>📜 Cartas de esta partida</h3>
      {ORDER.filter((k) => deck[k]).map((k) => {
        const r = roleOf(k, wn)
        return (
          <div key={k} className="explain-role">
            <span className="explain-emoji">{r.emoji}</span>
            <div><b>{r.name} ×{deck[k]}</b><div className="small">{r.does}</div></div>
          </div>
        )
      })}
    </div>
  )
}
