// Hombre Lobo · definición de roles, baraja sugerida, balance y guion del narrador (etapa 1)

export const ROLES = {
  lobo: {
    name: 'Lobo', emoji: '🐺', team: 'wolves', weight: -6,
    does: 'De noche eliges con tu manada a quién atacar: cae quien tenga más votos. De día disimula: que nadie sospeche de ti.',
    wins: 'Ganas si quedan tantos lobos como aldeanos.',
  },
  aldeano: {
    name: 'Aldeano', emoji: '👤', team: 'village', weight: 1,
    does: 'Descubre quién es lobo: escucha, pregunta y vota de día.',
    wins: 'Ganas cuando ya no queda ningún lobo.',
  },
  vidente: {
    name: 'Vidente', emoji: '🔮', team: 'village', weight: 7,
    does: 'Cada noche miras la carta de una persona. Ayuda a la aldea, pero con cuidado: si los lobos te descubren, irán por ti.',
    wins: 'Ganas con la aldea, cuando ya no queda ningún lobo.',
  },
  bruja: {
    // Actúa todas las noches (ciclo de 3): pesa más que con pociones de un solo uso
    name: 'Bruja', emoji: '🧪', team: 'village', weight: 5,
    does: 'Cada noche ves a quién atacaron los lobos. Tienes una poción para salvar y otra para envenenar. Tu celular te dice si esa noche puedes usar una o las dos.',
    wins: 'Ganas con la aldea, cuando ya no queda ningún lobo.',
  },
  cazador: {
    name: 'Cazador', emoji: '🏹', team: 'village', weight: 3,
    does: 'Si te eliminan, lanzas tu última flecha y te llevas a alguien contigo.',
    wins: 'Ganas con la aldea, cuando ya no queda ningún lobo.',
  },
}

export const SPECIAL_ORDER = ['lobo', 'vidente', 'bruja', 'cazador']

// La bruja se puede llamar "Bruja" o "Yatiri" (wolf_state.config.witch_name); la clave sigue siendo 'bruja'
export const WITCH_NAMES = ['Bruja', 'Yatiri']
const WITCH_EMOJI = { Bruja: '🧪', Yatiri: '🌿' }

export function witchName(name) {
  return name === 'Yatiri' ? 'Yatiri' : 'Bruja'
}

/** Rol con nombre visible. opts.witchName cambia el nombre (y el emoji) de la bruja. */
export function roleOf(key, opts = {}) {
  const r = ROLES[key] || { name: key || '?', emoji: '❔', team: 'village', weight: 0, does: '', wins: '' }
  if (key !== 'bruja') return r
  const name = witchName(opts.witchName)
  return { ...r, name, emoji: WITCH_EMOJI[name] }
}

// Nombre visible (la base de datos devuelve "Lobo", "Bruja", "Yatiri"…) → clave
export function keyFromName(name) {
  if (WITCH_NAMES.includes(name)) return 'bruja'
  return Object.keys(ROLES).find((k) => ROLES[k].name === name) || null
}

/**
 * Ciclo de 3 noches de la bruja. Noche 1 del ciclo (1, 4, 7…): salvar y envenenar.
 * Noches 2 y 3 del ciclo: solo una de las dos. Igual que el servidor: both = ((night - 1) % 3 = 0).
 */
export function witchCycle(nightNo) {
  const n = Math.max(1, Math.floor(Number(nightNo) || 1))
  const cycleNight = ((n - 1) % 3) + 1
  return { both: cycleNight === 1, cycleNight, nextBoth: n + 4 - cycleNight }
}

/** Baraja sugerida para N jugadores, con las razones */
export function suggestDeck(n) {
  const d = { lobo: 1, vidente: 0, bruja: 0, cazador: 0 }
  const reasons = []
  if (n <= 5) {
    d.vidente = 1
    reasons.push('Con menos de 6 jugadores es más una partida de prueba: 1 lobo y una Vidente para que la aldea tenga una pista.')
  } else if (n === 6) {
    d.cazador = 1
    reasons.push('6 jugadores: 1 lobo (17 %) y un Cazador, que castiga al lobo si se equivoca de víctima.')
  } else if (n === 7) {
    d.vidente = 1
    reasons.push('7 jugadores: 1 lobo y la Vidente para que la aldea pueda investigar.')
  } else if (n === 8) {
    Object.assign(d, { lobo: 2, vidente: 1, cazador: 1 })
    reasons.push('8 jugadores: 2 lobos (25 %), dentro del 20–25 % recomendado.')
    reasons.push('Vidente + Cazador compensan a la aldea sin hacerla demasiado fuerte.')
  } else if (n === 9) {
    Object.assign(d, { lobo: 2, vidente: 1, cazador: 1 })
    reasons.push('9 jugadores: 2 lobos (22 %), dentro del 20–25 % recomendado.')
    reasons.push('Vidente + Cazador. Sin Bruja: con 2 lobos, la aldea tendría demasiado poder.')
  } else if (n <= 11) {
    Object.assign(d, { lobo: 3, vidente: 1, bruja: 1, cazador: 1 })
    reasons.push(`${n} jugadores: 3 lobos (${pct(3, n)} %), porque la aldea tiene todos sus poderes.`)
    reasons.push('Vidente + Bruja + Cazador compensan al tercer lobo.')
  } else if (n <= 15) {
    Object.assign(d, { lobo: 3, vidente: 1, bruja: 1, cazador: 1 })
    reasons.push(`${n} jugadores: 3 lobos (${pct(3, n)} %), dentro del 20–25 % recomendado.`)
    reasons.push('Vidente + Bruja + Cazador: la aldea tiene información, una poción para salvar y un último disparo.')
    reasons.push('Desde 12 jugadores se elige Alcalde el día 1: ordena el debate y su voto vale doble.')
  } else if (n <= 20) {
    Object.assign(d, { lobo: 4, vidente: 1, bruja: 1, cazador: 1 })
    reasons.push(`${n} jugadores: 4 lobos (${pct(4, n)} %): con grupos grandes la manada necesita más miembros.`)
    reasons.push('Alcalde desde el día 1 para que el debate no sea un caos.')
  } else {
    Object.assign(d, { lobo: 5, vidente: 1, bruja: 1, cazador: 1 })
    reasons.push(`${n} jugadores: 5 lobos (${pct(5, n)} %).`)
    reasons.push('Con tantos jugadores, todos los roles de la aldea ayudan a que la partida no dure demasiado.')
  }
  return { deck: d, reasons }
}

const pct = (k, n) => Math.round((k / n) * 100)

/** Cartas completas (con aldeanos) y balance */
export function analyzeDeck(deck, n, opts = {}) {
  const specials = SPECIAL_ORDER.reduce((s, k) => s + (deck[k] || 0), 0)
  const aldeanos = Math.max(0, n - specials)
  const full = { ...deck, aldeano: aldeanos }
  const score = Object.entries(full).reduce((s, [k, c]) => s + roleOf(k).weight * c, 0)
  const warnings = []
  if (specials > n) warnings.push(`Hay ${specials} roles especiales y solo ${n} jugadores.`)
  if ((deck.lobo || 0) < 1) warnings.push('Debe haber al menos 1 lobo.')
  const wp = n ? (deck.lobo || 0) / n : 0
  if (n >= 6 && (wp < 0.17 || wp > 0.3)) warnings.push(`Los lobos son el ${Math.round(wp * 100)} % (lo recomendado es 20–25 %).`)
  if (deck.vidente && deck.bruja && n < 9) warnings.push(`Vidente + ${roleOf('bruja', opts).name} con menos de 9 jugadores hace muy fuerte a la aldea.`)

  let level = 'green'
  let text = 'Equilibrado ✨'
  if (Math.abs(score) > 6) {
    level = 'red'
    text = score > 0 ? 'La aldea tiene mucho poder: agrega un Lobo o quita un rol especial' : `Los lobos son muy fuertes: quita un Lobo o agrega Vidente/${roleOf('bruja', opts).name}`
  } else if (Math.abs(score) > 3) {
    level = 'yellow'
    text = score > 0 ? 'Se inclina un poco hacia la aldea' : 'Se inclina un poco hacia los lobos'
  }
  return { full, aldeanos, specials, score, level, text, warnings, ok: specials <= n && (deck.lobo || 0) >= 1 }
}

export const PHASES = {
  dealt: { emoji: '🃏', label: 'Mira tu carta', tv: 'Miren su carta en el celular, ¡en secreto!', player: 'Mira tu carta. ¡Que nadie más la vea!' },
  night: { emoji: '🌙', label: 'Noche', tv: 'Silencio… todos responden en su celular', player: 'Es de noche. Responde en silencio.' },
  night_witch: { emoji: '🧪', label: 'Noche · turno de la Bruja', tv: 'La noche continúa… sigan con su celular', player: 'La noche continúa…' },
  dawn: { emoji: '☀️', label: 'Amanece', tv: '¿Qué pasó esta noche?', player: 'Amanece. ¡Mira la pantalla!' },
  mayor: { emoji: '🎖️', label: 'Elijan alcalde', tv: 'Voten en su celular: su voto valdrá doble', player: 'Vota por un alcalde. Su voto valdrá doble.' },
  debate: { emoji: '🗣', label: 'A conversar', tv: '¿Quién será lobo? Los fantasmas no hablan', player: 'Conversen: ¿quién será lobo?' },
  vote: { emoji: '🗳', label: 'A votar', tv: 'Elijan en su celular a quién expulsar', player: 'Vota a quién expulsar de la aldea.' },
  verdict: { emoji: '⚖️', label: 'La aldea decidió', tv: '¿Era lobo?', player: '¡Mira la pantalla!' },
  duty: { emoji: '⏳', label: 'Último turno', tv: 'Alguien que salió todavía tiene algo que hacer…', player: 'Esperen un momento…' },
  finished: { emoji: '🏁', label: 'Fin de la partida', tv: '', player: '' },
}

/** Los 4 momentos de cada ronda, para que siempre se vea en cuál estamos */
export const ROUND_STEPS = [
  { id: 'night', emoji: '🌙', name: 'Noche', phases: ['night', 'night_witch'] },
  { id: 'dawn', emoji: '☀️', name: 'Amanece', phases: ['dawn'] },
  { id: 'debate', emoji: '🗣', name: 'Conversar', phases: ['mayor', 'debate'] },
  { id: 'vote', emoji: '🗳', name: 'Votar', phases: ['vote', 'verdict'] },
]
export const roundStep = (phase) => ROUND_STEPS.findIndex((x) => x.phases.includes(phase))

/** Cómo se juega, en 4 pasos (sala de espera en el celular y en la TV) */
export const HOW_TO = [
  { emoji: '🃏', title: 'Recibes una carta secreta', text: 'Eres de la aldea… o eres un lobo. ¡No se la muestres a nadie!' },
  { emoji: '🌙', title: 'De noche, los lobos atacan', text: 'Todos responden algo en su celular, así nadie se delata.' },
  { emoji: '🗣', title: 'De día, conversan y votan', text: 'La aldea expulsa a quien crea que es lobo.' },
  { emoji: '🏆', title: '¿Quién gana?', text: 'La aldea, si saca a todos los lobos. Los lobos, si quedan tantos como los demás.' },
]

/** Fase con el nombre elegido para la bruja (y su emoji) */
export function phaseOf(phase, opts = {}) {
  const p = PHASES[phase] || {}
  if (phase !== 'night_witch') return p
  const w = roleOf('bruja', opts)
  return { ...p, emoji: w.emoji, label: `Noche · turno de la ${w.name}` }
}

/**
 * Guion del narrador en cada fase: `say` se lee en voz alta, `todo` es lo que hace el narrador.
 * v = vista del narrador (night_no, witch_name, last_result…)
 */
export function narratorScript(phase, v = {}) {
  const w = roleOf('bruja', { witchName: v.witch_name })
  const r = v.last_result
  switch (phase) {
    case 'dealt':
      return {
        say: 'Cada uno mire su carta en secreto: mantengan el dedo sobre ella.' + ((v.config?.seat_mode || 'app') === 'app' ? ' Después siéntense donde dice su celular.' : ''),
        todo: 'Espera a que todos hayan visto su carta.',
      }
    case 'night':
      return {
        say: `Cae la noche${v.night_no > 1 ? ' otra vez' : ''}… Silencio. Todos miren solo su celular y respondan. Lobos, pónganse de acuerdo sin hablar.`,
        todo: 'Espera a que todos respondan. Si los lobos no coinciden, cae quien tenga más votos.',
      }
    case 'night_witch':
      return {
        say: `La noche continúa… La ${w.name} despierta. ¿Usará sus pociones? Los demás, atrapen estrellas en su celular.`,
        todo: `Dale unos segundos a la ${w.name}. ${witchCycle(v.night_no).both ? 'Esta noche puede salvar y envenenar.' : 'Esta noche puede hacer solo una: salvar o envenenar.'}`,
      }
    case 'dawn': {
      const names = (r?.deaths || []).map((d) => d.name)
      return {
        say: names.length
          ? `Amanece en la aldea… pero falta alguien. Esta noche ${names.length > 1 ? 'cayeron' : 'cayó'} ${joinNames(names)}.`
          : 'Amanece en la aldea… ¡y están todos! Esta noche no cayó nadie.',
        todo: names.length ? 'Quien salió del juego ya no habla ni da pistas.' : 'Celebren un momento y sigan.',
      }
    }
    case 'mayor':
      return { say: 'Antes de conversar, elijan un alcalde en su celular. Su voto valdrá doble.', todo: 'Espera los votos. Si hay empate, la app elige al azar.' }
    case 'debate':
      return { say: '¿Quién será lobo? Conversen: ¿quién está muy callado?, ¿quién acusa sin razón?', todo: 'Da la palabra a todos, también a los más chicos. Cuando acabe el tiempo, pasa a votar.' }
    case 'vote':
      return { say: 'Voten en su celular: ¿a quién expulsamos de la aldea? También pueden elegir no expulsar a nadie.', todo: 'Espera a que todos voten. Con empate, no sale nadie.' }
    case 'verdict':
      return {
        say: r?.lynched ? `La aldea expulsó a ${r.lynched.name}. Su carta era… ¡${r.lynched.role}!`
          : r?.skipped ? 'La aldea decidió no expulsar a nadie.'
            : r?.tie ? 'Hubo empate: hoy no sale nadie.' : 'Nadie votó: hoy no sale nadie.',
        todo: 'Comenten un momento antes de seguir.',
      }
    case 'duty':
      return { say: 'Un momento… alguien todavía tiene algo que hacer.', todo: 'Abajo ves a quién le falta. El Cazador lanza su última flecha; el alcalde elige a su sucesor.' }
    default:
      return { say: '', todo: '' }
  }
}

const joinNames = (n) => (n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`)

/** Texto del botón que avanza: dice qué va a pasar, no solo "siguiente" */
export function nextLabel(phase, v = {}) {
  switch (phase) {
    case 'dealt': return '🌙 Empezar la noche'
    case 'night': {
      const witchAlive = (v.seats || []).some((s) => s.role === 'bruja' && s.alive)
      return witchAlive ? `Turno de la ${witchName(v.witch_name)}` : '☀️ Que amanezca'
    }
    case 'night_witch': return '☀️ Que amanezca'
    case 'dawn': return v.day_no === 1 && (v.config?.mayor ?? true) && !(v.seats || []).some((s) => s.mayor && s.alive)
      ? '🎖️ Elegir alcalde' : '🗣 Empezar a conversar'
    case 'mayor': return '🗣 Cerrar votos y conversar'
    case 'debate': return '🗳 Pasar a votar'
    case 'vote': return '⚖️ Cerrar la votación'
    case 'verdict': return '🌙 Empezar la noche'
    default: return 'Continuar'
  }
}

/** Textos que vienen de la base con las palabras de antes */
export const friendly = (t) => String(t || '').replace('Linchado por la aldea', 'La aldea te expulsó').replace('No linchar', 'No expulsar a nadie')
