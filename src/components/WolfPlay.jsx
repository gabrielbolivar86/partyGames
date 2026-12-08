import { useMemo, useState } from 'react'
import { Icon } from './Icon'
import { supabase, errorMessage } from '../lib/supabase'
import { useLiveRpc } from '../hooks/useLiveRpc'
import { useCountdown } from '../hooks/usePersona'
import { ROLES, roleOf, phaseOf } from '../lib/wolfRoles'
import WolfNarrator from './WolfNarrator'

/**
 * Hombre Lobo en el celular. Si este invitado es el narrador, muestra su panel.
 * Los datos vienen de wolf_my_view(): el servidor solo manda lo que esta persona puede saber.
 */
export default function WolfPlay() {
  const { data: v, refresh } = useLiveRpc('wolf_my_view', ['wolf_state'], { debounceMs: 120 })
  if (!v || v.status === 'none') return null
  if (v.is_narrator) return <WolfNarrator />

  return (
    <section className="card wolf live-wolf">
      <div className="costume-head">
        <h3><Icon name="IconMoon" />Hombre Lobo</h3>
        {v.status === 'playing' && <PhasePill v={v} />}
      </div>
      {v.status === 'lobby' && <Lobby v={v} />}
      {v.status === 'setup' && (v.joined
        ? <p className="hint">Preparando las cartas…</p>
        : <NotSeated v={v} />)}
      {(v.status === 'playing' || v.status === 'finished') && (v.joined ? <Playing v={v} onDone={refresh} /> : <p className="hint">Partida en curso: entras en la siguiente.</p>)}
    </section>
  )
}

function PhasePill({ v }) {
  const offset = useMemo(() => (v.now ? new Date(v.now).getTime() - Date.now() : 0), [v.now])
  const left = useCountdown(v.ends_at, offset)
  const p = phaseOf(v.phase, { witchName: v.witch_name })
  return <span className="timer-pill wolf-pill">{p.emoji} {v.phase === 'night' || v.phase === 'night_witch' ? `Noche ${v.night_no}` : v.phase === 'finished' ? 'Fin' : `Día ${v.day_no || 1}`}{v.ends_at && left > 0 ? ` · ${fmt(left)}` : ''}</span>
}

const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s}s`)

function Lobby({ v }) {
  if (!v.joined) return <NotSeated v={v} />
  return (
    <>
      <div className="success">Estás en la mesa · {v.joined_count} jugadores</div>
      <p className="hint">Narra <b>{v.narrator}</b>. Espera tu carta.</p>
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
      <div className={`imp-final ${won ? 'crew' : 'impostors'}`}>
        <div className="imp-winner">{v.winner === 'wolves' ? '🐺 ¡Ganaron los lobos!' : '🏡 ¡Ganó la aldea!'}</div>
        <div>Eras <b>{role.emoji} {role.name}</b>{won ? ' · ¡ganaste!' : ''}</div>
      </div>
    )
  }

  // Muerto: solo su estado (y su deber si es cazador/alcalde)
  if (!v.alive) {
    return (
      <>
        <div className="wolf-dead">💀 <b>Estás muerto</b> · Eras {role.emoji} <b>{role.name}</b><div className="small muted">{v.death_text}</div></div>
        {v.duties?.length > 0 && <ActionBox v={v} onDone={onDone} />}
        {!v.action && <p className="hint">Ya no hablas ni votas 🤐</p>}
      </>
    )
  }

  return (
    <>
      {v.away && <p className="away-note"><Icon name="IconPlayerPause" size={18} /> Estás en pausa. Tu carta se guarda.</p>}
      <WolfCard v={v} />
      {v.neighbors && <p className="small muted">🪑 Siéntate entre <b>{v.neighbors[0]}</b> y <b>{v.neighbors[1]}</b>{v.is_mayor ? ' · 🎖️ Eres el alcalde' : ''}</p>}
      <p className="hint">{p.emoji} {p.player}</p>
      {v.last_result && ['dawn', 'verdict', 'debate'].includes(v.phase) && <WolfResult r={v.last_result} />}
      {v.action && <ActionBox v={v} onDone={onDone} />}
    </>
  )
}

// Carta: mantener presionado para verla
function WolfCard({ v }) {
  const [show, setShow] = useState(false)
  const role = roleOf(v.role, { witchName: v.witch_name })
  const cyc = v.extra?.cycle
  const on = () => { setShow(true); if (!v.card_seen) supabase.rpc('wolf_mark_seen') }
  const off = () => setShow(false)
  return (
    <div className={`secret-card wolf-card ${show ? 'open' : ''} ${show && role.team === 'wolves' ? 'imp' : ''}`}
      onPointerDown={on} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onContextMenu={(e) => e.preventDefault()}>
      {show ? (
        <>
          <div className="wolf-emoji">{role.emoji}</div>
          <div className="secret-role" style={{ color: role.team === 'wolves' ? 'var(--red)' : 'var(--green)' }}>{role.name.toUpperCase()}</div>
          <div className="small">{role.does}</div>
          <div className="small muted">{role.wins}</div>
          {v.extra?.pack?.length > 0 && <div className="small">🐺 Tu manada: <b>{v.extra.pack.map((x) => x.name + (x.alive ? '' : ' 💀')).join(', ')}</b></div>}
          {cyc && (
            <div className="small">{role.emoji} Noche {cyc.night}: {cyc.both_allowed ? 'puedes salvar y envenenar' : `solo una (salvar o envenenar) · las dos otra vez en la noche ${cyc.next_both_night}`}</div>
          )}
        </>
      ) : (
        <>
          <div className="secret-q">🂠</div>
          <div><b>Mantén presionado</b> para ver tu carta</div>
          <div className="small muted">Suelta para ocultarla</div>
        </>
      )}
    </div>
  )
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
    else if (data.seen_role) setMsg({ type: 'success', text: `🔮 Viste su carta: es ${data.seen_role}` })
    else if (data.switched) setMsg({ type: 'alert', text: `Solo puedes una esta noche: cambiaste a ${data.switched === 'heal' ? 'SALVAR' : 'ENVENENAR'}` })
    else if (data.successor_cleared) setMsg({ type: 'alert', text: 'Le disparas a quien habías elegido como sucesor: elige otro sucesor.' })
    onDone()
  }

  const Picker = ({ kind, options, title }) => (
    <>
      <div className="wolf-q">{title}</div>
      <div className="vote-grid">
        {options.map((p) => (
          <button key={p.id} type="button" disabled={busy} className={`vote-btn ${choice[kind] === p.id ? 'active' : ''}`}
            onClick={() => act(kind, choice[kind] === p.id ? null : p.id)}>
            {p.name}{p.mayor ? ' 🎖️' : ''}
          </button>
        ))}
      </div>
    </>
  )

  let body = null
  switch (v.action) {
    case 'wolf':
      body = <PackVote v={v} options={others} choice={choice} busy={busy} act={act} />
      break
    case 'seer': {
      const seen = choice.seer
      body = seen
        ? <div className="success">🔮 {v.extra?.visions?.length ? `${v.extra.visions[v.extra.visions.length - 1].name} es ${v.extra.visions[v.extra.visions.length - 1].role}` : 'Visión usada'}</div>
        : <Picker kind="seer" title="🔮 ¿De quién quieres ver la carta? (no se puede cambiar)" options={others} />
      break
    }
    case 'suspect':
      body = <Picker kind="suspect" title="🤔 ¿De quién sospechas? (todos responden para que nadie se delate)" options={others} />
      break
    case 'witch':
      body = <WitchBox v={v} options={others} busy={busy} act={act} />
      break
    case 'mayor':
      body = <Picker kind="mayor" title="🎖️ ¿Quién debe ser alcalde?" options={alive} />
      break
    case 'vote':
      body = (
        <>
          <Picker kind="vote" title={`🗳 ¿A quién linchar?${v.is_mayor ? ' (tu voto vale doble)' : ''}`} options={others} />
          <button type="button" disabled={busy} className={`vote-btn skip-btn ${choice.vote === 'skip' ? 'active' : ''}`}
            onClick={() => act(choice.vote === 'skip' ? 'vote' : 'vote_skip', null)}>
            🙅 No linchar a nadie{choice.vote === 'skip' ? ' ✓' : ''}
          </button>
          <p className="small muted">Si "No linchar" tiene tantos votos como el más votado (o más), nadie muere hoy.</p>
        </>
      )
      break
    case 'shoot':
    case 'successor': {
      // Cazador y alcalde a la vez: los dos pickers (primero el disparo, luego el sucesor)
      const duties = v.duties?.length ? v.duties : [v.action]
      const shot = choice.shoot
      body = (
        <>
          {duties.includes('shoot') && <Picker kind="shoot" title="🏹 Eres el cazador: ¿a quién disparas antes de morir?" options={others} />}
          {duties.includes('successor') && (
            <Picker kind="successor" title="🎖️ Eras alcalde: ¿quién te sucede?"
              options={others.filter((p) => p.id !== shot)} />
          )}
          {duties.length > 1 && <p className="small muted">Tienes que hacer las dos cosas antes de que el narrador avance.</p>}
        </>
      )
      break
    }
    default:
      body = null
  }
  return <div className="wolf-action">{body}{msg && <div className={msg.type}>{msg.text}</div>}</div>
}

// 🐺 Votación de la manada: quién eligió a quién y quién moriría ahora mismo
function PackVote({ v, options, choice, busy, act }) {
  const ex = v.extra || {}
  const packNames = new Set((ex.pack || []).map((x) => x.name))
  const tally = Object.fromEntries((ex.pack_tally || []).map((t) => [t.id, t]))
  const leader = ex.pack_leader
  const size = ex.pack_size || 1
  const status = ex.pack_status

  let banner = null
  if (status === 'agreed' && leader) {
    banner = <div className="pack-banner agreed">✅ {size > 1 ? <>Todos de acuerdo: atacan a <b>{leader.name}</b></> : <>Atacarás a <b>{leader.name}</b></>}</div>
  } else if (status === 'split' && leader) {
    banner = <div className="pack-banner split">🟡 Ahora mismo moriría <b>{leader.name}</b> ({ex.pack_leader_votes} de {size} votos). Pónganse de acuerdo</div>
  } else if (status === 'tie') {
    banner = <div className="pack-banner tie">⚠️ Empate entre <b>{(ex.pack_tied || []).join(' y ')}</b>: si no se ponen de acuerdo, la app elige a uno</div>
  } else if (status === 'waiting') {
    banner = (
      <div className="pack-banner waiting">⏳ Esperando a: <b>{(ex.pack_waiting || []).join(', ') || '…'}</b>
        {leader && <div className="small">Por ahora moriría <b>{leader.name}</b></div>}
      </div>
    )
  }

  return (
    <>
      {banner}
      <div className="wolf-q">🐺 ¿A quién atacan esta noche?</div>
      <div className="vote-grid">
        {options.filter((p) => !packNames.has(p.name)).map((p) => {
          const t = tally[p.id]
          const mine = choice.wolf === p.id
          return (
            <button key={p.id} type="button" disabled={busy}
              className={`vote-btn pack-btn ${mine ? 'active' : ''} ${leader?.id === p.id ? 'pack-lead' : ''}`}
              onClick={() => act('wolf', mine ? null : p.id)}>
              <span>{p.name}{p.mayor ? ' 🎖️' : ''}</span>
              {t && <span className="pack-tag">🐺 {t.wolves.join(', ')} · {t.votes} {t.votes === 1 ? 'voto' : 'votos'}</span>}
            </button>
          )
        })}
      </div>
      <p className="hint"><b>Muere quien tenga más votos de la manada. Voten juntos.</b></p>
    </>
  )
}

// 🧪 Bruja / Yatiri: regla de esta noche, salvar (verde), envenenar (rojo) y resumen
function WitchBox({ v, options, busy, act }) {
  const w = v.extra?.witch || {}
  const c = w.choice || {}
  const role = roleOf('bruja', { witchName: v.witch_name })
  const [openList, setOpenList] = useState(false)
  const both = !!w.both_allowed
  const healOn = !!c.heal
  const poisonOn = !!c.poison

  return (
    <>
      <div className={`witch-rule ${both ? 'both' : 'one'}`}>
        {both
          ? <>🌕 Esta noche puedes <b>salvar y envenenar</b></>
          : <>🌗 Esta noche solo puedes hacer <b>una</b>: salvar <b>o</b> envenenar</>}
        <div className="small">{both ? 'Las dos noches siguientes, solo una.' : `Próxima noche con las dos: noche ${w.next_both_night}`}</div>
      </div>

      <div className="wolf-q">{role.emoji} Esta noche los lobos atacaron a: <b>{w.victim || 'nadie'}</b></div>

      <div className={`witch-block heal ${healOn ? 'on' : ''} ${!both && poisonOn ? 'off' : ''}`}>
        <div className="witch-block-title">💚 Salvar</div>
        {w.victim_id ? (
          <button type="button" className={`btn ${healOn ? 'ok' : ''}`} disabled={busy}
            onClick={() => act('heal', healOn ? null : w.victim_id)}>
            {healOn ? `✅ Salvarás a ${w.victim} (tocar para deshacer)` : `💚 Salvar a ${w.victim}`}
          </button>
        ) : <p className="small">Los lobos no atacaron a nadie: no hay a quién salvar.</p>}
        {!both && poisonOn && w.victim_id && <p className="small">Si eliges salvar, se quita el veneno.</p>}
      </div>

      <div className={`witch-block poison ${poisonOn ? 'on' : ''} ${!both && healOn ? 'off' : ''}`}>
        <div className="witch-block-title">☠️ Envenenar</div>
        {poisonOn ? (
          <button type="button" className="btn danger" disabled={busy} onClick={() => act('poison', null)}>
            ☠️ Envenenarás a {c.poison_name} (tocar para deshacer)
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
        {!both && healOn && <p className="small">Si eliges envenenar, se quita la salvación.</p>}
      </div>

      <div className="witch-summary">
        {healOn && <div className="witch-line heal">Vas a <b>SALVAR</b> a {c.heal_name}</div>}
        {poisonOn && <div className="witch-line poison">Vas a <b>ENVENENAR</b> a {c.poison_name}</div>}
        {!healOn && !poisonOn && <div className="witch-line none">No harás nada esta noche</div>}
      </div>
    </>
  )
}

export function WolfResult({ r, big = false }) {
  if (!r) return null
  let content = null
  if (r.type === 'left') {
    content = r.deaths.map((d) => <div key={d.name}>🚪 <b>{d.name}</b> se retiró de la partida. Era <b>{d.role}</b>.</div>)
  } else if (r.type === 'night' || r.type === 'shot') {
    content = (
      <>
        {r.deaths?.length
          ? r.deaths.map((d) => <div key={d.name}>☠️ <b>{d.name}</b> murió. Era <b>{d.role}</b>.</div>)
          : r.type === 'night' && <div>🌅 La aldea despierta sin bajas.</div>}
        {r.successor && <div>🎖️ <b>{r.successor}</b> es el nuevo alcalde.</div>}
        {r.mayor_lost && <div>🎖️ El pueblo se quedó sin alcalde{r.successor_died ? ` (${r.successor_died} murió por el disparo)` : ''}.</div>}
      </>
    )
  } else if (r.type === 'mayor') {
    content = r.name ? <div>🎖️ <b>{r.name}</b> es el alcalde.</div> : <div>Nadie fue elegido alcalde.</div>
  } else if (r.type === 'vote') {
    content = (
      <>
        {r.lynched ? <div>⚖️ La aldea linchó a <b>{r.lynched.name}</b>. Era <b>{r.lynched.role}</b>.</div>
          : r.skipped ? <div>🙅 La aldea decidió no linchar a nadie.</div>
            : <div>⚖️ {r.tie ? 'Empate:' : 'Sin votos:'} nadie fue linchado.</div>}
        {r.votes?.length > 0 && (
          <div className="wolf-votes">
            {r.votes.map((x) => <div key={x.target}><b>{x.target}</b> ({x.votes}) ← {x.voters.join(', ')}</div>)}
          </div>
        )}
      </>
    )
  }
  return <div className={`imp-result ${big ? 'big' : ''}`}>{content}</div>
}

export { ROLES }
