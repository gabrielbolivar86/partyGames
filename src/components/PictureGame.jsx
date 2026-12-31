import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { supabase, errorMessage } from '../lib/supabase'
import { useLiveRpc } from '../hooks/useLiveRpc'
import { useWakeLock } from '../hooks/useWakeLock'
import { TEAMS, eventText, needText, otherTeam } from '../lib/pictures'
import { Legend, Picture, PictureGrid, PicConfetti, useFresh, useTurnClock } from './PictureBits'

/**
 * Código Secreto en el celular.
 * - Jefe: ve los colores y da la pista.
 * - Equipo: en una sola pantalla agranda imágenes, arma la selección (hasta 3) y vota.
 * - Rival y espectadores: miran.
 */
export default function PictureGame() {
  const { data, refresh } = useLiveRpc('pic_my_view', ['pic_state'], { debounceMs: 80 })
  const [err, setErr] = useState(null)
  const v = data?.view
  const me = data?.me
  const clock = useTurnClock(v, refresh)
  useWakeLock()

  // "Sigo aquí": si el celular se va 90 s, su voto deja de contar hasta que vuelva
  const playing = v?.status === 'playing' && !!me
  useEffect(() => {
    if (!playing) return
    const ping = () => document.visibilityState === 'visible' && supabase.rpc('pic_tick').then(() => {})
    ping()
    const t = setInterval(ping, 20000)
    document.addEventListener('visibilitychange', ping)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping) }
  }, [playing])

  async function call(fn, args) {
    const { error } = await supabase.rpc(fn, args)
    setErr(error ? errorMessage(error) : null)
    await refresh()
    return !error
  }
  // El aviso de error se va cuando la partida avanza
  const step = `${v?.turn_no}-${v?.phase}-${v?.last_event?.at}`
  useEffect(() => { setErr(null) }, [step])

  if (!v || v.status === 'none') return <section className="card"><p className="muted">Cargando…</p></section>
  if (v.status === 'setup') return <section className="card"><h3><Icon name="IconPhoto" />Código Secreto</h3><p>Se están armando los equipos. Ya empieza.</p></section>
  if (v.status === 'finished') return <Finished v={v} me={me} />

  const mine = me?.team === v.turn
  const sub = !me ? 'Estás mirando'
    : me.boss ? (mine ? (v.phase === 'guess' ? 'Tu equipo está eligiendo' : 'Eres el jefe: te toca') : 'Eres el jefe. Espera tu turno')
      : mine ? (v.phase === 'guess' ? '¡Les toca elegir!' : 'Tu jefe está pensando') : `Juega ${TEAMS[v.turn]}`

  return (
    <div className={`pic ${mine && !me.boss && v.phase === 'guess' ? 'voting' : ''}`}>
      <header className={`pic-bar own-${me?.team || 'n'}`}>
        <div className="grow">
          <b>{me ? `Equipo ${TEAMS[me.team]}` : 'Código Secreto'}</b>
          <span>{sub}</span>
        </div>
        {clock.on && <span className={`pic-time ${clock.hot ? 'hot' : ''}`} role="timer">{clock.text}</span>}
      </header>
      {me?.away && <p className="away-note"><Icon name="IconPlayerPause" size={18} /> Estás en pausa: tu voto no cuenta.</p>}
      {me?.boss
        ? <Boss v={v} me={me} mine={mine} call={call} />
        : <Guesser key={v.turn_no} v={v} me={me} mine={mine} call={call} />}
      {err && <div className="error" role="alert">{err}</div>}
    </div>
  )
}

function ClueBox({ v }) {
  if (!v.clue) return null
  return (
    <div className="pic-clue">
      <div className="grow"><span className="small muted">{v.bonus ? 'Buscan las pendientes' : `La pista de ${TEAMS[v.turn]}`}{v.phase === 'guess' && !v.bonus && v.hits > 0 ? ` · llevan ${v.hits}` : ''}</span><b>{v.clue.word}</b></div>
      <span className="pic-count">{v.clue.count}</span>
    </div>
  )
}

const Event = ({ v }) => {
  const t = eventText(v.last_event)
  return t && v.last_event.type !== 'clue' ? <div key={v.last_event.at} className={`pic-event tone-${t.tone}`} role="status"><b>{t.title}</b> {t.text}</div> : null
}

/* ---------- Jefe ---------- */
function Boss({ v, me, mine, call }) {
  const [word, setWord] = useState('')
  const [count, setCount] = useState(1)
  const [busy, setBusy] = useState(false)
  const max = v.left[me.team]
  const n = Math.min(count, max)
  const bad = /\s/.test(word.trim())

  async function send(e) {
    e.preventDefault()
    setBusy(true)
    if (await call('pic_give_clue', { p_word: word, p_count: n })) { setWord(''); setCount(1) }
    setBusy(false)
  }

  return (
    <>
      <ClueBox v={v} />
      <PictureGrid cards={v.cards} selection={v.selection} showKey />
      <Legend team={me.team} />
      {mine && v.phase === 'ready' && (
        <>
          <p className="pic-tip">Que nadie vea tu pantalla. Solo tú y el otro jefe ven los colores.</p>
          <button className="btn primary" onClick={() => call('pic_begin')}><Icon name="IconPlayerPlay" />Empezar mi turno</button>
          <p className="hint center-text">{v.settings.turn_seconds ? 'Cuando toques, empieza a correr el tiempo.' : 'Esta partida no tiene límite de tiempo.'}</p>
        </>
      )}
      {mine && v.phase === 'clue' && (
        <form className="pic-form" onSubmit={send}>
          <Event v={v} />
          <div className="pic-form-row">
            <label className="grow">Una sola palabra
              <input value={word} onChange={(e) => setWord(e.target.value)} maxLength={24} autoComplete="off" autoCapitalize="characters" enterKeyHint="done" />
            </label>
            <div className="pic-stepper" role="group" aria-label="¿Cuántas imágenes?">
              <span>¿Cuántas?</span>
              <div>
                <button type="button" aria-label="Una menos" disabled={n <= 1} onClick={() => setCount(n - 1)}>−</button>
                <b>{n}</b>
                <button type="button" aria-label="Una más" disabled={n >= max} onClick={() => setCount(n + 1)}>+</button>
              </div>
            </div>
          </div>
          {bad && <p className="hint">Tiene que ser una sola palabra.</p>}
          <button className="btn primary" disabled={busy || !word.trim() || bad}>Dar la pista</button>
        </form>
      )}
      {mine && v.phase === 'guess' && <p className="pic-tip"><b>No des más pistas.</b> Llevan {v.hits} de {v.clue.count}. {needText(v.need, v.voters)}.</p>}
      {!mine && <><Event v={v} /><p className="pic-tip">Mientras juega {TEAMS[v.turn]}, ve pensando tu próxima pista.</p></>}
    </>
  )
}

/* ---------- Equipo, rival y espectadores ---------- */
function Guesser({ v, me, mine, call }) {
  const [zoom, setZoom] = useState(null)
  const [busy, setBusy] = useState(false)
  const can = mine && v.phase === 'guess' && !me.spectator && !me.away
  const card = zoom && v.cards.find((c) => c.pos === zoom && !c.revealed)
  const picked = card && v.selection.some((s) => s.pos === card.pos)
  const full = v.selection.length >= 3
  const act = async (fn, args) => { setBusy(true); const ok = await call(fn, args); setBusy(false); return ok }

  return (
    <>
      <ClueBox v={v} />
      {card ? (
        <div className="pic-zoom">
          <div className="pic-zoom-img"><Picture image={card.image} /><span className="pic-n">{card.pos}</span></div>
          <div className="pic-actions">
            <button className="btn small" onClick={() => setZoom(null)}><Icon name="IconArrowLeft" size={18} />Volver</button>
            {can && (
              <button className="btn small pic-add" disabled={busy || (full && !picked)}
                onClick={async () => { if (await act('pic_select', { p_pos: card.pos, p_on: !picked })) setZoom(null) }}>
                {picked ? 'Quitar de la selección' : full ? 'La selección está llena' : 'Agregar a la selección'}
              </button>
            )}
          </div>
        </div>
      ) : <PictureGrid cards={v.cards} selection={v.selection} onPick={(c) => setZoom(c.pos)} />}

      {!(v.phase === 'guess' && mine) && <Event v={v} />}
      {v.phase === 'guess' && mine && (
        <Tray v={v} me={me} can={can} busy={busy} onZoom={setZoom}
          onVote={(pos) => act('pic_vote', { p_pos: me.vote === pos ? null : pos, p_turn_no: v.turn_no })} />
      )}
      {!me && <p className="pic-tip">Esta partida no juegas. Pídele al anfitrión que te sume.</p>}
      {me?.spectator && <p className="pic-tip">Ya viste los colores, así que en esta partida solo miras.</p>}
      {me && !mine && !me.spectator && <p className="pic-tip">Puedes agrandar las imágenes. Cuando termine {TEAMS[v.turn]}, les toca a ustedes.</p>}
      {me && mine && v.phase !== 'guess' && <p className="pic-tip">Mira el tablero mientras tu jefe piensa la pista.</p>}
    </>
  )
}

function Tray({ v, me, can, busy, onZoom, onVote }) {
  const stops = v.stop_voters.length
  const fresh = useFresh(v.last_event?.at) // lo recién destapado, unos segundos
  return (
    <section className="pic-tray" aria-label="La selección">
      {fresh && <Event v={v} />}
      <div className="pic-tray-head"><b>La selección</b><span>{needText(v.need, v.voters)}</span></div>
      <div className="pic-slots">
        {[0, 1, 2].map((i) => {
          const s = v.selection[i]
          if (!s) return <div key={`e${i}`} className="pic-slot empty">Libre</div>
          const on = me.vote === s.pos
          return (
            <div key={s.pos} className={`pic-slot ${on ? 'on' : ''}`}>
              <button type="button" className="pic-slot-img" onClick={() => onZoom(s.pos)} aria-label={`Agrandar la imagen ${s.pos}`}><Picture image={s.image} /></button>
              <span className="small">{s.voters.length} de {v.need}</span>
              {can && <button type="button" className="pic-vote" aria-pressed={on} disabled={busy} onClick={() => onVote(s.pos)}>{on ? 'Tu voto' : 'Votar'}</button>}
            </div>
          )
        })}
      </div>
      {can && v.hits > 0 && (
        <button type="button" className={`btn small pic-stop ${me.vote === 0 ? 'on' : ''}`} aria-pressed={me.vote === 0} disabled={busy} onClick={() => onVote(0)}>
          <Icon name="IconHandStop" size={18} />{me.vote === 0 ? 'Votaste por parar' : 'Votar por parar'} · {stops} de {v.need}
        </button>
      )}
    </section>
  )
}

/* ---------- Final ---------- */
function Finished({ v, me }) {
  const won = me?.team === v.winner
  const t = eventText(v.last_event)
  return (
    <div className="pic">
      <div className={`pic-final own-${v.winner}`}>
        <PicConfetti />
        <div className="pic-final-title">{me ? (won ? '¡Ganaron!' : `Ganó ${TEAMS[v.winner]}`) : `¡Ganó ${TEAMS[v.winner]}!`}</div>
        {t && <p>{v.last_event.type === 'killer' ? `${TEAMS[otherTeam(v.winner)]} destapó al asesino.` : t.text}</p>}
        {won && v.settings.pts_win > 0 && <p><b>+{v.settings.pts_win} puntos</b></p>}
      </div>
      <h3>Así estaba escondido</h3>
      <PictureGrid cards={v.cards} showKey />
      <Legend />
    </div>
  )
}
