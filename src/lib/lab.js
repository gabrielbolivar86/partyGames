import { supabase, makeClient, ensureSession, errorMessage } from './supabase'
import { authKey } from './device'
import { VIEWS, decide } from './bots'

// Modo de pruebas: sesiones de los simulados y su bucle de juego.

const clients = new Map()
const clientOf = (n) => {
  if (!clients.has(n)) clients.set(n, makeClient(authKey(String(n))))
  return clients.get(n)
}

export async function call(client, fn, args) {
  const { data, error } = await client.rpc(fn, args)
  if (error) throw new Error(errorMessage(error))
  return data
}

export function randomText(length) {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => abc[b % abc.length]).join('')
}

/** Quien abre la página pasa a ser anfitrión de la fiesta de prueba. */
export async function becomeHost(slug) {
  const err = await ensureSession()
  if (err) throw new Error(err)
  const parties = await call(supabase, 'owner_list_parties') // falla si no es el dueño
  if (!parties.some((p) => p.slug === slug)) throw new Error('Esta fiesta de prueba ya no existe.')
  const me = await call(supabase, 'my_status')
  if (me.status === 'approved' && me.player?.is_admin) return
  const password = randomText(12)
  await call(supabase, 'owner_set_password', { p_slug: slug, p_password: password })
  await call(supabase, 'host_login', { p_password: password, p_name: 'Anfitrión' })
}

/**
 * Entra un simulado, igual que una persona: sesión propia, registro y aprobación del anfitrión.
 * `exists`: ya tiene perfil (se abrió en otro aparato) y solo se vincula este.
 */
export async function joinBot(bot, exists) {
  const client = clientOf(bot.n)
  const err = await ensureSession(client)
  if (err) throw new Error(err)
  let st = await call(client, 'my_status')
  if (st.status === 'none') {
    st = exists
      ? await call(client, 'request_link', { p_player_id: exists.player_id })
      : await call(client, 'register_player', {
        p_name: bot.name, p_nickname: '', p_has_costume: true, p_costume: bot.costume, p_fun_fact: bot.fact, p_fun_fact_opt_in: true,
      })
  }
  if (st.status === 'pending') await call(supabase, 'admin_resolve_device', { p_device_id: st.device_id, p_approve: true })
  return { ...bot, id: st.player.id }
}

/**
 * Bucle de un simulado: cada pocos segundos mira qué le toca y, si juega solo, lo hace.
 * onTurn(bool) avisa si le falta hacer algo. Devuelve la función que lo detiene.
 */
export function runBot(bot, { isAuto, onTurn }) {
  const client = clientOf(bot.n)
  const memo = {}
  let stopped = false
  let timer = null

  async function step() {
    const mine = await call(client, 'get_my_games')
    if (stopped) return
    const live = (mine.games || []).filter((g) => g.live)
    onTurn(!mine.away && live.some((g) => g.attention))
    if (mine.away) return
    for (const g of live) {
      if (g.id === 'pictures') await call(client, 'pic_tick') // "sigo aquí", aunque su pantalla no esté abierta
      if (!VIEWS[g.id] || !isAuto()) continue
      const view = await call(client, VIEWS[g.id])
      const move = decide(g.id, g.id === 'impostor' ? { ...view, my_id: bot.id } : view, { memo })
      if (move && !stopped && isAuto()) await call(client, ...move)
    }
  }
  async function loop() {
    // Un choque con otro toque (la fase cambió justo antes) se arregla solo en la vuelta siguiente
    try { await step() } catch (e) { console.debug('[pruebas]', bot.name, e.message) }
    if (!stopped) timer = setTimeout(loop, 1800 + Math.random() * 2700)
  }
  timer = setTimeout(loop, Math.random() * 2500)
  return () => { stopped = true; clearTimeout(timer) }
}
