import { describe, it, expect } from 'vitest'
import { cleanUseText } from './gift'

describe('cleanUseText', () => {
  it('quita "para" al inicio', () => {
    expect(cleanUseText('Para espantar')).toBe('espantar')
    expect(cleanUseText('para espantar a los vecinos')).toBe('espantar a los vecinos')
  })

  it('quita "sirve para", "es para" y "que sirve para"', () => {
    expect(cleanUseText('  sirve para nada')).toBe('nada')
    expect(cleanUseText('Es para bailar')).toBe('bailar')
    expect(cleanUseText('Que sirve para   cantar ')).toBe('cantar')
    expect(cleanUseText('QUE  SIRVE PARA dormir')).toBe('dormir')
  })

  it('ignora signos y espacios al inicio', () => {
    expect(cleanUseText('¿Para espantar?')).toBe('espantar?')
    expect(cleanUseText('- para comer')).toBe('comer')
    expect(cleanUseText('…para, bailar')).toBe('bailar')
  })

  it('solo quita la palabra completa', () => {
    expect(cleanUseText('paraguas gigante')).toBe('paraguas gigante')
    expect(cleanUseText('paraíso fiscal')).toBe('paraíso fiscal')
    expect(cleanUseText('espantar para siempre')).toBe('espantar para siempre')
  })

  it('"para" solo queda vacío', () => {
    expect(cleanUseText('para')).toBe('')
    expect(cleanUseText('  Para  ')).toBe('')
    expect(cleanUseText('')).toBe('')
    expect(cleanUseText(null)).toBe('')
  })
})
