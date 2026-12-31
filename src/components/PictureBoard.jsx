import { useLiveRpc } from '../hooks/useLiveRpc'
import { TEAMS, eventText, needText } from '../lib/pictures'
import { Mark, Picture, PictureGrid, PicConfetti, useFresh, useTurnClock } from './PictureBits'

// Código Secreto en la TV: el tablero, la pista, la selección del equipo y lo que va pasando
export default function PictureBoard() {
  const { data: v, refresh } = useLiveRpc('pic_board', ['pic_state'], { debounceMs: 80 })
  const clock = useTurnClock(v, refresh)
  const fresh = useFresh(v?.last_event?.at)

  if (!v) return <div className="reveal"><p className="muted">Cargando…</p></div>
  if (v.status === 'none') return <div className="reveal"><h1 className="display reveal-title">Código Secreto</h1><p className="reveal-sub">Preparando la siguiente partida…</p></div>
  if (v.status === 'setup') return <Lobby v={v} />

  const finished = v.status === 'finished'
  const boss = v.teams.find((t) => t.team === v.turn && t.boss)?.name
  const ev = eventText(v.last_event)
  // La selección manda, salvo unos segundos después de destapar algo
  const showSel = v.phase === 'guess' && v.selection.length > 0 && !(fresh && v.last_event.type !== 'clue')

  return (
    <div className="pic-tv">
      {finished ? (
        <header className={`pic-tv-win own-${v.winner}`}><PicConfetti /><h1><Mark owner={v.winner} />¡Gana el equipo {TEAMS[v.winner]}!</h1></header>
      ) : (
        <header className="pic-tv-head">
          <Score v={v} team="r" />
          <div className="pic-tv-mid">
            <div className="pic-tv-sub">{v.phase === 'guess' ? (v.bonus ? 'Buscan las pendientes' : `La pista de ${boss}`)
              : v.phase === 'ready' ? `${boss}, abre tu celular para empezar` : `${boss} está pensando`}</div>
            <h1>{v.clue ? <>{v.clue.word}<span className="pic-count">{v.clue.count}</span></> : `Turno de ${TEAMS[v.turn]}`}</h1>
            {clock.on && <div className={`pic-tv-clock ${clock.hot ? 'hot' : ''}`}><b>{clock.text}</b><span><i style={{ width: `${clock.pct}%` }} /></span></div>}
          </div>
          <Score v={v} team="b" />
        </header>
      )}
      <div className="pic-tv-body">
        <PictureGrid cards={v.cards} selection={v.selection} showKey={finished} />
        <aside className="pic-tv-side">
          {showSel ? (
            <>
              <h2>Su selección</h2>
              {v.selection.map((s) => (
                <div key={s.pos} className="pic-tv-pick">
                  <div className="pic-tv-pick-img"><Picture image={s.image} /><span className="pic-n">{s.pos}</span></div>
                  <div className="grow">
                    <b>{s.voters.length} de {v.need}</b>
                    <div className="pic-tv-dots">{Array.from({ length: v.need }, (_, i) => <i key={i} className={i < s.voters.length ? `on own-${v.turn}` : ''} />)}</div>
                    <span>{s.voters.length ? s.voters.join(', ') : 'Sin votos'}</span>
                  </div>
                </div>
              ))}
              {v.stop_voters.length > 0 && <p className="pic-tv-note">Votan por parar: {v.stop_voters.length} de {v.need}</p>}
            </>
          ) : (
            <>
              {ev && (
                <div key={v.last_event.at} className={`pic-tv-event tone-${ev.tone}`}>
                  {v.last_event.image && <div className="pic-tv-event-img"><Picture image={v.last_event.image} /></div>}
                  <h2>{ev.title}</h2>
                  <p>{ev.text}</p>
                </div>
              )}
              {!finished && v.phase === 'guess' && <p className="pic-tv-note">{needText(v.need, v.voters)}</p>}
              {finished && v.settings.pts_win > 0 && <p className="pic-tv-note"><b>+{v.settings.pts_win} puntos</b> para {v.teams.filter((t) => t.team === v.winner).map((t) => t.name).join(', ')}</p>}
              {!finished && ['ready', 'clue'].includes(v.phase) && v.turn_no <= 2 && <p className="pic-tv-note">Hay un asesino escondido: el equipo que lo destapa pierde.</p>}
            </>
          )}
        </aside>
      </div>
    </div>
  )
}

function Score({ v, team }) {
  const on = v.turn === team
  return (
    <div className={`pic-tv-score own-${team} ${on ? 'on' : ''}`}>
      <Mark owner={team} />
      <div className="grow"><b>{TEAMS[team]}</b><span>{on ? 'Le toca' : 'Espera'}</span></div>
      <strong aria-label={`Le faltan ${v.left[team]}`}>{v.left[team]}</strong>
    </div>
  )
}

function Lobby({ v }) {
  return (
    <div className="reveal">
      <h1 className="display reveal-title">Código Secreto</h1>
      <p className="reveal-sub">Una palabra de tu jefe, varias imágenes por encontrar</p>
      <div className="pic-tv-teams">
        {['r', 'b'].map((t) => (
          <section key={t}>
            <h2 className={`own-${t}`}><Mark owner={t} />Equipo {TEAMS[t]}</h2>
            <ul>{v.teams.filter((p) => p.team === t).map((p) => <li key={p.id} className={p.boss ? 'boss' : ''}>{p.name}{p.boss && <span>Jefe</span>}</li>)}</ul>
          </section>
        ))}
      </div>
    </div>
  )
}
