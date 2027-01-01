import { colors, lights, oval, rect, stamp, type Brush } from './art'
import { playerPennant } from './townFlags'

// Offsets in the single civilian sheet. Every tile is 24 px square,
// with ground at (12,19). The wheel tracks rotate about the tile centre.
export const tile = {
  log: 0,
  fruit: 2,
  smoke: 4,
  glint: 5,
  retreat: 6,
  return: 8,
  neutral: 10,
  owned: 11,
  disputed: 13,
  tracks: 14,
  sign: 15,
  cart: 16,
  trail: 18,
  open: 20,
  shut: 21,
  lane: 22,
  rail: 23,
  rune: 24,
  bone: 25,
  captain: 26,
  shared: 28,
  count: 29,
} as const
const ink = '#533b33',
  brown = '#945333',
  beam = '#dc8b49',
  straw = '#ffe28e',
  white = '#fff7d6'
const shadow = '#34574264'
const slate = '#73646a'

function boundary(g: Brush, index: number) {
  oval(g, shadow, -1, 0, 8, 3)
  rect(g, ink, -6, -17, 3, 18)
  rect(g, beam, -5, -16, 1, 15)
  rect(g, ink, -7, -18, 5, 3)
  rect(g, straw, -6, -18, 3, 2)
  if (index >= tile.captain) {
    playerPennant(g, -3, -16, index === tile.captain + 1 ? 1 : 0, 14, 9, 0, index === tile.shared)
  } else {
    boundaryCloth(g, index - tile.owned)
  }
  rect(g, ink, -8, -4, 7, 6)
  rect(g, slate, -7, -4, 5, 5)
  rect(g, '#dfbd90', -7, -4, 5, 1)
  rect(g, '#9a836c', -7, -2, 3, 2)
  for (const x of [-9, 0, 3]) rect(g, '#7e963e', x, -2, 2, 3)
}
function boundaryCloth(g: Brush, seat: number) {
  const cloth = seat < 0 ? '#d8b87b' : colors[seat]
  const trim = seat < 0 ? white : lights[seat]
  for (let y = 0; y < 9; y++) {
    // A plain cloth for an unclaimed road, a taper for Blue, a fork
    // and twin trim for Red. The silhouette also works in greyscale.
    const n = Math.abs(y - 4)
    const w = seat < 0 ? 8 : seat === 0 ? 14 - n : 10 + n
    rect(g, ink, -3, y - 16, w, 2)
    rect(g, y === 0 ? trim : cloth, -3, y - 16, w - 1, 1)
  }
  if (seat === 0) {
    rect(g, white, 0, -13, 4, 2)
    rect(g, white, 1, -14, 2, 4)
  } else if (seat === 1) {
    for (const x of [-1, 2]) rect(g, white, x, -14, 1, 5)
  }
}
function lead(g: Brush) {
  oval(g, shadow, 0, 0, 11, 3)
  rect(g, ink, -4, -18, 3, 20)
  rect(g, beam, -3, -17, 1, 16)
  rect(g, straw, -4, -18, 3, 2)
  for (let y = 0; y < 8; y++) {
    const w = 13 - Math.min(y, 7 - y)
    rect(g, ink, -1, -17 + y, w, 2)
    rect(g, y < 2 ? straw : '#f29328', -1, -17 + y, w - 1, 1)
  }
  rect(g, '#803b2f', 1, -15, 5, 3)
  rect(g, white, 2, -15, 3, 2)
  for (const x of [1, 5]) rect(g, ink, x, -12, 1, 1)
  oval(g, ink, 3, -4, 6, 6)
  oval(g, beam, 3, -4, 5, 5)
  oval(g, '#825038', 3, -4, 4, 4)
  rect(g, straw, -1, -5, 9, 2)
  rect(g, straw, 2, -8, 2, 9)
  rect(g, ink, 2, -5, 3, 3)
  oval(g, ink, -7, 0, 5, 2)
  stamp(g, ['...f..', '..ff.f', '.fyff.', 'fywyff', 'fyyff.'], -10, -5, {
    f: '#e76033',
    y: '#ffa42b',
    w: straw,
  })
}
function cart(g: Brush, seat: number) {
  oval(g, shadow, -1, 0, 11, 3)
  stamp(
    g,
    [
      '.....kkkkkkkkk......',
      '...kkwwwwwwwwwk.....',
      '..kwwwwwhhhhhhkk....',
      '.kwwwwwbhhhhbbbk....',
      '.kwwwwbhhhhbbbbk.kk.',
      'khhhhbrrrrrrrrbkklk.',
      'kkkkkkkkkkkkkkkklk..',
      '.kcclccclcclcckbbkk.',
      '.kbbbbbbbbbbbbrbrelk',
      '.kkkbbbkkkkbbkkk....',
      '..krhrk....krhrk....',
      '..khkhk....khkhk....',
      '..krhrk....krhrk....',
      '...kkk......kkk.....',
    ],
    -10,
    -13,
    { k: ink, b: brown, r: beam, h: straw, w: white, l: lights[seat], c: colors[seat], e: '#ffa634' },
  )
  rect(g, ink, -9, -18, 1, 12)
  rect(g, colors[seat], -8, -18, 7, 4)
  rect(g, lights[seat], -8, -18, 7, 1)
  rect(g, white, -6, -17, 2, 2)
}
function booth(g: Brush, open: boolean) {
  oval(g, shadow, 0, 1, 11, 3)
  stamp(
    g,
    [
      '.....kkkkkkkkkkk....',
      '....khhhhhhhhhhbk...',
      '...kbbbbbbeeeeeebk..',
      '..khhhhheeeeeeeeebk.',
      '.kbbbbbeeeeeeeeeeebk',
      'kkkkkkkkkkkkkkkkkkkk',
      '..kheeeeeebbbbbbbk..',
      '..khkbbbbbbbbbbkrk..',
      '..khkbbbbbbbbbbkrk..',
      '..khkbbbbbbbbbbkrk..',
      '..khkbbbbbbbbbbkrk..',
      '.kkkkkkkkkkkkkkkkkk.',
      '.khhhhhhhhhhhhheebk.',
      '.keeeeeeeeeeeebbbbk.',
      '.kkkkkkkkkkkkkkkkkk.',
    ],
    -10,
    -14,
    { k: ink, h: straw, b: brown, e: beam, r: '#ba7240' },
  )
  if (open) {
    for (const x of [-3, 2]) {
      rect(g, ink, x - 1, -7, 5, 4)
      rect(g, '#ffc156', x, -7, 3, 3)
      rect(g, white, x, -7, 2, 2)
    }
    oval(g, '#ffdb7955', 0, -6, 8, 5)
  } else {
    rect(g, ink, -5, -7, 10, 4)
    for (let x = -4; x <= 3; x += 2) rect(g, brown, x, -7, 1, 3)
  }
}

// Ground tiles run left to right, centred on the wheel axle at y = -7.
function tradeTile(g: Brush, i: number) {
  if (i === tile.rail) {
    for (let x = -10; x < 12; x += 6) {
      rect(g, ink, x, -16, 3, 18)
      rect(g, beam, x, -16, 2, 17)
    }
    for (const y of [-14, -3]) {
      rect(g, '#343144', -12, y, 24, 3)
      rect(g, '#bcc9df', -12, y, 24, 1)
      rect(g, white, -8, y, 6, 1)
    }
  } else if (i === tile.rune) {
    rect(g, '#6328b188', -12, -14, 24, 14)
    for (const y of [-14, -1]) rect(g, '#83faff', -12, y, 24, 1)
    rect(g, '#b7ffff', -12, -8, 24, 2)
    for (let x = -7; x <= 7; x++) {
      const r = 7 - Math.abs(x)
      rect(g, '#692aa7', x, -8 - r, 1, 2 + 2 * r)
      rect(g, '#74ffff', x, -8 - r, 1, 2)
      rect(g, '#74ffff', x, -7 + r, 1, 2)
    }
    rect(g, white, -1, -10, 3, 5)
  } else {
    for (const y of [-15, -2]) {
      rect(g, '#8d3124', -12, y, 24, 3)
      rect(g, '#ef602a', -12, y, 24, 1)
      for (const x of [-10, 2]) {
        rect(g, ink, x, y - 1, 9, 5)
        rect(g, straw, x + 1, y, 7, 2)
        for (const dx of [1, 6]) rect(g, white, x + dx, y - 1, 2, 4)
      }
    }
    for (let j = 0; j < 3; j++) rect(g, '#982d24', j * 4 - 6, -9 + j, 3, 3)
  }
}

export function wayfinding(g: Brush, side: number) {
  for (let i: number = tile.neutral; i < tile.count; i++) {
    g.save()
    g.translate(i * side + 12, 19)
    if (i < tile.disputed || i >= tile.captain) boundary(g, i)
    else if (i === tile.disputed) {
      for (let j = 0; j < 10; j++) {
        rect(g, ink, j - 9, -6, 1, 5)
        rect(g, j % 4 < 2 ? white : slate, j - 9, -5, 1, 3)
      }
    } else if (i === tile.tracks) {
      for (const y of [-12, -3]) {
        rect(g, '#915938', -10, y, 10, 2)
        rect(g, '#ad743e', 1, y, y === -12 ? 6 : 9, 2)
        rect(g, '#ffec9c', -9, y + 2, 8, 1)
        rect(g, '#d7a054', -6, y, 4, 1)
      }
      for (const dx of [-7, 3]) {
        rect(g, '#af7548', dx, -8, 3, 2)
        rect(g, '#c88f4e', dx + 3, -6, 3, 1)
      }
    } else if (i === tile.sign) lead(g)
    else if (i < tile.trail) cart(g, i - tile.cart)
    else if (i < tile.open) {
      for (const y of [-11, -4]) {
        rect(g, '#906736', -5, y, 9, 3)
        rect(g, lights[i - tile.trail], -5, y, 9, 2)
        rect(g, white, -4, y, 4, 1)
      }
    } else if (i === tile.lane) {
      for (let j = 0; j < 12; j++) {
        const x = -12 + j * 2,
          y = j % 4 === 0 ? -11 : -12
        rect(g, '#c9ae5e', x, y, 2, 10)
        rect(g, '#deb974', x, y + 1, 2, 8)
        if (j % 3) rect(g, '#eecb84', x, y + (j % 5) + 2, 2, 2)
      }
    } else if (i === tile.open || i === tile.shut) booth(g, i === tile.open)
    else tradeTile(g, i)
    g.restore()
  }
}
