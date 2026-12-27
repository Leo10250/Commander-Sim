import { TYPES } from '../game/content'
import type { Fighter } from '../game/model'
import type { Skill } from '../game/skillRules'
import { sigil, type Sigil } from './icons'
import { shove } from './combatCard'

// Same 16px grid, dark keyline and gold highlights as the core controls.
// Each layer is one path so swapping weapons stays cheap in a crowd.
const symbols = {
  shove: [
    ['#080e28', 'M1 2h6v2h3V2h2v2h2v2h2v4h-2v2h-2v2h-2v-2H7v2H1Z'],
    ['#8be8ff', 'M2 4h2v8H2ZM5 3h2v10H5Z'],
    ['#ffbb48', 'M8 6h3V4h1v2h2v1h1v2h-1v1h-2v2h-1v-2H8Z'],
    ['#fffbe1', 'M5 3h1v9H5ZM8 7h6v1H8Z'],
  ],
  thrust: [
    ['#080e28', 'M1 11h2V9h2V7h2V5h2V3h3V2h3v4h-1v2h-3v2H9v2H7v2H5v1H1Z'],
    ['#b56b3b', 'M2 12h2v-2h2V8h2v2H7v2H5v2H2Z'],
    ['#a0dcfd', 'M6 8h2V6h2V4h2V3h2v3h-2v1h-2v2H8v1H7Z'],
    ['#fffce8', 'M7 7h2V5h2V4h2v1h-1v1h-2v2H7Z'],
    ['#ffbc45', 'M5 8h2v1h1v2H6v-1H5Z'],
  ],
  fire: [
    ['#080e28', 'M1 6h3V4h5v1h4v5H8v3H5v-2H4v1H1Z'],
    ['#adbfda', 'M3 6h9v3H7v3H6v-3H3Z'],
    ['#fffce8', 'M5 5h3v1H5ZM3 6h9v1H3Z'],
    ['#da883b', 'M2 7h4v2H4v1H3v1H2Z'],
    ['#ffa13e', 'M11 5h2V3h2v3h-1v1h2v1h-2v1h1v2h-2v-1h-1V9h-1Z'],
    ['#fffb97', 'M11 6h2v1h1v1h-3Z'],
  ],
  magic: [
    ['#080e28', 'M5 1h5v2h3v2h2v6h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2Z'],
    ['#8769ed', 'M5 3h6v2h2v6h-2v2H5v-2H3V5h2Z'],
    ['#d5a5ff', 'M6 2h3v2H6ZM4 4h2v2H4ZM2 6h2v4H2Zm9 4h2v2h-2Zm-4 2h4v2H7Z'],
    ['#fff0a6', 'M7 4h2v2h1v1h2v2h-2v1H9v2H7v-2H6V9H4V7h2V6h1Z'],
    ['#fffef6', 'M7 7h2v2H7ZM13 2h2v2h-2ZM1 12h2v2H1Z'],
  ],
  lob: [
    ['#080e28', 'M1 10h7v5H1ZM9 2h5v1h1v5h-1v1H9V8H8V3h1Z'],
    ['#697693', 'M10 3h3v1h1v3h-1v1h-3V7H9V4h1Z'],
    ['#c8f3ff', 'M10 3h3v1h-2v1h-1v1H9V4h1Z'],
    ['#ffcc62', 'M1 11h3V9h2v2H5v2H1ZM3 6h2v2H3ZM5 4h2v2H5ZM14 9h1v2h-1ZM12 13h4v1h-4Z'],
    ['#ff8b42', 'M1 13h4v1H1ZM10 14h6v1h-6Z'],
  ],
  treat: [
    ['#07332e', 'M5 1h6v4h4v6h-4v4H5v-4H1V5h4Z'],
    ['#69f0bb', 'M6 2h4v4h4v4h-4v4H6v-4H2V6h4Z'],
    ['#f9fff4', 'M6 2h3v4H6ZM2 6h11v2H8v5H6V8H2Z'],
    ['#ffe68b', 'M12 2h1V1h1v1h1v1h-1v1h-1V3h-1ZM2 13h2v2H2Z'],
  ],
  breach: [
    ['#080e28', 'M1 6h8V3h6v12H9v-4H1Z'],
    ['#829dbd', 'M10 3h2v3h-2Zm3 0h2v3h-2Zm-2 4h4v2h-4Zm2 3h2v2h-2Zm-3 3h5v2h-5Z'],
    ['#d28443', 'M1 7h8v3H1Z'],
    ['#ffcb56', 'M7 6h2v5H7ZM1 7h5v1H1ZM6 3h1v1h1v1H6Zm3 9h2v1h-1v1H9Z'],
    ['#fffde0', 'M9 6h2v1h1v2h-1v2H9ZM4 11h1v2H3v-1h1Z'],
  ],
  slam: [
    ['#080e28', 'M3 3h9v1h2v6h-2v1H4v-1H2V5h1Z'],
    ['#bb7047', 'M4 4h8v1h1v4h-2v1H5V9H3V6h1Z'],
    ['#ffce81', 'M4 4h2v3H4Zm3 0h2v3H7Zm3 0h2v3h-2ZM5 8h6v1H5Z'],
    ['#ff913d', 'M1 12h3v1h8v-1h3v2h-3v1H4v-1H1Z'],
    ['#fff09c', 'M2 10h2v2H2Zm10 0h2v2h-2Zm-7 2h6v1H5Z'],
  ],
} as const

type Glyph = Sigil | keyof typeof symbols
export function combatIcon(id: Skill, h: Fighter): Glyph {
  if (id === 'bash' && shove(h)) return 'shove'
  if (id !== 'attack') return id
  if (!h.back || !h.kind) return h.weapon === 'bow' ? 'shot' : 'attack'
  const k = h.kind
  switch (TYPES[k].attack) {
    case 'melee':
      return k === 'pike' ? 'thrust' : 'attack'
    case 'arrow':
      return k === 'thrower' ? 'thrust' : 'shot'
    case 'shot':
      return k === 'tempest' || k === 'mage' || k === 'spitter' ? 'magic' : 'fire'
    case 'ram':
      return 'breach'
    case 'shell':
      return 'lob'
    case 'heal':
      return 'treat'
    case 'charge':
      return 'rush'
    case 'spell':
    case 'beam':
      return 'magic'
    case 'slam':
    case 'dive':
      return 'slam'
  }
}

export function combatArt(glyph: Glyph) {
  if (!(glyph in symbols)) return sigil(glyph as Sigil)
  const layers = symbols[glyph as keyof typeof symbols]
  return (
    '<svg class="sigil" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">' +
    layers.map(([color, d]) => '<path fill="' + color + '" d="' + d + '"/>').join('') +
    '</svg>'
  )
}
