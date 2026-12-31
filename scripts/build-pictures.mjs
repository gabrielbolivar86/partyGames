// Genera public/pictures/1.svg … 100.svg: las imágenes de "Código Secreto".
// Cada imagen junta dos dibujos en una escena rara, para que admita varias pistas.
// Dibujos: Fluent Emoji (Microsoft, licencia MIT).
//
// Solo hace falta para cambiar las imágenes (el resultado ya está en el repo):
//   npm i --no-save @iconify-json/fluent-emoji-flat && node scripts/build-pictures.mjs
//
// Si cambia la cantidad de escenas, cambiar también PICTURE_COUNT en
// src/lib/pictures.js y pic_image_count() en un script SQL nuevo.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { icons } = require('@iconify-json/fluent-emoji-flat/icons.json')

// Dónde va cada dibujo en un lienzo de 100 × 100: [centro x, centro y, tamaño, giro]
const LAYOUTS = {
  top: [[50, 65, 64, 0], [50, 23, 42, 0]], // B encima de A
  tilt: [[50, 63, 66, 0], [64, 21, 38, 16]], // B encima, ladeado
  in: [[50, 50, 92, 0], [50, 52, 40, 0]], // B dentro de A
  hold: [[42, 43, 74, 0], [73, 73, 48, 0]], // B delante, abajo a la derecha
  over: [[50, 74, 48, 0], [50, 30, 58, 0]], // B grande arriba, A chico abajo
  back: [[50, 40, 78, 0], [50, 68, 58, 0]], // A de fondo, B delante
}

const SCENES = [
  ['spouting-whale', 'umbrella', 'top'], ['cat', 'top-hat', 'top'], ['snail', 'castle', 'top'], ['octopus', 'guitar', 'hold'],
  ['elephant', 'balloon', 'over'], ['hot-beverage', 'sailboat', 'top'], ['skull', 'rose', 'hold'], ['penguin', 'sunglasses', 'top'],
  ['cactus', 'party-popper', 'hold'], ['rocket', 'banana', 'hold'], ['turtle', 'house', 'top'], ['light-bulb', 'fish', 'in'],
  ['robot', 'ice-cream', 'hold'], ['crocodile', 'toothbrush', 'top'], ['full-moon', 'cheese-wedge', 'in'], ['volcano', 'soft-ice-cream', 'top'],
  ['giraffe', 'scarf', 'hold'], ['bear', 'honey-pot', 'hold'], ['shark', 'bathtub', 'over'], ['television', 'eye', 'in'],
  ['dragon', 'fire-extinguisher', 'hold'], ['pizza', 'flying-saucer', 'over'], ['ghost', 'broom', 'hold'], ['crab', 'scissors', 'top'],
  ['snowman', 'fire', 'hold'], ['chicken', 'crown', 'tilt'], ['frog', 'telephone', 'hold'], ['piano', 'mouse', 'top'],
  ['open-book', 'deciduous-tree', 'top'], ['clown-face', 'bomb', 'hold'], ['unicorn', 'roller-skate', 'hold'], ['camel', 'snowflake', 'tilt'],
  ['pineapple', 'headphone', 'back'], ['wolf', 'full-moon', 'over'], ['sheep', 'yarn', 'hold'], ['hourglass-done', 'desert-island', 'in'],
  ['running-shoe', 'potted-plant', 'top'], ['owl', 'graduation-cap', 'top'], ['bed', 'alligator', 'top'], ['dog', 'magnifying-glass-tilted-left', 'hold'],
  ['globe-showing-americas', 'adhesive-bandage', 'in'], ['violin', 'spider', 'hold'], ['t-rex', 'birthday-cake', 'hold'], ['bee', 'flower', 'hold'],
  ['shopping-cart', 'crystal-ball', 'top'], ['kangaroo', 'boxing-glove', 'hold'], ['gorilla', 'ballet-shoes', 'hold'], ['pumpkin', 'candle', 'top'],
  ['lion', 'hair-pick', 'top'], ['door', 'sun', 'in'], ['ladder', 'crescent-moon', 'over'], ['egg', 'high-voltage', 'in'],
  ['fishing-pole', 'high-heeled-shoe', 'hold'], ['parrot', 'trumpet', 'hold'], ['sofa', 'mountain', 'top'], ['bus', 'sleeping-face', 'top'],
  ['telescope', 'doughnut', 'hold'], ['horse', 'wheel', 'hold'], ['santa-claus', 'palm-tree', 'hold'], ['monkey', 'laptop', 'hold'],
  ['heart-suit', 'key', 'in'], ['hamburger', 'magic-wand', 'hold'], ['swan', 'necktie', 'hold'], ['zebra', 'traffic-light', 'hold'],
  ['trophy', 'sushi', 'top'], ['compass', 'pig', 'in'], ['jellyfish', 'parachute', 'over'], ['tent', 'saxophone', 'top'],
  ['brain', 'gear', 'in'], ['hot-dog', 'medal', 'hold'], ['suitcase', 'rainbow', 'top'], ['bat', 'candy', 'hold'],
  ['drum', 'bone', 'top'], ['helicopter', 'cow', 'over'], ['envelope', 'dove', 'top'], ['mushroom', 'door', 'in'],
  ['anchor', 'cloud', 'over'], ['peacock', 'camera', 'hold'], ['locked', 'cookie', 'in'], ['boot', 'cherries', 'top'],
  ['ox', 'red-heart', 'hold'], ['seal', 'motorcycle', 'hold'], ['astronaut', 'fishing-pole', 'hold'], ['money-bag', 'worm', 'top'],
  ['ferris-wheel', 'mantelpiece-clock', 'hold'], ['bread', 'hammer', 'tilt'], ['mirror', 'alien', 'in'], ['tooth', 'diamond', 'in'],
  ['toilet', 'duck', 'top'], ['strawberry', 'dagger', 'tilt'], ['bird', 'microphone', 'hold'], ['tornado', 'umbrella', 'tilt'],
  ['sandwich', 'butterfly', 'top'], ['water-pistol', 'bouquet', 'hold'], ['hedgehog', 'balloon', 'tilt'], ['chess-pawn', 'crown', 'tilt'],
  ['tractor', 'christmas-tree', 'top'], ['fox', 'grapes', 'hold'], ['old-key', 'whale', 'hold'], ['coffin', 'garlic', 'hold'],
]

// Nombres cómodos → nombre en Fluent Emoji
const ALIAS = {
  piano: 'musical-keyboard', alligator: 'crocodile', bee: 'honeybee', flower: 'sunflower', pumpkin: 'jack-o-lantern',
  sofa: 'couch-and-lamp', 'traffic-light': 'vertical-traffic-light', medal: 'sports-medal', suitcase: 'luggage',
  boot: 'hiking-boot', diamond: 'gem-stone', sheep: 'ewe',
}

const body = (name, prefix) => {
  const icon = icons[ALIAS[name] || name]
  if (!icon) throw new Error('No existe el dibujo ' + name)
  // Ids propios por capa, para que no choquen si los dos dibujos usan degradados
  return icon.body.replace(/id="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${prefix}$1"`)
}

const layer = (name, [cx, cy, size, rot], prefix) => {
  const s = size / 32
  const spin = rot ? ` rotate(${rot})` : ''
  return `<g transform="translate(${cx} ${cy})${spin} scale(${s}) translate(-16 -16)">${body(name, prefix)}</g>`
}

const out = path.resolve(process.argv[2] || 'public/pictures')
fs.mkdirSync(out, { recursive: true })
const seen = new Set()
SCENES.forEach(([a, b, layout], i) => {
  const key = [ALIAS[a] || a, ALIAS[b] || b].join('+')
  if (seen.has(key)) throw new Error('Escena repetida ' + key)
  seen.add(key)
  const [la, lb] = LAYOUTS[layout]
  fs.writeFileSync(path.join(out, `${i + 1}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${layer(a, la, 'a')}${layer(b, lb, 'b')}</svg>\n`)
})
console.log(`${SCENES.length} imágenes en ${out}`)
