import { describe, it, expect } from 'vitest'
import { BOTS, MAX_BOTS, decide, isTestParty } from './bots'

const first = () => 0
const wolf = (extra) => ({
  status: 'playing', joined: true, me: 'a', phase: 'night', night_no: 1, my_choice: null, extra: {},
  players: [['a', 'Ana'], ['b', 'Beto'], ['c', 'Caro']].map(([id, name]) => ({ id, name, alive: true })), ...extra,
})
const pic = (view, me) => ({
  me: { team: 'r', boss: false, vote: null, ...me },
  view: { status: 'playing', turn: 'r', turn_no: 4, phase: 'guess', hits: 0, left: { r: 1, b: 5 }, selection: [], stop_voters: [], cards: [{ pos: 1, revealed: true }, { pos: 2 }], ...view },
})

describe('jugadores simulados', () => {
  it('nombres únicos y solo se abren fiestas de prueba', () => {
    expect(new Set(BOTS.map((b) => b.name)).size).toBe(MAX_BOTS)
    expect(isTestParty('prueba-abc')).toBe(true)
    expect(isTestParty('halloween-2026')).toBe(false)
  })

  it('no cambian una elección ya hecha', () => {
    expect(decide('wolf', wolf({ action: 'suspect', my_choice: { suspect: 'b' } }))).toBeNull()
    expect(decide('wolf', wolf({ phase: 'vote', action: 'vote', my_choice: { vote: 'skip' } }))).toBeNull()
    expect(decide('gift', { status: 'voting', my_votes: ['x'], phrases: [{ id: 'y' }] })).toBeNull()
  })

  it('lobo: sigue a la manada y nunca ataca a otro lobo', () => {
    const pack = [{ name: 'Beto' }]
    expect(decide('wolf', wolf({ action: 'wolf', extra: { pack } }), { rnd: first })[1].p_target).toBe('c')
    expect(decide('wolf', wolf({ action: 'wolf', extra: { pack, pack_leader: { id: 'c' } } }))[1].p_target).toBe('c')
  })

  it('bruja: decide una sola vez por noche', () => {
    const memo = {}
    const v = wolf({ phase: 'night_witch', action: 'witch', extra: { witch: { victim_id: 'b', choice: {} } } })
    expect(decide('wolf', v, { rnd: first, memo })[1]).toEqual({ p_kind: 'heal', p_target: 'b' })
    expect(decide('wolf', v, { rnd: first, memo })).toBeNull()
  })

  it('cazador y alcalde: cumple los dos deberes y no elige sucesor a quien disparó', () => {
    const v = wolf({ phase: 'duty', action: 'successor', duties: ['shoot', 'successor'], my_choice: { shoot: 'b' } })
    expect(decide('wolf', v, { rnd: first })[1]).toEqual({ p_kind: 'successor', p_target: 'c' })
  })

  it('Código Secreto: solo juega el equipo del turno y apoya lo más votado', () => {
    expect(decide('pictures', pic({ turn: 'b' }))).toBeNull()
    expect(decide('pictures', pic(), { rnd: first })).toEqual(['pic_select', { p_pos: 2, p_on: true }])
    const selection = [{ pos: 2, voters: [] }, { pos: 5, voters: ['Ana'] }]
    expect(decide('pictures', pic({ selection }))).toEqual(['pic_vote', { p_pos: 5, p_turn_no: 4 }])
    expect(decide('pictures', pic({ selection }, { vote: 5 }))).toBeNull()
    expect(decide('pictures', pic({ phase: 'clue' }, { boss: true }))[1].p_count).toBe(1)
  })
})
