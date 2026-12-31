import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCountdown } from '../hooks/usePersona'
import { fmtClock, pictureName, pictureSrc, OWNERS } from '../lib/pictures'

export const Picture = ({ image, alt }) => <img src={pictureSrc(image)} alt={alt ?? pictureName(image)} draggable="false" />

// Forma de cada dueño: el color nunca es la única señal (círculo, rombo, barra, equis)
export const Mark = ({ owner }) => <i className={`pic-mark ${owner}`} aria-hidden="true" />

/**
 * El tablero de 20 imágenes.
 * onPick: si viene, cada imagen es un botón · showKey: muestra de quién es cada una (jefe y final)
 */
export function PictureGrid({ cards, selection = [], onPick, showKey = false }) {
  const votes = Object.fromEntries(selection.map((s) => [s.pos, s.voters.length]))
  return (
    <div className="pic-grid">
      {cards.map((c) => {
        const open = c.revealed
        const chosen = c.pos in votes
        const cls = `pic-cell ${open ? `open own-${c.owner}` : showKey && c.owner ? `key own-${c.owner}` : ''} ${chosen ? 'chosen' : ''}`
        const label = `${c.pos}: ${pictureName(c.image)}${c.owner && (open || showKey) ? `, ${OWNERS[c.owner]}` : ''}`
        const inside = (
          <>
            <Picture image={c.image} alt="" />
            <span className="pic-n" aria-hidden="true">{c.pos}</span>
            {(open || (showKey && c.owner)) && <Mark owner={c.owner} />}
            {chosen && <span className="pic-votes" aria-hidden="true">{votes[c.pos]}</span>}
          </>
        )
        return onPick && !open
          ? <button key={c.pos} type="button" className={cls} aria-label={`Agrandar ${label}`} onClick={() => onPick(c)}>{inside}</button>
          : <div key={c.pos} className={cls} role="img" aria-label={label}>{inside}</div>
      })}
    </div>
  )
}

export function Legend({ team }) {
  return (
    <div className="pic-legend">
      {['r', 'b', 'n', 'k'].map((o) => (
        <span key={o} className={`own-${o}`}><b><Mark owner={o} /></b>{o === team ? 'Tuyas' : OWNERS[o]}</span>
      ))}
    </div>
  )
}

// Reloj del turno. Al llegar a 0 cualquier pantalla avisa (pic_tick) y el servidor decide si de verdad terminó.
export function useTurnClock(v, refresh) {
  const offset = useMemo(() => (v?.now ? new Date(v.now).getTime() - Date.now() : 0), [v?.now])
  const left = useCountdown(v?.ends_at, offset)
  const expired = v?.status === 'playing' && !!v.ends_at && left === 0
  const cb = useRef(refresh)
  cb.current = refresh
  useEffect(() => {
    if (!expired) return
    const tick = () => supabase.rpc('pic_tick').then(() => cb.current?.())
    const t1 = setTimeout(tick, 200 + Math.random() * 600)
    const t2 = setInterval(tick, 3000)
    return () => { clearTimeout(t1); clearInterval(t2) }
  }, [expired])
  const total = v?.settings?.turn_seconds || 0
  return { on: !!v?.ends_at, left, text: v?.ends_at ? fmtClock(left) : '', hot: !!v?.ends_at && left <= 10, pct: total ? Math.min(100, (left / total) * 100) : 100 }
}

// true durante unos segundos cada vez que cambia `at`
export function useFresh(at, ms = 5000) {
  const [seen, setSeen] = useState(at)
  useEffect(() => {
    if (!at || at === seen) return
    const t = setTimeout(() => setSeen(at), ms)
    return () => clearTimeout(t)
  }, [at, seen, ms])
  return !!at && at !== seen
}

export const PicConfetti = () => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: 24 }, (_, i) => (
      <span key={i} className={`pic-bit c${i % 4}`} style={{ left: `${(i * 41) % 100}%`, animationDuration: `${3 + (i % 5) * 0.6}s`, animationDelay: `${(i % 7) * 0.35}s` }} />
    ))}
  </div>
)
