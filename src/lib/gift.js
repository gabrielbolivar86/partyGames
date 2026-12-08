// Ayudas de El Regalo (sin dependencias, para poder probarlas)

// Fórmulas que se quitan al inicio de la respuesta a "sirve para…" (la frase ya dice "que sirve para").
// Solo palabras completas: "paraguas" no se toca. Misma regla que gift_clean_use() en el servidor.
const USE_PREFIX = /^[\s\p{P}¿¡…-]*(?:(?:que\s+)?sirve\s+para|es\s+para|para)(?![\p{L}\p{N}_])[\s\p{P}¿¡…-]*/iu

/** Quita "para", "sirve para", "es para" o "que sirve para" del inicio y recorta espacios. */
export function cleanUseText(text) {
  return String(text ?? '').trim().replace(USE_PREFIX, '').trim()
}
