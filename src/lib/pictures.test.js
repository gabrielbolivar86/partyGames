import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { PICTURE_COUNT, PICTURE_NAMES, eventText, needText, fmtClock } from './pictures'

const root = path.resolve(__dirname, '../..')

describe('imágenes de Código Secreto', () => {
  it('hay un archivo por nombre y el SQL sortea esa misma cantidad', () => {
    const files = fs.readdirSync(path.join(root, 'public/pictures')).filter((f) => f.endsWith('.svg'))
    expect(files).toHaveLength(PICTURE_COUNT)
    for (let i = 1; i <= PICTURE_COUNT; i++) expect(files, i).toContain(`${i}.svg`)
    const sql = fs.readFileSync(path.join(root, 'supabase/19_codigo_secreto.sql'), 'utf8')
    expect(Number(sql.match(/pic_image_count\(\)[\s\S]*?select (\d+)/)[1])).toBe(PICTURE_COUNT)
  })
  it('sin nombres repetidos', () => expect(new Set(PICTURE_NAMES).size).toBe(PICTURE_COUNT))
})

describe('textos', () => {
  it('acierto con tiempo extra', () => {
    expect(eventText({ type: 'hit', team: 'r', owner: 'r', plus: 10, hits: 1, count: 3, owed: 0 }).text).toBe('+10 segundos. Llevan 1 de 3.')
  })
  it('pista completa con pendientes', () => {
    const t = eventText({ type: 'hit', team: 'r', plus: 10, hits: 2, count: 2, owed: 1, bonus: true }).text
    expect(t).toContain('Busquen la pendiente')
  })
  it('la imagen del rival cuenta para el rival', () => {
    expect(eventText({ type: 'miss', team: 'r', owner: 'b', owed: 2 })).toMatchObject({ tone: 'b', title: '¡Era de Azul!' })
  })
  it('votos', () => {
    expect(needText(4, 4)).toBe('Votan 4: todos de acuerdo')
    expect(needText(3, 5)).toBe('Votan 5: alcanza con 3')
    expect(fmtClock(65)).toBe('1:05')
  })
})
