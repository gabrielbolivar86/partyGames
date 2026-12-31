import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { supabase, errorMessage } from '../../lib/supabase'
import { useLiveRpc } from '../../hooks/useLiveRpc'
import { TEAMS, eventText } from '../../lib/pictures'

// El anfitrión arma los equipos, elige o sortea a los jefes y empieza. Nunca ve los colores (por si juega).
export default function PicturesAdmin({ players, dashboardMode }) {
  const { data: ov, error: loadError, refresh } = useLiveRpc('admin_pic_overview', ['pic_state'])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function call(fn, args, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return false
    setBusy(true)
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    setError(error ? errorMessage(error) : null)
    refresh()
    return !error
  }

  if (!ov) return <section className="card"><p className="muted">Cargando…</p>{loadError && <div className="error">{loadError}</div>}</section>
  const v = ov.view
  const props = { v, ov, players, busy, call }

  return (
    <>
      {error && <section className="card"><div className="error" role="alert">{error}</div></section>}
      {v.status === 'playing' && <Playing {...props} />}
      {v.status === 'setup' && <Teams {...props} />}
      {(v.status === 'none' || v.status === 'finished') && <NewGame {...props} />}
      {v.status !== 'playing' && <PicSettings settings={ov.settings} call={call} busy={busy} />}
      <section className="card">
        <div className="row">
          {dashboardMode !== 'pictures'
            ? <button className="btn small" onClick={() => call('admin_set_dashboard', { p_mode: 'pictures' })}><Icon name="IconDeviceTv" size={18} />Mostrar en pantalla</button>
            : <button className="btn small" onClick={() => call('admin_set_dashboard', { p_mode: 'leaderboard' })}><Icon name="IconDeviceTv" size={18} />Volver a tabla general</button>}
          {v.status !== 'none' && (
            <button className="btn small ghost-btn" disabled={busy}
              onClick={() => call('admin_pic_cancel', {}, v.status === 'playing' ? '¿Cancelar la partida? No se dan puntos.' : null)}>
              <Icon name="IconX" size={18} />{v.status === 'finished' ? 'Cerrar el juego' : 'Cancelar partida'}
            </button>
          )}
        </div>
      </section>
    </>
  )
}

/* ---------- 1. Quiénes juegan ---------- */
function NewGame({ v, players, busy, call }) {
  const [out, setOut] = useState(() => new Set())
  const toggle = (id) => setOut((s) => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); return c })
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name))
  const ids = sorted.filter((p) => !p.away && !out.has(p.player_id)).map((p) => p.player_id)
  return (
    <section className="card form">
      <h3><Icon name="IconPhoto" />Código Secreto</h3>
      {v.status === 'finished' && <p><b>Ganó el equipo {TEAMS[v.winner]}.</b> En la próxima cambian las imágenes, los colores, los equipos y quién empieza.</p>}
      {v.status === 'none' && <p className="hint">Cada jefe ve los colores secretos y da una palabra y un número. Su equipo busca las imágenes en la TV y vota desde el celular.</p>}
      <b>Juegan: {ids.length}</b>
      <div className="check-grid">
        {sorted.map((p) => (
          <label key={p.player_id} className={`check-chip ${!p.away && !out.has(p.player_id) ? 'on' : ''} ${p.away ? 'away' : ''}`}>
            <input type="checkbox" checked={!out.has(p.player_id)} disabled={p.away} onChange={() => toggle(p.player_id)} />
            {p.nickname || p.name}{p.away ? ' (en pausa)' : ''}
          </label>
        ))}
      </div>
      <button className="btn primary" disabled={busy || ids.length < 4} onClick={() => call('admin_pic_prepare', { p_players: ids })}>
        <Icon name="IconDice5" />{v.status === 'finished' ? 'Otra partida' : 'Armar equipos al azar'}
      </button>
      {ids.length < 4 && <p className="hint">Se necesitan al menos 4 jugadores.</p>}
    </section>
  )
}

/* ---------- 2. Equipos y jefes ---------- */
function Teams({ v, ov, players, busy, call }) {
  const manual = ov.settings.boss_mode === 'manual'
  const inGame = new Set(v.teams.map((t) => t.id))
  const missing = ['r', 'b'].filter((t) => !v.teams.some((p) => p.team === t && p.boss))
  const small = ['r', 'b'].some((t) => v.teams.filter((p) => p.team === t).length < 2)
  return (
    <section className="card form">
      <h3><Icon name="IconPhoto" />Equipos</h3>
      <div>
        <b>Jefes</b>
        <div className="seg wide" style={{ marginTop: 6 }}>
          <button type="button" className={!manual ? 'active' : ''} disabled={busy} onClick={() => call('admin_pic_boss_mode', { p_mode: 'random' })}>Al azar</button>
          <button type="button" className={manual ? 'active' : ''} disabled={busy} onClick={() => call('admin_pic_boss_mode', { p_mode: 'manual' })}>Los elijo yo</button>
        </div>
      </div>
      <p className="hint">{manual ? 'Toca un nombre de cada equipo para que sea su jefe. ' : 'Tocar “Al azar” otra vez los vuelve a sortear. '}Las flechas pasan a alguien al otro equipo.</p>
      <div className="pic-teams">
        {['r', 'b'].map((t) => (
          <div key={t}>
            <h4 className={`own-${t}`}>{TEAMS[t]}</h4>
            {v.teams.filter((p) => p.team === t).map((p) => (
              <div key={p.id} className={`pic-person ${p.boss ? 'boss' : ''}`}>
                <button type="button" className="pic-person-name" disabled={busy || p.boss} aria-label={p.boss ? `${p.name}, jefe` : `Hacer jefe a ${p.name}`}
                  onClick={() => call('admin_pic_set_boss', { p_player: p.id })}><span>{p.name}</span>{p.boss && <em>Jefe</em>}</button>
                <button type="button" className="pic-person-move" disabled={busy} aria-label={`Pasar a ${p.name} al otro equipo`}
                  onClick={() => call('admin_pic_move', { p_player: p.id })}><Icon name={t === 'r' ? 'IconArrowRight' : 'IconArrowLeft'} size={18} /></button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <AddPlayer players={players} inGame={inGame} busy={busy} call={call} />
      <button className="btn small" disabled={busy} onClick={() => call('admin_pic_prepare', { p_players: [...inGame] })}><Icon name="IconRefresh" size={18} />Mezclar los equipos</button>
      <button className="btn primary" disabled={busy || missing.length > 0 || small} onClick={() => call('admin_pic_start')}><Icon name="IconPlayerPlay" />Empezar</button>
      {small ? <p className="hint">Cada equipo necesita al menos 2 personas.</p>
        : missing.length > 0 && <p className="hint">Falta el jefe del equipo {missing.map((t) => TEAMS[t]).join(' y del ')}.</p>}
    </section>
  )
}

function AddPlayer({ players, inGame, busy, call }) {
  const rest = players.filter((p) => !inGame.has(p.player_id) && !p.away)
  if (!rest.length) return null
  return (
    <div>
      <b>Sumar a alguien</b>
      <div className="check-grid" style={{ marginTop: 6 }}>
        {rest.map((p) => <button key={p.player_id} type="button" className="check-chip" disabled={busy} onClick={() => call('admin_pic_add', { p_player: p.player_id })}><Icon name="IconPlus" size={16} />{p.nickname || p.name}</button>)}
      </div>
    </div>
  )
}

/* ---------- 3. En juego ---------- */
function Playing({ v, players, busy, call }) {
  const ev = eventText(v.last_event)
  const boss = v.teams.find((t) => t.team === v.turn && t.boss)
  const [change, setChange] = useState(false)
  const lost = v.teams.filter((t) => t.boss && (t.away || t.offline))
  return (
    <section className="card form">
      <h3>Partida #{v.number} <span className="status ok">En juego</span></h3>
      <div className="stats two">
        {['r', 'b'].map((t) => <div key={t}><b>{v.left[t]}</b><span>le faltan a {TEAMS[t]}</span></div>)}
      </div>
      <p><b>Turno de {TEAMS[v.turn]}.</b> {v.phase === 'guess' ? `Pista: ${v.clue.word}, ${v.clue.count}. Llevan ${v.hits}.` : `${boss?.name || 'El jefe'} tiene que dar la pista.`}</p>
      {ev && v.last_event.type !== 'clue' && <p className="hint">{ev.title} {ev.text}</p>}
      {lost.map((b) => <div key={b.id} className="alert">{b.name}, jefe del equipo {TEAMS[b.team]}, {b.away ? 'está en pausa' : 'está sin conexión'}. Puedes nombrar a otra persona.</div>)}
      <div className="row">
        {v.phase === 'ready'
          ? <button className="btn small" disabled={busy} onClick={() => call('pic_begin')}><Icon name="IconPlayerPlay" size={18} />Poner a correr el tiempo</button>
          : <button className="btn small" disabled={busy} onClick={() => call('admin_pic_skip', {}, `¿Terminar el turno de ${TEAMS[v.turn]}?`)}><Icon name="IconArrowRight" size={18} />Pasar el turno</button>}
        <button className="btn small" aria-expanded={change} onClick={() => setChange(!change)}>Cambiar jefe</button>
      </div>
      {change && (
        <>
          <p className="hint">Quien deja de ser jefe ya vio los colores, así que en esta partida solo mira.</p>
          <div className="pic-teams">
            {['r', 'b'].map((t) => (
              <div key={t}>
                <h4 className={`own-${t}`}>{TEAMS[t]}</h4>
                {v.teams.filter((p) => p.team === t).map((p) => (
                  <div key={p.id} className={`pic-person ${p.boss ? 'boss' : ''}`}>
                    <button type="button" className="pic-person-name" disabled={busy || p.boss}
                      onClick={async () => { if (await call('admin_pic_set_boss', { p_player: p.id }, `¿Que ${p.name} sea jefe del equipo ${TEAMS[t]}?`)) setChange(false) }}>
                      <span>{p.name}{(p.away || p.offline) && <small> {p.away ? 'en pausa' : 'sin conexión'}</small>}</span>{p.boss && <em>Jefe</em>}</button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      <AddPlayer players={players} inGame={new Set(v.teams.map((t) => t.id))} busy={busy} call={call} />
    </section>
  )
}

/* ---------- Ajustes (se guardan al tocar) ---------- */
function PicSettings({ settings, call, busy }) {
  const [s, setS] = useState(settings)
  useEffect(() => { setS(settings) }, [JSON.stringify(settings)]) // eslint-disable-line
  async function set(patch) {
    const n = { ...s, ...patch }
    setS(n)
    const ok = await call('admin_pic_settings', { p_turn: n.turn_seconds, p_extra: n.extra_seconds, p_vote: n.vote_mode, p_points: n.pts_win })
    if (!ok) setS(settings)
  }
  const Pick = ({ title, field, options, hint }) => (
    <div>
      <b>{title}</b>
      <div className="seg wide" style={{ marginTop: 6 }} role="group" aria-label={title}>
        {options.map(([value, label]) => <button key={value} type="button" aria-pressed={s[field] === value} className={s[field] === value ? 'active' : ''} disabled={busy} onClick={() => set({ [field]: value })}>{label}</button>)}
      </div>
      {hint && <p className="hint" style={{ marginTop: 6 }}>{hint}</p>}
    </div>
  )
  return (
    <section className="card form pic-settings">
      <h3><Icon name="IconSettings" />Ajustes</h3>
      {Pick({ title: 'Tiempo por turno', field: 'turn_seconds', options: [[30, '30 s'], [60, '1 min'], [120, '2 min'], [0, 'Sin límite']], hint: 'Incluye la pista y las elecciones.' })}
      {Pick({ title: 'Tiempo extra por acierto', field: 'extra_seconds', options: [[0, 'No'], [10, '+10 s'], [20, '+20 s']], hint: 'Solo con la pista del turno, no con las pendientes.' })}
      {Pick({ title: 'Para destapar una imagen', field: 'vote_mode', options: [['auto', 'Automático'], ['all', 'Todos'], ['majority', 'Mayoría']], hint: 'Automático: hasta 4 que votan, todos de acuerdo. Desde 5, más de la mitad. El jefe no vota.' })}
      {Pick({ title: 'Puntos para cada ganador', field: 'pts_win', options: [[5, '5'], [10, '10'], [20, '20']] })}
    </section>
  )
}
