// ¿Qué "aparato" es esta ventana? Normalmente el celular de la persona (SIM = null).
// En el modo de pruebas (#/owner/pruebas/<fiesta>) cada celular simulado es un marco con ?sim=<n>:
// tiene su propia sesión y su propia memoria, para que no se mezclen con las de quien prueba.
//   ?sim=1…15 → jugador simulado · ?sim=tv → la TV · ?sim=host → el anfitrión (usa la sesión real)
const raw = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sim')
export const SIM = /^(\d{1,2}|tv|host)$/.test(raw || '') ? raw : null

/** Nombre con el que este aparato guarda algo en localStorage o sessionStorage */
export const storeKey = (key, sim = SIM) => (sim ? `pg-sim-${sim}:${key}` : key)

/** Dónde se guarda la sesión de Supabase (undefined = donde siempre) */
export const authKey = (sim = SIM) => (sim && sim !== 'host' ? `pg-sim-${sim}-auth` : undefined)
