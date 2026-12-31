import { useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import { supabase, errorMessage } from '../lib/supabase'
import { useLiveRpc } from '../hooks/useLiveRpc'
import { useCountdown } from '../hooks/usePersona'
import { SPECIAL_ORDER, WITCH_NAMES, roleOf, suggestDeck, analyzeDeck, phaseOf, narratorScript, nextLabel, friendly } from '../lib/wolfRoles'
import { WolfResult } from './WolfPlay'
import { RoundTrack } from './WolfBits'

/** Panel del narrador: ve todos los roles, controla las fases y lee el guion. */
export default function WolfNarrator() {
  const { data: v, error: loadErr, refresh } = useLiveRpc('wolf_narrator_view', ['wolf_state'], { debounceMs: 120 })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function call(fn, args, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    setError(error ? errorMessage(error) : null)
    refresh()
  }

  if (!v) return <section className="card"><p className="muted">Cargando panel del narrador…</p>{loadErr && <div className="error">{loadErr}</div>}</section>

  return (
    <section className="card wolf narrator">
      <div className="costume-head">
        <h3><Icon name="IconMicrophone2" />Panel del narrador</h3>
        <span className="save-badge">{v.seats.length} jugadores</span>
      </div>
      <p className="small muted">Solo tú ves esto: no dejes que miren tu celular.</p>
      {error && <div className="error">{error}</div>}

      {v.status === 'lobby' && <NarratorLobby v={v} busy={busy} call={call} />}
      {v.status === 'setup' && <DeckEditor v={v} busy={busy} call={call} />}
      {v.status === 'playing' && <NarratorGame v={v} busy={busy} call={call} />}
      {v.status === 'finished' && (
        <>
          <div className="imp-final crew"><div className="imp-winner">{v.winner === 'wolves' ? '🐺 Ganaron los lobos' : '🏡 Ganó la aldea'}</div></div>
          <SeatList v={v} />
          <p className="hint">Para otra partida, el anfitrión abre una mesa nueva en la pestaña Lobo.</p>
        </>
      )}
    </section>
  )
}

function NarratorLobby({ v, busy, call }) {
  return (
    <>
      <p className="hint"><b>Paso 1 de 2.</b> ¿Están todos? Quita con ✕ a quien no vaya a jugar.</p>
      <ul className="players-list compact-list lobby-list">
        {v.seats.map((s) => (
          <li key={s.id}><span className="grow">{s.name}</span>
            <button className="btn small ghost-btn" title="Sacar de esta partida" onClick={() => call('wolf_kick', { p_player: s.id })}>✕</button></li>
        ))}
        {v.seats.length === 0 && <p className="muted">No hay nadie presente…</p>}
      </ul>
      <Bench v={v} call={call} />
      <button className="btn primary" disabled={busy || v.seats.length < 4} onClick={() => call('wolf_close_table', {},
        v.seats.length < 6 ? `Solo hay ${v.seats.length} jugadores (lo ideal es 6+). ¿Seguir igual?` : null)}>
        Estamos todos ({v.seats.length}): elegir cartas
      </button>
    </>
  )
}

// Quiénes no están en la mesa (ausentes o sacados): se pueden volver a sumar antes de repartir
export function Bench({ v, call }) {
  if (!v.benched?.length) return null
  return (
    <div className="bench">
      <div className="small"><b>Fuera de la mesa ({v.benched.length})</b></div>
      <ul className="players-list">
        {v.benched.map((b) => (
          <li key={b.id}>
            <span className="grow">{b.name} <span className="small muted">{b.away ? '⏸️ en pausa' : '✕ sacado'}</span></span>
            <button className="btn small" onClick={() => call('wolf_unkick', { p_player: b.id })}>＋ Sumar</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DeckEditor({ v, busy, call }) {
  const n = v.seats.length
  const sug = useMemo(() => suggestDeck(n), [n])
  const [deck, setDeck] = useState(sug.deck)
  const cfg = v.config || {}
  const [witch, setWitch] = useState(cfg.witch_name === 'Yatiri' ? 'Yatiri' : 'Bruja')
  const wn = { witchName: witch }
  const a = analyzeDeck(deck, n, wn)
  const [debate, setDebate] = useState(Math.round((cfg.debate || 240) / 60))
  const [mayor, setMayor] = useState(cfg.mayor ?? n >= 12)
  const [pub, setPub] = useState(cfg.public_deck ?? true)
  // Cómo se sientan. Si la base no tiene el script 18, la opción no aparece y los asientos salen al azar.
  const seating = useLiveRpc('wolf_seat_mode', ['wolf_state'])
  const [seatMode, setSeatMode] = useState(cfg.seat_mode || 'app')
  const [seatOrder, setSeatOrder] = useState(cfg.seat_order || [])
  const order = seatOrder.filter((id) => v.seats.some((s) => s.id === id))
  const unplaced = seatMode === 'real' ? v.seats.filter((s) => !order.includes(s.id)) : []
  const saveSeats = (mode, list) => {
    setSeatMode(mode)
    setSeatOrder(list)
    supabase.rpc('wolf_set_config', { p_config: { seat_mode: mode, seat_order: list } }).then(() => {})
  }
  useEffect(() => { setDeck(sug.deck) }, [n]) // eslint-disable-line
  useEffect(() => { setWitch(cfg.witch_name === 'Yatiri' ? 'Yatiri' : 'Bruja') }, [cfg.witch_name])

  const inc = (k, d) => setDeck((x) => ({ ...x, [k]: Math.max(0, (x[k] || 0) + d) }))

  async function deal() {
    await call('wolf_set_config', { p_config: { debate: Number(debate) * 60, mayor, public_deck: pub, witch_name: witch, ...(seating.data ? { seat_mode: seatMode, seat_order: order } : {}) } })
    await call('wolf_deal', { p_deck: deck }, `¿Repartir ${n} cartas? (${Object.entries(a.full).filter(([, c]) => c).map(([k, c]) => `${c} ${roleOf(k, wn).name}`).join(', ')})${unplaced.length ? ` Sin asiento: ${unplaced.map((s) => s.name).join(', ')}. Irán al final.` : ''}`)
  }

  return (
    <>
      <p className="hint"><b>Paso 2 de 2.</b> Estas son las cartas sugeridas para {n} jugadores. Si no sabes qué cambiar, reparte así.</p>
      <div className="deck-editor">
        {SPECIAL_ORDER.map((k) => (
          <div key={k} className="deck-row">
            <span>{roleOf(k, wn).emoji} {roleOf(k, wn).name}</span>
            <div className="row nowrap">
              <button className="btn small" onClick={() => inc(k, -1)} disabled={!deck[k]}>−</button>
              <b className="deck-n">{deck[k] || 0}</b>
              <button className="btn small" onClick={() => inc(k, 1)}>＋</button>
            </div>
          </div>
        ))}
        <div className="deck-row muted"><span>{roleOf('aldeano').emoji} Aldeanos (automático)</span><b className="deck-n">{a.aldeanos}</b></div>
      </div>

      <div className={`balance ${a.level}`}>⚖️ {a.text} <span className="small">({a.score > 0 ? '+' : ''}{a.score})</span></div>
      {a.warnings.map((w) => <div key={w} className="small fact-warn">⚠️ {w}</div>)}
      {SPECIAL_ORDER.some((k) => (deck[k] || 0) !== sug.deck[k]) && <button className="link-btn" onClick={() => setDeck(sug.deck)}>↺ Volver a la sugerida</button>}
      {seating.data && <SeatPicker seats={v.seats} mode={seatMode} order={order} onChange={saveSeats} />}
      <button className="btn primary" disabled={busy || !a.ok} onClick={deal}>🃏 Repartir cartas</button>

      <details>
        <summary>💡 ¿Por qué estas cartas?</summary>
        <ul className="wolf-why">{sug.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      </details>
      <details>
        <summary>⚙️ Más ajustes (alcalde, tiempo para conversar…)</summary>
      <div className="wolf-opts">
        <label className="pts-field">{roleOf('bruja', wn).emoji} Nombre del rol de la bruja
          <select value={witch} onChange={(e) => setWitch(e.target.value)}>
            {WITCH_NAMES.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={mayor} onChange={(e) => setMayor(e.target.checked)} /> 🎖️ Elegir alcalde el día 1 (voto doble)</label>
        <label className="check"><input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /> 👁 Mostrar en la TV qué cartas hay</label>
        <label className="pts-field">🗣 Minutos para conversar
          <input type="number" min="1" max="15" value={debate} onChange={(e) => setDebate(e.target.value)} />
        </label>
      </div>
      </details>

      <Bench v={v} call={call} />
      <button className="btn small ghost-btn" onClick={() => call('wolf_reopen_table', {})}>↩︎ Volver al paso 1</button>
    </>
  )
}

const SEAT_MODES = [
  { id: 'app', emoji: '🎲', name: 'La app los acomoda', hint: 'Cada celular dice entre quién sentarse.' },
  { id: 'real', emoji: '🪑', name: 'Como ya están sentados', hint: 'Tú marcas el orden aquí abajo.' },
  { id: 'none', emoji: '🙌', name: 'Sin orden', hint: 'Cada uno donde quiera. La mesa de la TV es solo una guía.' },
]

// Cómo se sientan: sorteo de la app, el orden real (tocando nombres) o sin orden
function SeatPicker({ seats, mode, order, onChange }) {
  const tap = (id) => onChange('real', order.includes(id) ? order.filter((x) => x !== id) : [...order, id])
  return (
    <div className="seat-picker">
      <h4>¿Cómo se sientan?</h4>
      <div className="seat-modes" role="radiogroup" aria-label="Cómo se sientan">
        {SEAT_MODES.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={`seat-mode ${mode === m.id ? 'active' : ''}`} onClick={() => onChange(m.id, order)}>
            <span className="seat-mode-emoji" aria-hidden="true">{m.emoji}</span>
            <span><b>{m.name}</b><span className="small muted">{m.hint}</span></span>
          </button>
        ))}
      </div>
      {mode === 'real' && (
        <>
          <p className="hint">{order.length === seats.length ? '✅ Listo, así saldrán en la TV.' : 'Empieza por cualquiera y toca los nombres en orden, en el sentido del reloj.'}</p>
          <div className="seat-order">
            {seats.map((s) => {
              const i = order.indexOf(s.id)
              return (
                <button key={s.id} type="button" aria-pressed={i >= 0} className={`vote-btn ${i >= 0 ? 'placed' : ''}`} onClick={() => tap(s.id)}>
                  <span className="seat-n">{i >= 0 ? i + 1 : ''}</span>{s.name}
                </button>
              )
            })}
          </div>
          {order.length > 0 && <button type="button" className="link-btn" onClick={() => onChange('real', [])}>↺ Empezar de nuevo</button>}
        </>
      )}
    </div>
  )
}

const DUTY_LABEL = { shoot: 'le falta lanzar su flecha', successor: 'le falta elegir al nuevo alcalde' }

function NarratorGame({ v, busy, call }) {
  const wn = { witchName: v.witch_name }
  const p = phaseOf(v.phase, wn)
  const witch = roleOf('bruja', wn)
  const offset = useMemo(() => (v.now ? new Date(v.now).getTime() - Date.now() : 0), [v.now])
  const left = useCountdown(v.ends_at, offset)
  const seen = v.seats.filter((s) => s.seen).length
  const alive = v.seats.filter((s) => s.alive)

  // Quién debe actuar en esta fase
  const needs = (s) => {
    if (s.away) return false
    if (v.phase === 'night') return s.alive
    if (v.phase === 'night_witch') return s.alive && s.role === 'bruja'
    if (v.phase === 'mayor' || v.phase === 'vote') return s.alive
    if (v.phase === 'duty') return s.duty_hunter || s.duty_mayor
    return false
  }
  const waiting = v.seats.filter(needs)
  // En 'duty' un muerto puede tener dos deberes: solo cuenta como listo si no le falta ninguno
  const isDone = (s) => (v.phase === 'duty' ? (s.duty_missing || []).length === 0 : s.acted)
  const done = waiting.filter(isDone).length
  const script = narratorScript(v.phase, v)
  const missing = v.phase === 'dealt' ? v.seats.filter((s) => !s.seen && !s.away) : waiting.filter((s) => !isDone(s))
  const skips = v.phase === 'vote' ? v.actions.filter((a) => a.skip).length : 0

  return (
    <>
      <RoundTrack phase={v.phase} />
      <div className="narr-phase">
        <div className="narr-phase-title">{p.emoji} {p.label} {v.phase === 'night' || v.phase === 'night_witch' ? v.night_no : v.day_no ? `· día ${v.day_no}` : ''}</div>
        {v.ends_at && <div className="timer-pill">{left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '⏰ tiempo'}</div>}
      </div>
      <blockquote key={v.phase + v.night_no} className="narr-script"><span className="kicker">📢 Lee en voz alta</span>{script.say}</blockquote>
      <p className="narr-todo">👉 {script.todo}</p>

      {(v.phase === 'dealt' || (waiting.length > 0 && v.phase !== 'duty' && v.phase !== 'night_witch')) && (
        <Progress done={v.phase === 'dealt' ? seen : done} total={v.phase === 'dealt' ? v.seats.length : waiting.length} missing={missing.map((s) => s.name)}
          what={v.phase === 'dealt' ? 'vieron su carta' : 'respondieron'} />
      )}
      {v.phase === 'night' && v.pack?.length > 0 && (
        <div className="small">🐺 Manada: {v.pack.map((w) => `${w.name}${w.away ? ' ⏸️' : ''} → ${w.choice || '…'}`).join(' · ')}</div>
      )}
      {(v.phase === 'night' || v.phase === 'night_witch') && (
        <p className="small">🐺 {v.phase === 'night' ? 'Por ahora caería' : 'Víctima de la manada'}: <b>{v.victim || 'aún nadie'}</b></p>
      )}
      {v.phase === 'night_witch' && (
        <div className="small">
          <div>{witch.emoji} {witch.name} · {v.witch_cycle?.both_allowed ? '🌕 noche de salvar y envenenar' : '🌗 noche de solo una (salvar o envenenar)'}</div>
          <div className="witch-tags">
            {(v.witch_actions || []).map((w) => (
              <span key={w.kind} className={`witch-tag ${w.kind === 'heal' ? 'heal' : 'poison'}`}>
                {w.kind === 'heal' ? `💚 ${witch.name} salva a ${w.target}` : `☠️ ${witch.name} envenena a ${w.target}`}
              </span>
            ))}
            {!v.witch_actions?.length && <span className="muted">Aún no eligió nada</span>}
          </div>
        </div>
      )}
      {v.phase === 'vote' && <p className="small">🙅 No expulsar a nadie: <b>{skips}</b> {skips === 1 ? 'voto' : 'votos'}</p>}
      {v.phase === 'duty' && (
        <ul className="small duty-list">
          {waiting.map((s) => (
            <li key={s.id}><b>{s.name}</b>: {(s.duty_missing || []).length
              ? s.duty_missing.map((d) => DUTY_LABEL[d] || d).join(' · ')
              : '✅ listo'}</li>
          ))}
        </ul>
      )}
      {['dawn', 'verdict', 'debate', 'mayor'].includes(v.phase) && v.last_result && <WolfResult r={v.last_result} />}
      {(v.phase === 'mayor' || v.phase === 'vote' || v.phase === 'night' || v.phase === 'duty') && v.actions.length > 0 && (
        <details className="small"><summary>Ver respuestas ({v.actions.length})</summary>
          <ul>{v.actions.map((a, i) => <li key={i}>{a.actor} → {friendly(a.target)}</li>)}</ul>
        </details>
      )}

      <button className="btn primary" disabled={busy} onClick={() => call('wolf_advance', {},
        missing.length && v.phase !== 'night_witch' ? `Todavía ${missing.length === 1 ? 'falta' : 'faltan'}: ${missing.map((s) => s.name).join(', ')}. ¿Seguir sin esperar?` : null)}>
        {nextLabel(v.phase, v)}
      </button>

      <SeatList v={v} call={call} />
      <p className="small muted">En juego: {alive.length} · 🐺 lobos en juego: {alive.filter((s) => s.role === 'lobo').length}</p>

      <details className="small">
        <summary>🏁 Terminar la partida antes</summary>
        <div className="row" style={{ marginTop: 6 }}>
          <button className="btn small" onClick={() => call('wolf_declare_winner', { p_winner: 'village' }, '¿Declarar ganadora a la aldea?')}>🏡 Ganó la aldea</button>
          <button className="btn small" onClick={() => call('wolf_declare_winner', { p_winner: 'wolves' }, '¿Declarar ganadores a los lobos?')}>🐺 Ganaron los lobos</button>
        </div>
      </details>
    </>
  )
}

// Cuántos faltan y quiénes, para poder apurarlos por su nombre
function Progress({ done, total, missing, what }) {
  return (
    <div className="narr-progress">
      <div className="narr-bar" aria-hidden="true"><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
      <div className="small">{missing.length === 0 ? <b>✅ ¡Ya están todos!</b> : <><b>{done} de {total}</b> {what}. {missing.length === 1 ? 'Falta' : 'Faltan'}: {missing.join(', ')}</>}</div>
    </div>
  )
}

function SeatList({ v, call: callAll }) {
  // Pausar, eliminar o revivir a mano queda detrás de "Corregir" para no tocarlo sin querer
  const [fix, setFix] = useState(false)
  const call = fix ? callAll : null
  const away = v.seats.filter((s) => s.alive && s.away)
  return (
    <>
      {callAll && (
        <div className="narr-list-head"><b>Jugadores</b>
          <button className="link-btn" aria-expanded={fix} onClick={() => setFix(!fix)}>{fix ? 'Listo' : '✏️ Corregir'}</button></div>
      )}
      {callAll && away.length > 0 && (
        <div className="away-note small">⏸️ En pausa: <b>{away.map((s) => s.name).join(', ')}</b>. Si no vuelve, toca Corregir y después 🚪.</div>
      )}
      <ul className="narr-seats">
        {v.seats.map((s) => {
          const r = roleOf(s.role, { witchName: v.witch_name })
          return (
            <li key={s.id} className={`${s.alive ? '' : 'dead'} ${s.alive && s.away ? 'away' : ''}`}>
              <span className="seat-n">{s.seat}</span>
              <span className="grow"><b>{s.name}</b>{s.mayor ? ' 🎖️' : ''}{s.alive && s.away ? ' ⏸️' : ''} <span className="small muted">{r.emoji} {r.name}</span></span>
              {s.alive && (s.acted ? <span title="respondió">✅</span> : null)}
              {call && s.alive && (s.away
                ? <>
                    <button className="btn small ghost-btn" title="Volvió" onClick={() => call('admin_set_away', { p_player: s.id, p_away: false })}>▶︎</button>
                    <button className="btn small ghost-btn" title="Se fue: sacarlo del juego" onClick={() => call('wolf_kill_away', { p_player: s.id }, `¿${s.name} no vuelve? Sale del juego y se revela su carta.`)}>🚪</button>
                  </>
                : <button className="btn small ghost-btn" title="Poner en pausa" onClick={() => call('admin_set_away', { p_player: s.id, p_away: true })}>⏸️</button>)}
              {call && (s.alive
                ? <button className="btn small ghost-btn" title="Sacar del juego" onClick={() => call('wolf_override', { p_player: s.id, p_alive: false }, `¿Sacar a ${s.name} del juego?`)}>💀</button>
                : <button className="btn small ghost-btn" title="Devolver al juego" onClick={() => call('wolf_override', { p_player: s.id, p_alive: true }, `¿Devolver a ${s.name} al juego?`)}>💚</button>)}
            </li>
          )
        })}
      </ul>
    </>
  )
}
