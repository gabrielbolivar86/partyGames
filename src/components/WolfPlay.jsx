import { useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import { supabase, errorMessage } from '../lib/supabase'
import { useLiveRpc } from '../hooks/useLiveRpc'
import { useCountdown } from '../hooks/usePersona'
import { ROLES, roleOf, phaseOf, keyFromName, friendly } from '../lib/wolfRoles'
import { RoundTrack, HowToPlay, PhaseSplash, StarCatch, WolfConfetti } from './WolfBits'
import WolfNarrator from './WolfNarrator'

/**
 * Hombre Lobo en el celular. Si este invitado es el narrador, muestra su panel.
 * Los datos vienen de wolf_my_view(): el servidor solo manda lo que esta persona puede saber.
 */
export default function WolfPlay() {
  const { data: v, refresh } = useLiveRpc('wolf_my_view', ['wolf_state'], { debounceMs: 120 })
  if (!v || v.status === 'none') return null
  if (v.is_narrator) return <WolfNarrator />

  const night = v.status === 'playing' && (v.phase === 'night' || v.phase === 'night_witch')
  return (
    <section className={`card wolf live-wolf ${night ? 'is-night' : ''}`}>
      <PhaseSplash v={v} />
      <div className="costume-head">
        <h3><Icon name="IconMoon" />Hombre Lobo</h3>
        {v.status === 'playing' && <PhasePill v={v} />}
      </div>
      {v.status === 'lobby' && <Lobby v={v} />}
      {v.status === 'setup' && (v.joined
        ? <><div className="success">🃏 Preparando las cartas…</div><HowToPlay /></>
        : <NotSeated v={v} />)}
      {(v.status === 'playing' || v.status === 'finished') && (v.joined ? <Playing v={v} onDone={refresh} /> : <p className="hint">Hay una partida en curso: entras en la siguiente.</p>)}
    </section>
  )
}

function PhasePill({ v }) {
  const offset = useMemo(() => (v.now ? new Date(v.now).getTime() - Date.now() : 0), [v.now])
  const left = useCountdown(v.ends_at, offset)
  const night = v.phase === 'night' || v.phase === 'night_witch'
  const name = night ? `🌙 Noche ${v.night_no}` : v.phase === 'dealt' ? '🃏 Cartas' : `☀️ Día ${v.day_no || 1}`
  return <span className={`timer-pill wolf-pill ${v.ends_at && left > 0 && left <= 10 ? 'hot' : ''}`}>{name}{v.ends_at && left > 0 ? ` · ${fmt(left)}` : ''}</span>
}

const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`)

function Lobby({ v }) {
  if (!v.joined) return <NotSeated v={v} />
  return (
    <>
      <div className="success">✅ ¡Ya estás en la mesa! Son {v.joined_count} jugadores.</div>
      <p className="hint">Narra <b>{v.narrator}</b>. Mientras esperas, así se juega:</p>
      <HowToPlay />
    </>
  )
}

function NotSeated({ v }) {
  return v.away
    ? <p className="away-note"><Icon name="IconPlayerPause" size={18} /> Estás en pausa. Vuelve antes de que repartan para jugar.</p>
    : <p className="hint">Esta partida no juegas. Si quieres entrar, avísale a <b>{v.narrator}</b>.</p>
}

function Playing({ v, onDone }) {
  const role = roleOf(v.role, { witchName: v.witch_name })
  const p = phaseOf(v.phase, { witchName: v.witch_name })

  if (v.status === 'finished' || v.phase === 'finished') {
    const won = (v.winner === 'wolves') === (role.team === 'wolves')
    return (
      <div className={`imp-final wolf-final ${won ? 'crew' : 'impostors'}`}>
        {won && <WolfConfetti winner={v.winner} />}
        <div className="wolf-final-emoji">{v.winner === 'wolves' ? '🐺' : '🏡'}</div>
        <div className="imp-winner">{won ? '¡Ganaste!' : 'Esta vez no ganaste'}</div>
        <div>{v.winner === 'wolves' ? 'Ganaron los lobos.' : 'Ganó la aldea.'} Tu carta era {role.emoji} <b>{role.name}</b>.</div>
      </div>
    )
  }

  // Fuera del juego: solo su estado (y su deber si es cazador/alcalde)
  if (!v.alive) {
    return (
      <>
        <RoundTrack phase={v.phase} />
        <div className="wolf-dead">
          <div className="wolf-ghost">👻</div>
          <div className="wolf-dead-title">Ahora eres un fantasma</div>
          <div>Tu carta era {role.emoji} <b>{role.name}</b></div>
          <div className="small muted">{friendly(v.death_text)}</div>
        </div>
        {v.duties?.length > 0 && <ActionBox v={v} onDone={onDone} />}
        {!v.action && <p className="hint">🤫 Mira la partida en silencio: los fantasmas no hablan, no votan y no dan pistas. Si tu equipo gana, ¡tú también ganas!</p>}
      </>
    )
  }

  // Pistas para saber qué hacer cuando no hay nada que tocar
  const isDay = ['dawn', 'verdict', 'debate'].includes(v.phase)
  return (
    <>
      {v.away && <p className="away-note"><Icon name="IconPlayerPause" size={18} /> Estás en pausa. Tu carta se guarda.</p>}
      <RoundTrack phase={v.phase} />
      {!v.action && <div className="wolf-now">{p.player}</div>}
      {v.last_result && isDay && <WolfResult r={v.last_result} />}
      {v.action && <ActionBox v={v} onDone={onDone} />}
      {/* Todos menos la Bruja: misma actividad en el celular mientras ella elige */}
      {v.phase === 'night_witch' && !v.action && !v.away && <StarCatch />}
      <WolfCard v={v} />
      {v.phase === 'dealt' && v.card_seen && <div className="success">✅ Ya viste tu carta. Espera a los demás.</div>}
      {v.neighbors && v.phase === 'dealt' && <SeatTip v={v} />}
      {v.is_mayor && <p className="hint">🎖️ Eres el alcalde: tu voto vale doble.</p>}
    </>
  )
}

// Según lo que eligió el narrador: dónde sentarse, quién está al lado o nada (sin orden)
function SeatTip({ v }) {
  const { data: mode, error } = useLiveRpc('wolf_seat_mode', ['wolf_state'])
  if ((!mode && !error) || mode === 'none') return null
  return <p className="wolf-seat-tip">🪑 {mode === 'real' ? 'A tus lados están' : 'Siéntate entre'} <b>{v.neighbors[0]}</b> y <b>{v.neighbors[1]}</b></p>
}

// Carta: mantener presionado para verla. El rol no está en la página hasta que se presiona.
function WolfCard({ v }) {
  const [show, setShow] = useState(false)
  const role = roleOf(v.role, { witchName: v.witch_name })
  const cyc = v.extra?.cycle
  const visions = v.extra?.visions || []
  const first = v.phase === 'dealt' && !v.card_seen
  const on = () => { setShow(true); if (!v.card_seen) supabase.rpc('wolf_mark_seen').then(() => {}) } // sin .then() supabase-js no envía nada
  const off = () => setShow(false)
  return (
    <div className={`secret-card wolf-card ${show ? 'open' : ''} ${first && !show ? 'first' : ''} ${v.phase !== 'dealt' && !show ? 'compact' : ''} ${show && role.team === 'wolves' ? 'imp' : ''}`}
      onPointerDown={on} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onContextMenu={(e) => e.preventDefault()}>
      {show ? (
        <div className="wolf-card-face">
          <div className="wolf-emoji">{role.emoji}</div>
          <div className="secret-role">{role.name}</div>
          <div className="wolf-team">{role.team === 'wolves' ? 'Equipo de los lobos' : 'Equipo de la aldea'}</div>
          <div>{role.does}</div>
          <div className="small muted">🏆 {role.wins}</div>
          {v.extra?.pack?.length > 0 && <div>🐺 Tu manada: <b>{v.extra.pack.map((x) => x.name + (x.alive ? '' : ' 👻')).join(', ')}</b></div>}
          {visions.length > 0 && <div>🔮 Ya viste: <b>{visions.map((x) => `${x.name} (${x.role})`).join(', ')}</b></div>}
          {cyc && <div className="small">Noche {cyc.night}: {cyc.both_allowed ? 'puedes usar las dos pociones' : 'puedes usar una sola poción'}</div>}
        </div>
      ) : (
        <>
          <div className="wolf-card-back" aria-hidden="true">🐾</div>
          <div><b>Mantén el dedo aquí</b> para ver tu carta</div>
          <div className="small muted">Suelta y se esconde</div>
        </>
      )}
    </div>
  )
}

function Picker({ title, hint, options, value, busy, onPick }) {
  return (
    <>
      <div className="wolf-q">{title}</div>
      {hint && <p className="hint">{hint}</p>}
      <div className="vote-grid wolf-grid">
        {options.map((p) => (
          <button key={p.id} type="button" disabled={busy} aria-pressed={value === p.id} className={`vote-btn ${value === p.id ? 'active' : ''}`}
            onClick={() => onPick(p.id)}>
            {value === p.id ? '✓ ' : ''}{p.name}{p.mayor ? ' 🎖️' : ''}
          </button>
        ))}
      </div>
    </>
  )
}

// Confirma que la elección quedó guardada. Todos ven la misma franja de noche (así nadie se delata).
function Chosen({ name, empty = '👆 Toca un nombre' }) {
  return name
    ? <div className="chosen on" key={name}>✅ Elegiste a <b>{name}</b>. Puedes cambiar.</div>
    : <div className="chosen">{empty}</div>
}

function ActionBox({ v, onDone }) {
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const choice = v.my_choice || {}
  const alive = (v.players || []).filter((p) => p.alive && !p.away)
  const others = alive.filter((p) => p.id !== v.me)

  async function act(kind, target) {
    setBusy(true)
    setMsg(null)
    const { data, error } = await supabase.rpc('wolf_act', { p_kind: kind, p_target: target })
    setBusy(false)
    if (error || !data.ok) setMsg({ type: 'error', text: error ? errorMessage(error) : data.error })
    else if (data.seen_role) setMsg(null)
    else if (data.switched) setMsg({ type: 'alert', text: `Esta noche solo puedes usar una poción: ahora vas a ${data.switched === 'heal' ? 'salvar' : 'envenenar'}` })
    else if (data.successor_cleared) setMsg({ type: 'alert', text: 'Esa persona iba a ser el nuevo alcalde. Elige a otra.' })
    onDone()
  }

  const nameOf = (id) => (v.players || []).find((p) => p.id === id)?.name
  const pick = (kind) => (id) => act(kind, choice[kind] === id ? null : id)
  const picker = (kind, title, options, hint) => <Picker title={title} hint={hint} options={options} value={choice[kind]} busy={busy} onPick={pick(kind)} />

  let body = null
  switch (v.action) {
    case 'wolf':
      body = <PackVote v={v} options={others} choice={choice} busy={busy} act={act} />
      break
    case 'seer':
      body = <SeerBox v={v} options={others} choice={choice} busy={busy} act={act} />
      break
    case 'suspect':
      body = (
        <>
          <Chosen name={nameOf(choice.suspect)} />
          {picker('suspect', '🤔 ¿Quién crees que es lobo?', others)}
          <p className="hint">Es solo para ti: no elimina a nadie.</p>
        </>
      )
      break
    case 'witch':
      body = <WitchBox v={v} options={others} busy={busy} act={act} />
      break
    case 'mayor':
      body = (
        <>
          <Chosen name={nameOf(choice.mayor)} />
          {picker('mayor', '🎖️ ¿Quién debe ser alcalde?', alive, 'Su voto valdrá doble.')}
        </>
      )
      break
    case 'vote': {
      const skip = choice.vote === 'skip'
      body = (
        <>
          {skip ? <div className="chosen on">✅ Elegiste no expulsar a nadie. Puedes cambiar.</div> : <Chosen name={nameOf(choice.vote)} />}
          {picker('vote', '🗳 ¿A quién expulsamos?', others, v.is_mayor ? '🎖️ Eres alcalde: tu voto vale doble.' : 'Vota por quien creas que es lobo.')}
          <button type="button" disabled={busy} aria-pressed={skip} className={`vote-btn skip-btn ${skip ? 'active' : ''}`}
            onClick={() => act(skip ? 'vote' : 'vote_skip', null)}>
            {skip ? '✓' : '🙅'} No expulsar a nadie
          </button>
          <p className="small muted">Si hay empate, no sale nadie.</p>
        </>
      )
      break
    }
    case 'shoot':
    case 'successor': {
      // Cazador y alcalde a la vez: los dos pickers (primero el disparo, luego el sucesor)
      const duties = v.duties?.length ? v.duties : [v.action]
      const shot = choice.shoot
      body = (
        <>
          {duties.includes('shoot') && picker('shoot', '🏹 ¡Tu última flecha! ¿A quién se la lanzas?', others, 'Esa persona también sale del juego.')}
          {duties.includes('successor') && picker('successor', '🎖️ ¿Quién será el nuevo alcalde?', others.filter((p) => p.id !== shot))}
          {duties.length > 1 && <p className="small muted">Tienes que elegir las dos cosas.</p>}
        </>
      )
      break
    }
    default:
      body = null
  }
  return <div className="wolf-action">{body}{msg && <div className={msg.type}>{msg.text}</div>}</div>
}

// 🔮 Vidente: elige y confirma (no se puede deshacer, así que un toque sin querer no gasta la visión)
function SeerBox({ v, options, choice, busy, act }) {
  const [pick, setPick] = useState(null)
  // La carta vista se esconde sola a los segundos: una carta grande a la vista delataría a la Vidente
  const [open, setOpen] = useState(true)
  useEffect(() => {
    if (!choice.seer) return
    const t = setTimeout(() => setOpen(false), 7000)
    return () => clearTimeout(t)
  }, [choice.seer])
  const visions = v.extra?.visions || []
  const last = visions[visions.length - 1]
  if (choice.seer) {
    const role = last && roleOf(keyFromName(last.role) || last.role, { witchName: v.witch_name })
    return (
      <>
        <div className="chosen on">✅ Listo por esta noche</div>
        {last && open && (
          <div className={`seer-card ${role.team === 'wolves' ? 'wolf' : ''}`}>
            <div className="wolf-emoji">{role.emoji}</div>
            <div><b>{last.name}</b> es</div>
            <div className="secret-role">{role.name}</div>
          </div>
        )}
        <p className="hint">Para volver a ver lo que descubriste, mantén el dedo en tu carta.</p>
      </>
    )
  }
  const chosen = options.find((p) => p.id === pick)
  return (
    <>
      <div className={`chosen ${chosen ? 'on' : ''}`}>{chosen ? <>👇 Elegiste a <b>{chosen.name}</b>. Falta confirmar.</> : '👆 Toca un nombre'}</div>
      <Picker title="🔮 ¿De quién quieres ver la carta?" options={options} value={pick} busy={busy} onPick={(id) => setPick(pick === id ? null : id)} />
      <button type="button" className="btn primary" disabled={busy || !chosen} onClick={() => act('seer', pick)}>
        {chosen ? `Ver la carta de ${chosen.name}` : 'Ver su carta'}
      </button>
    </>
  )
}

// 🐺 Votación de la manada: quién eligió a quién y quién caería ahora mismo
function PackVote({ v, options, choice, busy, act }) {
  const ex = v.extra || {}
  const packNames = new Set((ex.pack || []).map((x) => x.name))
  const tally = Object.fromEntries((ex.pack_tally || []).map((t) => [t.id, t]))
  const leader = ex.pack_leader
  const alone = (ex.pack_size || 1) === 1
  const status = ex.pack_status

  let strip = <div className="chosen">👆 Toca un nombre</div>
  if (status === 'agreed' && leader) {
    strip = <div className="chosen on">✅ {alone ? 'Elegiste a' : 'Todos de acuerdo:'} <b>{leader.name}</b></div>
  } else if (status === 'split' && leader) {
    strip = <div className="chosen warn">🤝 Pónganse de acuerdo. Por ahora gana <b>{leader.name}</b></div>
  } else if (status === 'tie') {
    strip = <div className="chosen warn">🤝 Empate entre <b>{(ex.pack_tied || []).join(' y ')}</b>. Si siguen así, la app elige a uno.</div>
  } else if (status === 'waiting' && choice.wolf) {
    strip = <div className="chosen">⏳ Falta que elija: <b>{(ex.pack_waiting || []).join(', ') || '…'}</b></div>
  }

  return (
    <>
      {strip}
      <div className="wolf-q">🐺 ¿A quién atacamos?</div>
      <div className="vote-grid wolf-grid">
        {options.filter((p) => !packNames.has(p.name)).map((p) => {
          const t = tally[p.id]
          const mine = choice.wolf === p.id
          return (
            <button key={p.id} type="button" disabled={busy} aria-pressed={mine}
              className={`vote-btn pack-btn ${mine ? 'active' : ''} ${leader?.id === p.id ? 'pack-lead' : ''}`}
              onClick={() => act('wolf', mine ? null : p.id)}>
              <span>{mine ? '✓ ' : ''}{p.name}{p.mayor ? ' 🎖️' : ''}</span>
              {t && <span className="pack-tag">🐺 {t.wolves.join(', ')}</span>}
            </button>
          )
        })}
      </div>
      {!alone && <p className="hint">Elijan todos a la misma persona, sin hablar.</p>}
    </>
  )
}

// 🧪 Bruja / Yatiri: regla de esta noche, salvar (verde), envenenar (rojo) y resumen
function WitchBox({ v, options, busy, act }) {
  const w = v.extra?.witch || {}
  const c = w.choice || {}
  const [openList, setOpenList] = useState(false)
  const both = !!w.both_allowed
  const healOn = !!c.heal
  const poisonOn = !!c.poison

  return (
    <>
      <div className={`witch-rule ${both ? 'both' : 'one'}`}>
        {both ? 'Esta noche puedes usar las dos pociones' : 'Esta noche puedes usar una sola poción'}
        {!both && <div className="small">Las dos juntas, otra vez en la noche {w.next_both_night}.</div>}
      </div>

      <div className="wolf-q">🐺 Los lobos atacaron a <b>{w.victim || 'nadie'}</b></div>

      <div className={`witch-block heal ${healOn ? 'on' : ''} ${!both && poisonOn ? 'off' : ''}`}>
        <div className="witch-block-title">💚 Poción para salvar</div>
        {w.victim_id ? (
          <button type="button" className={`btn ${healOn ? 'ok' : ''}`} disabled={busy}
            onClick={() => act('heal', healOn ? null : w.victim_id)}>
            {healOn ? `✅ Salvarás a ${w.victim}` : `💚 Salvar a ${w.victim}`}
          </button>
        ) : <p className="small">Esta noche no hay a quién salvar.</p>}
        {!both && poisonOn && w.victim_id && <p className="small">Si salvas, ya no envenenas.</p>}
      </div>

      <div className={`witch-block poison ${poisonOn ? 'on' : ''} ${!both && healOn ? 'off' : ''}`}>
        <div className="witch-block-title">☠️ Poción para envenenar</div>
        {poisonOn ? (
          <button type="button" className="btn danger" disabled={busy} onClick={() => act('poison', null)}>
            ☠️ Envenenarás a {c.poison_name}
          </button>
        ) : (
          <button type="button" className="btn" disabled={busy} onClick={() => setOpenList((x) => !x)}>
            {openList ? 'Cerrar lista' : '☠️ Envenenar a…'}
          </button>
        )}
        {(openList || poisonOn) && (
          <div className="vote-grid">
            {options.map((p) => (
              <button key={p.id} type="button" disabled={busy} className={`vote-btn ${c.poison === p.id ? 'active' : ''}`}
                onClick={() => { act('poison', c.poison === p.id ? null : p.id); setOpenList(false) }}>
                {p.name}{p.mayor ? ' 🎖️' : ''}
              </button>
            ))}
          </div>
        )}
        {!both && healOn && <p className="small">Si envenenas, ya no salvas.</p>}
      </div>

      <p className="hint">{healOn || poisonOn ? 'Toca otra vez para deshacer.' : 'Si no quieres usar ninguna, no toques nada.'}</p>
    </>
  )
}

/** "era 🐺 Lobo": en la TV la carta se da vuelta un momento después del nombre */
function WasRole({ name }) {
  const role = roleOf(keyFromName(name) || name, { witchName: name })
  return <span className={`was-role ${role.team === 'wolves' ? 'wolf' : ''}`}>{role.emoji} {role.name}</span>
}

export function WolfResult({ r, big = false }) {
  if (!r) return null
  let content = null
  if (r.type === 'left') {
    content = r.deaths.map((d) => <div key={d.name}>🚪 <b>{d.name}</b> se fue de la partida. Era <WasRole name={d.role} /></div>)
  } else if (r.type === 'night' || r.type === 'shot') {
    content = (
      <>
        {r.deaths?.length
          ? r.deaths.map((d) => <div key={d.name}>👻 <b>{d.name}</b> {r.type === 'night' ? 'no despertó' : 'salió del juego'}. Era <WasRole name={d.role} /></div>)
          : r.type === 'night' && <div>🎉 ¡Despertaron todos! Esta noche no cayó nadie.</div>}
        {r.successor && <div>🎖️ <b>{r.successor}</b> es el nuevo alcalde.</div>}
        {r.mayor_lost && <div>🎖️ La aldea se quedó sin alcalde.</div>}
      </>
    )
  } else if (r.type === 'mayor') {
    content = r.name ? <div>🎖️ <b>{r.name}</b> es el alcalde: su voto vale doble.</div> : <div>Nadie fue elegido alcalde.</div>
  } else if (r.type === 'vote') {
    content = (
      <>
        {r.lynched ? <div>🚪 La aldea expulsó a <b>{r.lynched.name}</b>. Era <WasRole name={r.lynched.role} /></div>
          : r.skipped ? <div>🙅 La aldea decidió no expulsar a nadie.</div>
            : <div>{r.tie ? '🤝 Hubo empate:' : '🤷 Nadie votó:'} hoy no sale nadie.</div>}
        {r.votes?.length > 0 && (
          <div className="wolf-votes">
            {r.votes.map((x) => <div key={x.target}><b>{friendly(x.target)}</b> ({x.votes}): {x.voters.join(', ')}</div>)}
          </div>
        )}
      </>
    )
  }
  return <div className={`imp-result wolf-result ${big ? 'big' : ''}`}>{content}</div>
}

export { ROLES }
