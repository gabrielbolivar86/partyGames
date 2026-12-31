// Modo de pruebas: jugadores simulados. Sin dependencias, para poder probarlo.
// Cada simulado decide SOLO con lo que su propio celular recibe del servidor.

export const TEST_PREFIX = 'prueba-'
export const isTestParty = (slug) => String(slug || '').startsWith(TEST_PREFIX)
export const MAX_BOTS = 15

// El 🤖 los distingue de las personas reales que entren a la misma fiesta
export const BOTS = [
  ['Sofía', 'Bruja', 'Una vez viajé 10 horas para comer una hamburguesa.'],
  ['Mateo', 'Pirata', 'Sé tocar el charango con los pies.'],
  ['Valentina', 'Astronauta', 'Le tengo miedo a las palomas.'],
  ['Diego', 'Vampiro', 'Gané un concurso de comer salteñas.'],
  ['Camila', 'Momia', 'Me quedé dormida en mi propia fiesta de 15.'],
  ['Lucas', 'Robot', 'Tengo 43 gorras y solo uso una.'],
  ['María Fernanda', 'Catrina', 'Actué de árbol en una obra y me aplaudieron de pie.'],
  ['Tomás', 'Zombi', 'Aprendí a nadar a los 25 años.'],
  ['Abuela Rosa', 'Reina', 'Bailé con un cantante famoso y no lo reconocí.'],
  ['Nico', 'Dinosaurio', 'Mi primer trabajo fue cuidar un loro.'],
  ['Lucía', 'Hada', 'Hablo dormida, y a veces en inglés.'],
  ['Andrés', 'Mago', 'Me perdí en un supermercado a los 17.'],
  ['Paola', 'Gata', 'Colecciono imanes de lugares donde no estuve.'],
  ['Tío Beto', 'Payaso', 'Una vez choqué un carrito de helados.'],
  ['Elena', 'Fantasma', 'Puedo recitar el abecedario al revés.'],
].map(([name, costume, fact], i) => ({ n: i + 1, name: `${name} 🤖`, costume, fact }))

export const botByName = (name) => BOTS.find((b) => b.name === name) || null

const GIFT = {
  object: ['un pato de hule gigante', 'una licuadora sin tapa', 'un calcetín con historia', 'una piñata vacía'],
  use: ['espantar a los vecinos', 'bailar cueca en la ducha', 'esconder las galletas', 'peinar al perro'],
  reaction: ['¡Justo lo que necesitaba!', '¡Mamá, ven a ver esto!', '¿Tiene cambio?', '¡Esto no entra en mi casa!'],
}
const CLUES = ['AVENTURA', 'NOCHE', 'AGUA', 'FIESTA', 'VIAJE', 'BOSQUE', 'MÚSICA', 'COCINA', 'SUSTO', 'INFANCIA']

// Qué vista pide cada juego
export const VIEWS = {
  wolf: 'wolf_my_view', gift: 'get_gift_status', impostor: 'get_impostor_status',
  persona: 'get_persona_status', costume: 'get_costume_status', pictures: 'pic_my_view',
}

/**
 * Próximo toque de un simulado: [función, argumentos] o null si no le falta nada.
 * Nunca cambia lo que ya está elegido: si alguien tocó por él, se respeta.
 * (Excepción: en Código Secreto sigue a la mayoría, para que el equipo se ponga de acuerdo.)
 * `memo` es un objeto propio de cada simulado, para decisiones que se toman una sola vez.
 */
export function decide(game, view, { rnd = Math.random, memo = {} } = {}) {
  const pick = (list) => (list?.length ? list[Math.floor(rnd() * list.length)] : null)
  return view && DECIDERS[game] ? DECIDERS[game](view, { rnd, pick, memo }) : null
}

const wolfAct = (kind, target) => ['wolf_act', { p_kind: kind, p_target: target }]

const DECIDERS = {
  wolf(v, { rnd, pick, memo }) {
    if (v.status !== 'playing' || !v.joined || v.is_narrator || v.away) return null
    if (v.phase === 'dealt') return v.card_seen ? null : ['wolf_mark_seen', undefined]
    if (!v.action) return null
    const done = v.my_choice || {}
    const alive = (v.players || []).filter((p) => p.alive && !p.away)
    const others = alive.filter((p) => p.id !== v.me)
    const x = v.extra || {}
    switch (v.action) {
      case 'wolf': {
        if (done.wolf) return null
        if (x.pack_leader) return wolfAct('wolf', x.pack_leader.id) // sigue a la manada
        const pack = (x.pack || []).map((w) => w.name)
        const t = pick(others.filter((p) => !pack.includes(p.name)))
        return t && wolfAct('wolf', t.id)
      }
      case 'witch': {
        const key = `witch-${v.night_no}`
        const w = x.witch
        if (!w || memo[key] || w.choice?.heal || w.choice?.poison) return null
        memo[key] = true
        const r = rnd()
        if (w.victim_id && r < 0.5) return wolfAct('heal', w.victim_id)
        const t = r > 0.75 && pick(others.filter((p) => p.id !== w.victim_id))
        return t ? wolfAct('poison', t.id) : null
      }
      case 'shoot':
      case 'successor': {
        const kind = (v.duties || [v.action]).find((d) => !done[d])
        const t = kind && pick(others.filter((p) => p.id !== done.shoot))
        return t ? wolfAct(kind, t.id) : null
      }
      case 'vote':
        if (done.vote) return null
        if (rnd() < 0.1) return wolfAct('vote_skip', null)
        break
      default:
        if (done[v.action]) return null
    }
    const t = pick(v.action === 'mayor' ? alive : others)
    return t && wolfAct(v.action, t.id)
  },

  gift(v, { rnd, pick }) {
    if (v.status === 'writing') {
      const t = (v.tasks || []).find((x) => !x.text)
      return t ? ['save_gift_text', { p_chain: t.chain, p_part: t.part, p_text: pick(GIFT[t.part]) }] : null
    }
    if (v.status !== 'voting' || v.my_votes?.length) return null
    const options = (v.phrases || []).filter((p) => !p.mine).map((p) => p.id).sort(() => rnd() - 0.5)
    return options.length ? ['vote_gift', { p_chains: options.slice(0, v.max_votes ?? 1) }] : null
  },

  impostor(v, { pick }) {
    if (v.status !== 'playing' || !v.participant || !v.alive || v.vote?.status !== 'open' || v.vote.my_vote) return null
    const t = pick((v.players || []).filter((p) => p.alive && !p.away && p.id !== v.my_id))
    return t ? ['vote_impostor', { p_target: t.id }] : null
  },

  persona(v, { pick }) {
    const r = v.round
    if (r?.status !== 'voting' || r.is_owner || r.my_vote || new Date(r.ends_at) <= new Date(v.now)) return null
    const t = pick(v.candidates)
    return t ? ['vote_persona', { p_guess: t.id }] : null
  },

  costume(v, { rnd }) {
    if (v.status !== 'open' || !v.can_vote || v.ranking || !v.candidates?.length) return null
    return ['save_costume_ballot', { p_ranking: v.candidates.map((c) => c.id).sort(() => rnd() - 0.5).slice(0, 3) }]
  },

  pictures(data, { rnd, pick }) {
    const { view: v, me } = data
    if (v?.status !== 'playing' || !me || me.away || me.team !== v.turn) return null
    if (me.boss) {
      if (v.phase === 'ready') return ['pic_begin', undefined]
      if (v.phase !== 'clue') return null
      return ['pic_give_clue', { p_word: pick(CLUES), p_count: Math.min(v.left[me.team], rnd() < 0.5 ? 1 : 2) }]
    }
    if (v.phase !== 'guess' || me.spectator) return null
    const vote = (pos) => (me.vote === pos ? null : ['pic_vote', { p_pos: pos, p_turn_no: v.turn_no }])
    const options = v.selection.map((s) => ({ pos: s.pos, n: s.voters.length }))
    if (v.hits > 0) options.push({ pos: 0, n: v.stop_voters.length })
    const top = [...options].sort((a, b) => b.n - a.n)[0]
    if (top?.n > 0) return vote(top.pos)
    if (v.selection.length) return vote(v.hits > 0 && rnd() < 0.3 ? 0 : pick(v.selection).pos)
    const card = pick(v.cards.filter((c) => !c.revealed))
    return card && ['pic_select', { p_pos: card.pos, p_on: true }]
  },
}
