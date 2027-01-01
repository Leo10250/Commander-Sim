import { Rectangle, Texture } from 'pixi.js'
import type { Side } from '../game/model'
import { buildingTrim } from './townFlags'
import { canvas, oval, rect, stamp, random, type Brush } from './art'
import { shaft } from './frontierPeople'
import { npcFrame, type NpcPalette } from './npcArt'

const ink = '#241d32', bone = '#fff6ce', amber = '#ffc74c'

function gate(owner: Side | 'shared') {
  const trim = buildingTrim(0, owner === 'shared' ? 0 : owner, owner === 'shared')
  const g = canvas(144, 116)
  g.translate(72, 87)
  const rand = random(9081)
  oval(g, '#26193351', 0, 1, 61, 19)
  oval(g, '#71664d', 0, -1, 57, 17)
  oval(g, '#ada081', 0, -4, 52, 14)
  for (let i = 0; i < 73; i++)
    rect(g, rand() > .5 ? '#7d795d' : '#d2c08e', rand() * 80 - 40, rand() * 17 - 11, 5, 2)
  // Broken portcullis. A few rusted teeth are still caught in the arch.
  for (let i = 0; i < 7; i++) {
    if (i === 4) continue
    const x = -16 + i * 5, h = [26, 23, 20, 15, 0, 17, 22][i]
    rect(g, ink, x, -46, 4, h)
    rect(g, '#925238', x + 1, -46, 2, h - 2)
    rect(g, ink, x + 1, -46 + h, 2, 2)
  }
  rect(g, ink, -17, -38, 35, 6)
  rect(g, '#815440', -17, -37, 35, 3)
  for (let i = -15; i < 18; i += 5) rect(g, '#d69250', i, -37, 2, 2)
  const block = (x: number, y: number, w: number, h: number) => {
    rect(g, '#302737', x - 1, y - 1, w + 2, h + 2)
    rect(g, '#595669', x, y, w, h)
    rect(g, '#8f9192', x, y, w - 3, h - 2)
    rect(g, '#dacfa8', x, y, w - 2, 2)
    rect(g, '#71727a', x + rand() * (w - 5), y + 3, 2, 1)
  }
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    for (let i = 0; i < 3; i++) block(31 + i * 7, -14 + i * 3, 12, 12)
    for (let i = 0; i < 5; i++) block(17 + i % 2, -9 - i * 8, 16 - i % 2, 8)
    block(14, -37, 20, 6)
    block(14, -45, 14, 8)
    block(10, -49, 13, 9)
    if (s < 0) block(5, -54, 12, 9)
    block(3, -46, 10, 7)
    if (s > 0) {
      stamp(g, [
        'kkkkkkkkkkkk', 'ktyyyyyyyytk', 'kysbbbbbbsyk', 'kybsbssbsbyk', 'kybsyyysbbyk',
        'kybbsssbbbyk', '.kybyyybbyk.', '.kybbbbbyyk.', '..kyybbbyk..', '...kyyyyk...', '....kkkk....',
      ], 19, -29, { k: ink, t: '#bb784b', y: '#d3aa72', b: trim.dark, s: trim.base })
    } else {
      shaft(g, 29, -23, -5, 9, '#465052')
      shaft(g, 24, -14, 2, 7, '#465052')
      oval(g, ink, 26, -8, 4, 4)
      oval(g, '#ac7747', 26, -8, 3, 3)
      oval(g, '#65606b', 26, -8, 2, 2)
    }
    block(14, -4, 23, 8)
    for (let i = 0; i < 9; i++) block(12 + rand() * 38, -4 + rand() * 11, 6 + rand() * 5, 6)
    for (let i = 0; i < 36; i++) {
      const x = i < 25 ? 16 + rand() * 12 : 28 + rand() * 20
      const y = i < 25 ? -48 + rand() * 8 + Math.max(0, i - 13) * 1.5 : 4 + rand() * 8
      oval(g, '#395627', x, y, 3, 2)
      rect(g, i % 2 ? '#7baf42' : '#a6c545', x - 1, y - 2, 3, 2)
    }
    g.restore()
  }
  // Each ruler has a separate refuge before the first pledge.
  shaft(g, -21, -44, -4, -35, '#b38450')
  oval(g, amber, -25, -79, 2, 2)
  for (let i = 0; i < 31; i++) {
    const y = -75 + Math.sin(i * .28) * 2
    const h = 17 - Math.max(0, i - 20) - (i % 7 === 0 ? 3 : 0)
    rect(g, ink, i - 24, y, 1, h + 2)
    rect(g, i > 20 && owner === 'shared' ? trim.light : i < 9 || i > 20 ? trim.base : trim.dark, i - 24, y + 1, 1, h)
    rect(g, trim.light, i - 24, y + 1, 1, 1)
  }
  stamp(g, ['....w....', 'w..www..w', 'wwwwwwwww', '.wwwwwww.', '.wwwwwww.', '.........', '.wwwwwww.'], -18, -69, { w: '#ffecbd' })
  const texture = Texture.from(g.canvas)
  texture.source.scaleMode = 'nearest'
  return texture
}

export function journeyAtlas() {
  // Fifteen costumes, each with eight gait frames, four idle frames and two attack poses.
  const size = 72, cols = 15
  const g = canvas(size * cols, size * cols), source = Texture.from(g.canvas).source
  source.scaleMode = 'nearest'
  let n = 0
  function cell(paint: (g: Brush) => void, pivot = size * .75) {
    const x = n % cols * size, y = Math.floor(n++ / cols) * size
    g.save()
    g.beginPath()
    g.rect(x, y, size, size)
    g.clip()
    g.translate(x + size / 2, y + pivot)
    paint(g)
    g.restore()
    return new Texture({ source, frame: new Rectangle(x, y, size, size) })
  }
  function frames(kind: 'knight'|'horseBow'|'shield'|'cavalry'|'mage', palette: NpcPalette) {
    return {
      kind,
      walk: Array.from({length:8}, (_, i) => cell(g => npcFrame(g, kind, palette, i<4?'walk':'stride', i))),
      idle: [0,2,4,6].map(i => cell(g => npcFrame(g, kind, palette, 'idle', i))),
      cut: cell(g => npcFrame(g, kind, palette, 'cut', 2)),
      follow: cell(g => npcFrame(g, kind, palette, 'follow', 4)),
    }
  }
  const patrol = (palette: NpcPalette) => ({
    warden: frames('shield', palette), rider: frames('cavalry', palette),
  })
  const teams = {
    neutral: patrol('neutral'), red: patrol('red'), shared: patrol('shared'),
    host: patrol('host'), guest: patrol('guest'),
  }
  // Match Fellowship.enlist so the people at the cart keep their weapons when they join.
  const aldric = frames('knight', 'gold'), mara = frames('horseBow', 'gold')
  const wanderers = (['gold','jade','plum'] as const).map(palette => frames('mage', palette))
  const arc = cell(g => {
    for (let i = -20; i <= 20; i++) {
      const w = 1 - Math.abs(i) / 20
      const x = 7 - i * i / 38
      rect(g, amber, x - 5 * w, i, 1 + w * 6, 1)
      rect(g, bone, x - 2 * w, i, 1 + w * 4, 1)
    }
  }, size / 2)
  const bolt = cell(g => {
    rect(g, '#5a3277', -size / 2, -2, size, 5)
    rect(g, '#a697fb', -size / 2, -1, size, 3)
    rect(g, '#fffdff', -size / 2, 0, size, 1)
  }, size / 2)
  const pennant = cell(g => {
    shaft(g, -10, -23, -3, -21, '#cd884a')
    stamp(g, [
      '....kkkkkkkkkkkkkkk', '..kkyyyyyyyyyyyyyyk', '.kyyyyyyyyydyyydyyk', '..kywwwwyydwdddwykk',
      '...kyyywyydwwwwwdyk', '....kyyyyyyddwddyyk', '...kyyykyyyydwdyyyk', '..kyyyk.kyyyydyyyyk',
      '.kyykk...kkkyyyyyyk', 'kkkk........kkkkkkk',
    ], -30, -43, { k: ink, y: amber, w: bone, d: '#9a3820' })
  })
  const glint = cell(g => {
    oval(g, '#76c9ff33', 0, 0, 9, 9)
    stamp(g, ['...w...', '...w...', '..www..', 'wwwwwww', '..www..', '...w...', '...w...'], -3, -3, { w: '#cbf6ff' })
  })
  source.update()
  const bar = (color: string) => {
    const fill = canvas(1, 1)
    rect(fill, color, 0, 0, 1, 1)
    return Texture.from(fill.canvas)
  }
  const gates: Partial<Record<Side | 'shared', Texture>> = {}
  return { teams, aldric, mara, wanderers, arc, bolt, pennant, glint,
    gate: (owner: Side | 'shared') => gates[owner] ??= gate(owner), health: bar(amber), track: bar(ink) }
}
