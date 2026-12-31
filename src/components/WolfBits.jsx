import { useEffect, useRef, useState } from 'react'
import { HOW_TO, ROUND_STEPS, roundStep, phaseOf } from '../lib/wolfRoles'

// Piezas del Hombre Lobo que comparten el celular, el narrador y la TV

/** Los 4 momentos de la ronda, con el actual resaltado */
export function RoundTrack({ phase, big = false }) {
  const now = roundStep(phase)
  if (now < 0) return null
  return (
    <ol className={`round-track ${big ? 'big' : ''}`}>
      {ROUND_STEPS.map((x, i) => (
        <li key={x.id} className={i === now ? 'now' : ''} aria-current={i === now ? 'step' : undefined}>
          <span className="round-emoji" aria-hidden="true">{x.emoji}</span>{x.name}
        </li>
      ))}
    </ol>
  )
}

/** Cómo se juega, en 4 pasos */
export function HowToPlay({ big = false }) {
  return (
    <ol className={`how-to ${big ? 'big' : ''}`}>
      {HOW_TO.map((x, i) => (
        <li key={x.title} style={{ '--i': i }}>
          <span className="how-emoji" aria-hidden="true">{x.emoji}</span>
          <span><b>{x.title}</b><span className="how-text">{x.text}</span></span>
        </li>
      ))}
    </ol>
  )
}

/** Cartel que cruza la pantalla cuando cambia la fase. No bloquea los toques. */
export function PhaseSplash({ v }) {
  const key = `${v.status}-${v.phase}-${v.night_no}-${v.day_no}`
  const prev = useRef(key)
  const [show, setShow] = useState(null)
  useEffect(() => {
    if (prev.current === key) return
    prev.current = key
    if (v.status !== 'playing') { setShow(null); return }
    setShow(key)
    const t = setTimeout(() => setShow(null), 1700)
    return () => clearTimeout(t)
  }, [key, v.status])
  if (!show || show !== key) return null
  // En el turno de la Bruja el cartel es igual para todos, para no delatarla
  const p = v.phase === 'night_witch' ? { emoji: '🌙', label: 'La noche continúa…' } : phaseOf(v.phase)
  const night = v.phase === 'night' || v.phase === 'night_witch'
  return (
    <div key={show} className={`phase-splash ${night ? 'night' : ''}`} aria-hidden="true">
      <div className="phase-splash-band"><span className="phase-splash-emoji">{p.emoji}</span>{p.label}</div>
    </div>
  )
}

/** Cielo de la TV: de noche se oscurece, salen la luna y las estrellas y pasa un lobo */
export function WolfSky({ phase }) {
  const night = phase === 'night' || phase === 'night_witch'
  return (
    <div className={`wolf-sky ${night ? 'night' : ''} ${phase === 'dawn' ? 'dawn' : ''}`} aria-hidden="true">
      {night && (
        <>
          <span className="sky-moon">🌕</span>
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} className="sky-star" style={{ left: `${(i * 37 + 5) % 100}%`, top: `${(i * 23 + 4) % 88}%`, animationDelay: `${(i % 7) * 0.45}s` }} />
          ))}
          <span className="sky-wolf">🐺</span>
        </>
      )}
      {phase === 'dawn' && <span className="sky-sun">☀️</span>}
    </div>
  )
}

export function WolfConfetti({ winner }) {
  const emojis = winner === 'wolves' ? ['🐺', '🌕', '🐾', '✨'] : ['🏡', '🎉', '✨', '🌻']
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 10) * 0.4}s`, animationDuration: `${5 + (i % 4)}s`, fontSize: `${1.4 + (i % 3) * 0.6}rem` }}>
          {emojis[i % emojis.length]}
        </span>
      ))}
    </div>
  )
}

/**
 * Atrapar estrellas: lo hacen todos menos la Bruja durante su turno. Así todos tocan
 * el celular a la vez y nadie se delata. Vive solo en el celular, no da puntos.
 */
export function StarCatch() {
  const [n, setN] = useState(0)
  // Cada estrella cambia de lugar al atraparla
  const [stars, setStars] = useState(() => [0, 1, 2].map((id) => ({ id, spot: id * 5 })))
  const catchStar = (id) => {
    setN((x) => x + 1)
    setStars((list) => list.map((s) => {
      if (s.id !== id) return s
      const used = list.map((x) => x.spot)
      let spot = s.spot
      do { spot = Math.floor(Math.random() * 15) } while (used.includes(spot))
      return { id, spot }
    }))
  }
  return (
    <div>
      <div className="wolf-q">⭐ Atrapa estrellas mientras esperas</div>
      <div className="star-field">
        {stars.map((s) => (
          <button key={`${s.id}-${s.spot}`} type="button" className="star-btn" aria-label="Atrapar estrella"
            style={{ left: `${(s.spot % 5) * 20 + 1}%`, top: `${Math.floor(s.spot / 5) * 33 + 2}%` }}
            onClick={() => catchStar(s.id)}>⭐</button>
        ))}
      </div>
      <p className="hint">Llevas <b>{n}</b>. Todos tocan su celular: así nadie se delata.</p>
    </div>
  )
}
