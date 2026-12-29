import { oval, rect, stamp, type Brush, type Pose } from './art'

const ash = '#1b1427',
  basalt = '#41334b',
  shade = '#302539',
  stone = '#685666',
  edge = '#af8790',
  lava = '#fa5132',
  gold = '#ffb23e',
  white = '#fff0a8'
export const giantScale = 2.38
export const callerScale = 1.35
const legend = { '#': ash, d: shade, s: basalt, b: stone, h: edge, l: lava, g: gold, w: white }

// All poses are cached in the 64px battlefield atlas, including the high
// wind-up and two-handed ground strike. Feet stay fixed on the impact plane.
export function colossus(g: Brush, pose: Pose, frame=0) {
  const lift = pose === 'lift',
    swing = pose === 'follow',
    slam = pose === 'cut',
    walk = pose === 'walk'
  const bias = slam ? 4 : swing ? 2 : 0
  const step=pose==='stride'||walk ? Math.round(2*Math.sin(frame*Math.PI/4)):0
  const box = (x: number, y: number, w: number, h: number, c: string) => rect(g, c, x, y, w, h)
  const plate = (x: number, y: number, w: number, h: number) => {
    box(x - w + 1, y - h, 2 * w - 1, 2 * h + 1, ash)
    box(x - w, y - h + 2, 2 * w + 1, 2 * h - 3, ash)
    box(x - w + 1, y - h + 2, 2 * w - 1, 2 * h - 3, basalt)
    box(x - w + 2, y - h + 1, 2 * w - 3, h, stone)
    box(x - w + 2, y - h + 1, 2 * w - 4, 1, edge)
    box(x - w + 2, y - h + 2, 1, h + 1, edge)
    box(x + 2, y + 2, w - 2, h - 3, shade)
  }
  oval(g, '#24183288', 0, 0, 22, 5)
  for (const d of [-1, 1]) {
    const x = (8+step) * d,
      y = Math.min(0,step*d)
    plate(x, -10, 5, 7)
    plate(x, y - 5, 6, 5)
    plate(x + 1, y - 1, 7, 3)
    box(x - 4, y - 8, 9, 1, lava)
    box(x - 1, y - 8, 4, 1, gold)
    box(x, y - 7, 1, 2, gold)
    box(x + 2, y - 1, 1, 3, ash)
    box(x + 5, y - 1, 1, 3, ash)
  }
  const y = (walk ? 1 : 0) + (slam ? 5 : lift ? -1 : 0)
  g.save()
  g.translate(bias, y)
  plate(0, -15, 10, 5)
  plate(0, -23, 13, 8)
  plate(0, -28, 16, 5)
  for (const side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    for (let j = 0; j < 3; j++) {
      const k = 14 + j * 4,
        h = -38 + j * 3
      for (let n = 0; n <= 9; n++) box(k - (n >> 2), h + n, 1 + (n >> 1), 1, ash)
      for (let n = 1; n <= 7; n++) box(k, h + n, 1 + (n >> 2), 1, n < 4 ? gold : lava)
    }
    plate(16, -27, 7, 6)
    stamp(
      g,
      ['..ll....', '...g....', '...gll..', '....lg..', '....lg..', '..llg...', '..gw....'],
      14,
      -32,
      legend,
    )
    for (let i = 0; i < 3; i++) {
      box(5 + i * 3, -21 - i, 4, 2, ash)
      box(5 + i * 3, -21 - i, 3, 1, i === 0 ? gold : lava)
      box(6 + i * 2, -17 + i, 2, 1, lava)
    }
    g.restore()
  }
  // Fire set inside a split obsidian chest plate.
  stamp(
    g,
    [
      '.....#.....',
      '....#g#....',
      '...#gwg#...',
      '..#gwgwg#..',
      '.#gwglgwg#.',
      '#gwgl#lgwg#',
      '.#gwglgwg#.',
      '..#gwgwg#..',
      '...#gwg#...',
      '....#g#....',
      '.....#.....',
    ],
    -4,
    -25,
    legend,
  )
  if (lift) oval(g, white, 1, -20, 3, 3)
  plate(1, -34, 8, 7)
  stamp(
    g,
    [
      '##.............##',
      '#h#...........#h#',
      '#bg#.........#gb#',
      '.bg###..#..###gb.',
      '.#gbb###g###bbg#.',
      '..#bghbbgbbhgb#..',
      '..#dbbbbgbbbbd#..',
      '..##dddbgbddd##..',
      '..#lgwwgdgwwgl#..',
      '..###g#ddd#g###..',
      '...#bs#sgs#sb#...',
      '....#dsdgdsd#....',
      '....#d#sgs#d#....',
      '.....#######.....',
    ],
    -7,
    -44,
    legend,
  )
  box(1, -34, 1, 5, lava)
  g.restore()
  for (const d of [-1, 1]) {
    const x = d * (lift ? 21 : swing ? 23 : slam ? 16 : 20) + bias
    const hand = lift ? -38 : swing ? -26 : slam ? -6 : -13 + d * (step || Math.round(Math.cos(frame*Math.PI/4)))
    const elbow = Math.round((hand + y - 26) / 2)
    plate(x - d, elbow, 5, 6)
    plate(x, hand, 7, 7)
    for (let j = -4; j < 6; j += 3) {
      box(x + j, hand, 2, 5, shade)
      box(x + j, hand, 2, 1, stone)
    }
    box(x - 6, hand - 3, 13, 3, ash)
    box(x - 6, hand - 2, 13, 1, lava)
    box(x - 3, hand - 2, 6, 1, gold)
    if (lift || swing) {
      box(x - 5, hand - 2, 11, 1, white)
      box(x - 2, hand - 5, 1, 7, gold)
      box(x + 3, hand - 3, 1, 5, gold)
    }
  }
}

export function caller(g: Brush, pose: Pose, frame=0) {
  const y = pose === 'lift' ? -3 : pose === 'walk' ? 0 : 1
  oval(g, '#2513319e', 0, 0, 16, 4)
  g.save()
  g.translate(0,y-1+Math.round(2*Math.cos(frame*Math.PI/4)))
  const p = { ...legend, a: '#ceff7b', m: '#62ffaf', t: '#1d8a83', v: '#822170', u: '#af355c', i: '#471d50' }
  for (let i = 0; i < 16; i++) {
    const w = 6 + (i >> 1)
    rect(g, ash, -w, -17 + i, w * 2 + 1, 2)
    rect(g, p.i, -w + 1, -17 + i, w * 2 - 1, 1)
    rect(g, p.v, -w + 2, -17 + i, 3, 1)
    rect(g, p.u, w - 3, -17 + i, 2, 1)
    rect(g, p.m, Math.sin(i*.27-frame*.785)*2, -17 + i, 1, 1)
  }
  stamp(
    g,
    [
      '.......###.......',
      '......#uvu#......',
      '....##uuvvv##....',
      '...#uuvviivvi#...',
      '..#uuviiiivvvi#..',
      '.#uvv##ddd##vvv#.',
      '.#vv#aaaaaaa#vv#.',
      '#uv#ammmmmmmt#vv#',
      '#vi#m##tm##mt#vi#',
      '#vi#aaa#maaa#ivi#',
      '#vi##tmmmmm##ivi#',
      '.#i##.amama.##i#.',
      '..##..####...##..',
      '..#gg##viv##gg#..',
      '...##gggaggg##...',
    ],
    -8,
    -32,
    p,
  )
  for (const d of [-1, 1]) {
    g.save()
    g.scale(d, 1)
    stamp(
      g,
      ['.......##', '......#g#', '....##gg#', '..##gww#.', '##gggg#..', '#gg###...', '###......'],
      5,
      -33,
      p,
    )
    rect(g, ash, 8, -17, 8, 6)
    rect(g, p.u, 9, -16, 6, 3)
    rect(g, p.m, 13, -16, 4, 4)
    g.restore()
  }
  rect(g, ash, 14, -32, 4, 29)
  rect(g, gold, 15, -31, 1, 28)
  stamp(
    g,
    [
      '.....m.....',
      '....mam....',
      '...mamam...',
      '..mmwwwmm..',
      '...mamam...',
      'g...mam...g',
      'gg...m...gg',
      '.gg.....gg.',
      '..ggggggg..',
      '....ggg....',
    ],
    10,
    -39,
    p,
  )
  for(let i=0;i<4;i++){
    const a=(frame+i*2)*Math.PI/4
    const d=pose==='lift'?10:6
    rect(g,i%2?p.m:p.a,15+Math.cos(a)*d,-35+Math.sin(a)*d,2,2)
  }
  g.restore()
}
