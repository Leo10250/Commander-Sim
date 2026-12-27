import { FIELD, MID, TILT } from '../game/model'
import { BANK, CROSSINGS, PIERS, crossingWidth, makeSites } from '../game/map'
import { oval, rect, type Brush } from './art'

// Painted into the static ground texture once. Every road, lip of water and
// bridge is derived from the same world coordinates as the simulation.
export function landscape(g: Brush, X: (n: number) => number, Y: (n: number) => number, r: () => number) {
  const sites = makeSites(0)
  const road = (pts: number[][], radius: number) => {
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 7)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          x = X(a[0] * (1 - u) + b[0] * u),
          y = Y(a[1] * (1 - u) + b[1] * u)
        oval(g, '#bad069', x, y, radius + 2 + r() * 4, (radius + 3) * TILT)
        oval(g, '#e1c47b', x, y, radius + r() * 2, (radius - 1) * TILT)
      }
    }
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1],
        b = pts[j],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          x = X(a[0] * (1 - u) + b[0] * u),
          y = Y(a[1] * (1 - u) + b[1] * u)
        oval(g, '#e6cb85', x, y, radius - 1, (radius - 3) * TILT)
        rect(
          g,
          r() < 0.65 ? '#cca66d' : '#edd994',
          x + (r() - 0.5) * radius * 2,
          y + (r() - 0.5) * radius,
          1 + r() * 6,
          1 + r(),
        )
      }
    }
  }
  roads(road)
  for (const p of sites.slice(0, 6)) {
    oval(g, '#abc05e', X(p.x), Y(p.y), 68, 51)
    oval(g, '#dfbb76', X(p.x), Y(p.y), 62, 46)
    for (let j = 0; j < 60; j++)
      rect(g, j % 2 ? '#edd191' : '#cbab6f', X(p.x) + r() * 88 - 44, Y(p.y) + r() * 57 - 26, r() * 6 + 2, 2)
  }
  const x = X(MID.x),
    y = Y(0),
    bottom = Y(FIELD.height),
    w = X(MID.x + BANK) - x
  for (let i = y; i <= bottom; i++) {
    for (const dir of [-1, 1]) {
      const n = Math.floor(r() * 4)
      rect(g, '#619b54', x + dir * (w + 4) - 5, i, 12, 1)
      rect(g, '#927245', x + dir * w - 2, i, 6, 1)
      rect(g, '#e4c581', x + dir * (w + 1) - 2, i, 3, 1)
      rect(g, '#77dae0', x + dir * (w - 4) - 4, i, 8, 1)
      rect(g, '#4bbcca', x + dir * (w - 8) - n - 2, i, 6 + n, 1)
    }
    rect(g, '#3b9eb9', x - w + 8, i, w * 2 - 16, 1)
  }
  for (let i = 0; i < 860; i++) {
    rect(
      g,
      r() > 0.42 ? '#51afc8' : '#8cdad8',
      x + (r() - 0.5) * (w * 2 - 14),
      y + r() * (bottom - y),
      2 + r() * 6,
      1,
    )
  }
  for (const v of CROSSINGS) {
    const cy = Y(v),
      h = Y(v + crossingWidth(v)) - cy
    const X0 = x - w - 13
    for (let i = X0; i < x + w + 13; i += 6) {
      rect(g, '#654633', i, cy - h, 6, 2 * h)
      rect(g, r() < 0.5 ? '#bf8548' : '#cc9350', i, cy - h, 5, 2 * h - 1)
      rect(g, '#e2ad68', i, cy - h + 2, 1, 2 * h - 4)
      for (let j = 0; j < 8; j++) rect(g, '#ac713e', i + 3, cy - h + r() * h * 2, 1, r() * 12)
    }
    for (const py of [cy - h, cy + h]) {
      rect(g, '#72402a', X0 - 1, py - 4, w * 2 + 26, 5)
      rect(g, '#e6a862', X0, py - 4, w * 2 + 24, 2)
      for (let i = X0; i < x + w + 15; i += 16) {
        rect(g, '#553728', i - 2, py - 8, 6, 10)
        rect(g, '#a9693b', i - 1, py - 7, 4, 8)
        rect(g, '#ffd180', i - 1, py - 8, 4, 2)
      }
    }
  }
  for (const p of PIERS) {
    const px = X(p.x),
      py = Y(p.y)
    for (let i = -6; i <= 6; i++) {
      rect(g, '#72452f', px - 31, py + i * 5, 64, 5)
      rect(g, '#d6a160', px - 30, py + i * 5, 62, 4)
    }
    rect(g, '#493123', px - 25, py - 36, 5, 39)
    rect(g, '#ebd595', px - 24, py - 35, 2, 35)
    rect(g, '#f5db8e', px - 21, py - 34, 14, 8)
  }
  // Small groves leave the roads and the playable bridges clear.
  const pine = (px: number, py: number) => {
    oval(g, '#25473665', px - 5, py, 14, 5)
    rect(g, '#5c3c2a', px - 2, py - 13, 5, 13)
    for (let l = 0; l < 3; l++) {
      const size = 14 - l * 3,
        top = py - 24 - l * 7
      for (let j = 0; j <= 16; j++) {
        const width = Math.ceil((j / 16) * size)
        rect(g, j > 13 ? '#245238' : '#34784a', px - width, top + j, width * 2 + 1, 1)
        if (j < 12) rect(g, '#7aaa47', px, top + j, width + 1, 1)
        if (j === 10) rect(g, '#b9d35d', px + width - 4, top + j, 5, 1)
      }
    }
  }
  for (const side of [0, 1]) {
    for (const [cx, cy] of [
      [355, 255],
      [680, 521],
      [1310, 630],
      [1440, 1270],
      [515, 1590],
      [1070, 1660],
    ]) {
      for (let i = 0; i < 15; i++) {
        const xx = cx + (r() - 0.5) * 179
        pine(X(side ? FIELD.width - xx : xx), Y(cy + Math.floor(i / 4) * 29 + r() * 26))
      }
    }
  }
}

export function roads(road:(points:number[][],width:number)=>void) {
  for (const side of [0, 1]) {
    const roadTo = (pts: number[][], w = 15) =>
      road(
        pts.map(([x, y]) => [side ? FIELD.width - x : x, y]),
        w,
      )
    roadTo(
      [
        [210, 930],
        [420, 817],
        [654, 831],
        [905, 780],
        [1190, 851],
        [1480, 935],
        [1660, 930],
      ],
      24,
    )
    roadTo(
      [
        [905, 780],
        [908, 525],
        [1070, 285],
        [1390, 310],
        [1660, 285],
      ],
      18,
    )
    roadTo(
      [
        [210, 930],
        [425, 1110],
        [595, 1270],
        [820, 1460],
        [1120, 1510],
        [1390, 1558],
        [1660, 1550],
      ],
      19,
    )
    roadTo([
      [458, 760],
      [550, 546],
      [705, 312],
      [1070, 285],
    ])
    roadTo([
      [905, 780],
      [1030, 965],
      [1200, 1150],
      [1240, 1550],
    ])
    roadTo([
      [458, 1160],
      [650, 1149],
      [920, 1180],
      [1200, 1150],
      [1480, 935],
    ])
    roadTo(
      [
        [1390, 310],
        [1388, 91],
        [1660, 76],
      ],
      10,
    )
    roadTo(
      [
        [1390, 1558],
        [1388, 1770],
        [1660, 1784],
      ],
      10,
    )
  }
}
