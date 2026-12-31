// Código Secreto: imágenes (public/pictures/N.svg) y textos compartidos por celular, TV y panel.
// El orden es el de SCENES en scripts/build-pictures.mjs. Si cambia la cantidad, cambiar también
// pic_image_count() en un script SQL nuevo.
export const PICTURE_NAMES = [
  'Ballena con sombrilla', 'Gato con sombrero', 'Caracol con castillo', 'Pulpo con guitarra', 'Elefante con globo',
  'Taza con velero', 'Calavera con rosa', 'Pingüino con lentes de sol', 'Cactus de fiesta', 'Cohete con banana',
  'Tortuga con casa', 'Foco con pez', 'Robot con helado', 'Cocodrilo con cepillo de dientes', 'Luna de queso',
  'Volcán de helado', 'Jirafa con bufanda', 'Oso con miel', 'Tiburón en la bañera', 'Tele con un ojo',
  'Dragón con extintor', 'Pizza y platillo volador', 'Fantasma con escoba', 'Cangrejo con tijeras', 'Muñeco de nieve con fuego',
  'Gallina con corona', 'Rana con teléfono', 'Piano con ratón', 'Libro con árbol', 'Payaso con bomba',
  'Unicornio con patín', 'Camello con copo de nieve', 'Piña con audífonos', 'Lobo y luna', 'Oveja con lana',
  'Reloj de arena con isla', 'Zapatilla con planta', 'Búho con birrete', 'Cama con cocodrilo', 'Perro con lupa',
  'Mundo con curita', 'Violín con araña', 'Dinosaurio con pastel', 'Abeja con girasol', 'Carrito con bola de cristal',
  'Canguro con guante de box', 'Gorila con zapatillas de ballet', 'Calabaza con vela', 'León con peine', 'Puerta con sol',
  'Escalera a la luna', 'Huevo con rayo', 'Caña de pescar con taco', 'Loro con trompeta', 'Sillón con montaña',
  'Bus dormido', 'Telescopio con dona', 'Caballo con rueda', 'Papá Noel con palmera', 'Mono con laptop',
  'Corazón con llave', 'Hamburguesa con varita mágica', 'Cisne con corbata', 'Cebra con semáforo', 'Trofeo con sushi',
  'Brújula con cerdo', 'Medusa con paracaídas', 'Carpa con saxofón', 'Cerebro con engranaje', 'Hot dog con medalla',
  'Maleta con arcoíris', 'Murciélago con caramelo', 'Tambor con hueso', 'Helicóptero con vaca', 'Sobre con paloma',
  'Hongo con puerta', 'Ancla con nube', 'Pavo real con cámara', 'Candado con galleta', 'Bota con cerezas',
  'Buey con corazón', 'Foca con moto', 'Astronauta con caña de pescar', 'Bolsa de dinero con gusano', 'Rueda de la fortuna con reloj',
  'Pan con martillo', 'Espejo con extraterrestre', 'Diente con diamante', 'Inodoro con pato', 'Fresa con daga',
  'Pájaro con micrófono', 'Tornado con sombrilla', 'Sándwich con mariposa', 'Pistola de agua con ramo', 'Erizo con globo',
  'Peón con corona', 'Tractor con árbol de Navidad', 'Zorro con uvas', 'Llave con ballena', 'Ataúd con ajo',
]
export const PICTURE_COUNT = PICTURE_NAMES.length
export const pictureName = (n) => PICTURE_NAMES[n - 1] || `Imagen ${n}`
export const pictureSrc = (n) => `${import.meta.env.BASE_URL}pictures/${n}.svg`

export const TEAMS = { r: 'Rojo', b: 'Azul' }
export const OWNERS = { r: 'Rojo', b: 'Azul', n: 'Neutral', k: 'Asesino' }
export const otherTeam = (t) => (t === 'r' ? 'b' : 'r')

export const fmtClock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const owedText = (team, n) => `A ${team} le ${n === 1 ? 'queda 1 pendiente' : `quedan ${n} pendientes`}.`

// Cartel de lo último que pasó: { tone, title, text } (tone: r | b | n | k | q)
export function eventText(ev) {
  if (!ev) return null
  const me = TEAMS[ev.team]
  const next = TEAMS[otherTeam(ev.team)]
  const owed = ev.owed > 0 ? ` ${owedText(me, ev.owed)}` : ''
  switch (ev.type) {
    case 'start': return { tone: ev.team, title: `¡Empieza ${me}!`, text: `Salió al azar. ${me} busca 8 imágenes y ${next} busca 7.` }
    case 'clue': return { tone: 'q', title: '¡A buscar!', text: 'Toquen las imágenes en su celular y agréguenlas a la selección. Aparecerán aquí.' }
    case 'hit': {
      const plus = ev.plus > 0 ? `+${ev.plus} segundos. ` : ''
      const rest = ev.bonus
        ? `${ev.count === ev.hits ? '¡Completaron la pista! ' : ''}Busquen ${ev.owed === 1 ? 'la pendiente' : `las ${ev.owed} pendientes`}: ya no suman tiempo.`
        : `Llevan ${ev.hits} de ${ev.count}.`
      return { tone: ev.team, title: `¡Era de ${me}!`, text: plus + rest }
    }
    case 'done': return { tone: ev.team, title: '¡Turno perfecto!', text: `${me} encontró todo lo que buscaba. Le toca a ${next}.` }
    case 'miss': return ev.owner === 'n'
      ? { tone: 'n', title: 'Era neutral', text: `Le toca a ${next}.${owed}` }
      : { tone: ev.owner, title: `¡Era de ${OWNERS[ev.owner]}!`, text: `Cuenta para ${OWNERS[ev.owner]}, y ahora le toca.${owed}` }
    case 'time': return { tone: 'q', title: 'Se acabó el tiempo', text: `Le toca a ${next}.${owed}` }
    case 'stop': return { tone: 'q', title: `${me} terminó su turno`, text: `Le toca a ${next}.${owed}` }
    case 'killer': return { tone: 'k', title: '¡Era el asesino!', text: `${me} pierde al instante.` }
    case 'win': return { tone: ev.owner, title: '¡Era la última!', text: `${OWNERS[ev.owner]} encontró todas sus imágenes.` }
    default: return null
  }
}

// "Votan 4: todos de acuerdo" · "Votan 5: alcanza con 3"
export function needText(need, voters) {
  if (!voters) return 'Nadie puede votar ahora'
  if (voters === 1) return 'Decide una persona'
  return need >= voters ? `Votan ${voters}: todos de acuerdo` : `Votan ${voters}: alcanza con ${need}`
}
