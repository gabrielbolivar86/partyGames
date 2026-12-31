import { describe, it, expect } from 'vitest'
import { ROLES, roleOf, keyFromName, witchCycle, witchName, suggestDeck, analyzeDeck, phaseOf, narratorScript, nextLabel, roundStep, PHASES, friendly } from './wolfRoles'

describe('Bruja / Yatiri', () => {
  it('nombre dinámico: Bruja por defecto, Yatiri si se elige', () => {
    expect(roleOf('bruja').name).toBe('Bruja')
    expect(roleOf('bruja').emoji).toBe('🧪')
    expect(roleOf('bruja', { witchName: 'Yatiri' }).name).toBe('Yatiri')
    expect(roleOf('bruja', { witchName: 'Yatiri' }).emoji).toBe('🌿')
    expect(roleOf('bruja', { witchName: 'cualquiera' }).name).toBe('Bruja')
    expect(witchName(undefined)).toBe('Bruja')
  })

  it('el nombre de la bruja no cambia otros roles ni el objeto ROLES', () => {
    expect(roleOf('lobo', { witchName: 'Yatiri' })).toBe(ROLES.lobo)
    roleOf('bruja', { witchName: 'Yatiri' })
    expect(ROLES.bruja.name).toBe('Bruja')
  })

  it('keyFromName reconoce Bruja y Yatiri', () => {
    expect(keyFromName('Yatiri')).toBe('bruja')
    expect(keyFromName('Bruja')).toBe('bruja')
    expect(keyFromName('Lobo')).toBe('lobo')
    expect(keyFromName('Nadie')).toBeNull()
  })

  it('ciclo de 3 noches: ambas en 1, 4, 7; solo una en las otras', () => {
    expect(witchCycle(1)).toEqual({ both: true, cycleNight: 1, nextBoth: 4 })
    expect(witchCycle(2)).toEqual({ both: false, cycleNight: 2, nextBoth: 4 })
    expect(witchCycle(3)).toEqual({ both: false, cycleNight: 3, nextBoth: 4 })
    expect(witchCycle(4)).toEqual({ both: true, cycleNight: 1, nextBoth: 7 })
    expect(witchCycle(5).both).toBe(false)
    expect(witchCycle(7).both).toBe(true)
    // igual que el servidor: both = ((night_no - 1) % 3 = 0)
    for (let n = 1; n <= 12; n++) expect(witchCycle(n).both, `noche ${n}`).toBe((n - 1) % 3 === 0)
  })

  it('la fase y el guion usan el nombre elegido', () => {
    expect(phaseOf('night_witch', { witchName: 'Yatiri' }).label).toContain('Yatiri')
    expect(phaseOf('night').label).toBe('Noche')
    expect(narratorScript('night_witch', { night_no: 2, witch_name: 'Yatiri' }).say).toContain('Yatiri')
    expect(narratorScript('night_witch', { night_no: 2, witch_name: 'Yatiri' }).todo).toContain('solo una')
    expect(narratorScript('night_witch', { night_no: 4 }).todo).toContain('salvar y envenenar')
  })
})

describe('guion', () => {
  it('frase para cuando la aldea no expulsa a nadie', () => {
    expect(narratorScript('verdict', { last_result: { type: 'vote', skipped: true } }).say).toContain('no expulsar a nadie')
  })

  it('los lobos votan juntos: muere quien tenga más votos', () => {
    expect(narratorScript('night', { night_no: 1 }).todo).toContain('más votos')
    expect(ROLES.lobo.does).toContain('más votos')
  })

  it('solo manda a cambiarse de asiento si la app los acomoda', () => {
    const say = (seat_mode) => narratorScript('dealt', { config: { seat_mode } }).say
    expect(say()).toContain('siéntense')
    expect(say('real')).not.toContain('siéntense')
    expect(say('none')).not.toContain('siéntense')
  })

  it('el amanecer nombra a quienes cayeron', () => {
    const say = (deaths) => narratorScript('dawn', { last_result: { type: 'night', deaths } }).say
    expect(say([])).toContain('no cayó nadie')
    expect(say([{ name: 'Ana' }, { name: 'Leo' }])).toContain('cayeron Ana y Leo')
  })

  it('el botón de avanzar dice lo que viene (igual que wolf_advance)', () => {
    const seats = (alive) => [{ role: 'bruja', alive }]
    expect(nextLabel('night', { seats: seats(true), witch_name: 'Yatiri' })).toContain('Yatiri')
    expect(nextLabel('night', { seats: seats(false) })).toContain('amanezca')
    expect(nextLabel('dawn', { day_no: 1, config: { mayor: true }, seats: [] })).toContain('alcalde')
    expect(nextLabel('dawn', { day_no: 1, config: { mayor: false }, seats: [] })).toContain('conversar')
    expect(nextLabel('dawn', { day_no: 2, config: { mayor: true }, seats: [] })).toContain('conversar')
  })

  it('no quedan palabras viejas en los textos', () => {
    expect(JSON.stringify([PHASES, ROLES])).not.toMatch(/linch/i)
    expect(friendly('Linchado por la aldea (día 2)')).toBe('La aldea te expulsó (día 2)')
    expect(friendly('🙅 No linchar')).toBe('🙅 No expulsar a nadie')
    expect(roundStep('night_witch')).toBe(0)
    expect(roundStep('duty')).toBe(-1)
  })
})

describe('baraja sugerida', () => {
  const expected = {
    4: { lobo: 1, vidente: 1, bruja: 0, cazador: 0 },
    6: { lobo: 1, vidente: 0, bruja: 0, cazador: 1 },
    7: { lobo: 1, vidente: 1, bruja: 0, cazador: 0 },
    8: { lobo: 2, vidente: 1, bruja: 0, cazador: 1 },
    9: { lobo: 2, vidente: 1, bruja: 0, cazador: 1 },
    10: { lobo: 3, vidente: 1, bruja: 1, cazador: 1 },
    11: { lobo: 3, vidente: 1, bruja: 1, cazador: 1 },
    13: { lobo: 3, vidente: 1, bruja: 1, cazador: 1 },
    18: { lobo: 4, vidente: 1, bruja: 1, cazador: 1 },
    22: { lobo: 5, vidente: 1, bruja: 1, cazador: 1 },
  }
  for (const [n, deck] of Object.entries(expected)) {
    it(`${n} jugadores`, () => expect(suggestDeck(Number(n)).deck).toEqual(deck))
  }

  it('la sugerida nunca sale en rojo de 6 a 18 jugadores', () => {
    for (let n = 6; n <= 18; n++) expect(analyzeDeck(suggestDeck(n).deck, n).level, `${n}`).not.toBe('red')
  })

  it('analyzeDeck completa con aldeanos y usa el nombre elegido en los avisos', () => {
    const a = analyzeDeck({ lobo: 1, vidente: 1, bruja: 1, cazador: 0 }, 6, { witchName: 'Yatiri' })
    expect(a.aldeanos).toBe(3)
    expect(a.ok).toBe(true)
    expect(a.warnings.join(' ')).toContain('Yatiri')
  })
})
