import { hasLandscape } from '../game/landscape'
import { atlas, onFieldResize } from '../game/atlas'
import { palette } from './regions'
import { landscape } from './basinTerrain'
import { CAMPS, FIELD, MID, SIDES, TILT, bounds, type Side } from '../game/model'
import { canvas, colors, darks, lights, oval, random, rect, type Brush, type FillBrush } from './art'
import { paintGround } from './terrainPixels'
import type { playerColor } from './playerColors'
import type { FlagDesign } from '../game/flagDesign'
import { playerPennant } from './townFlags'

// Include scenery underneath the HUD at the furthest zoom. Play bounds
// and navigation remain the same. The smaller duel keeps its original pad.
export const apron = (duel:boolean) => duel ? duelEdge : fieldEdge
const duelEdge={x:288,y:288}
const fieldEdge={x:800,y:552}
// Keep the shared ground inside a 4096px WebGL texture, including the apron.
const landScale = () => Math.max(2.05,(FIELD.width+2*fieldEdge.x)/4000,(FIELD.height*TILT+2*fieldEdge.y)/4000)
export let LAND_SCALE = landScale()
onFieldResize(() => { LAND_SCALE = landScale() })
const green = ['#7abd51', '#80c356', '#88c858', '#86c456', '#90cd5e']
const ground = {
  vale: green,
  badlands: ['#d48750','#e9904c','#e8a459','#e8a251','#eeb966'],
  taiga: ['#89afad','#9dbfb4','#b2cec3','#c5e1d4','#d4eddf'],
}
const ink = '#302e32'
function tree(g: Brush, x: number, y: number, r: () => number) {
  const n = r() < 0.5
  const shade = n ? '#275f49' : '#28674b',
    mid = n ? '#458e42' : '#35834d'
  const hi = n ? '#8ac84a' : '#69af45',
    sun = n ? '#b3dc55' : '#91d553'
  const h = 10 + r() * 6
  oval(g, '#284a3947', x - 6, y + 1, h * 1.1, h * 0.48)
  rect(g, '#554032', x - 3, y - 17, 6, 18)
  rect(g, '#98623b', x + 1, y - 17, 2, 17)
  oval(g, '#1f4936', x, y - 19, h + 2, h + 2)
  for (let i = 0; i < 9; i++) {
    const a = (Math.PI * 2 * i) / 9
    const xx = x + Math.cos(a) * h * 0.74,
      yy = y - 21 + Math.sin(a) * h * 0.72
    oval(g, shade, xx, yy, 7, 6)
    oval(g, mid, xx, yy - 2, 6, 5)
    if (yy < y - 16) oval(g, hi, xx + 1, yy - 4, 5, 3)
  }
  oval(g, mid, x, y - 25, h - 1, 10)
  oval(g, hi, x + 1, y - 29, h - 2, 7)
  for (let i = 0; i < 23; i++) {
    const xx = x + (r() - 0.5) * h * 1.6,
      yy = y - 34 + r() * 19
    rect(g, yy < y - 26 ? sun : r() > 0.5 ? hi : shade, xx, yy, 2 + r() * 3, 2)
  }
}

function rock(g: FillBrush, x: number, y: number, r: () => number) {
  const d = 3 + Math.floor(r() * 4)
  oval(g, '#3b572c77', x - 2, y, d + 1, d / 2)
  oval(g, '#545f54', x, y - 1, d, d * 0.67)
  oval(g, '#8e9884', x, y - 2, d - 1, d * 0.6)
  rect(g, '#c5cba3', x, y - d + 1, d - 1, 2)
}

export function flag(g: Brush, x: number, y: number, side: Side, t: number, height = 36, era = 2,
  dye?: ReturnType<typeof playerColor>, shared = false, design?: FlagDesign) {
  const dir = side ? -1 : 1
  rect(g, '#332b25', x - 1, y - height, 3, height)
  rect(g, '#d6a856', x, y - height, 1, height)
  rect(g, '#ffc454', x - 1, y - height - 2, 3, 4)
  if (dye) {
    playerPennant(g, x + 2, y - height + 3, dye.seat, 21, 13, t, shared, design)
    return
  }
  for (let i = 1; i <= 19; i++) {
    const yy = y - height + 3 + Math.round(Math.sin(i / 4 - t * 4) * 1.5)
    const tail = i < 14 ? 0 : 1 + (i - 14) / 2
    rect(g, darks[side], x + i * dir, yy - tail, 1, 13 + 2 * tail)
    rect(g, colors[side], x + i * dir, yy - tail, 1, 10 + 2 * tail)
    rect(g, lights[side], x + i * dir, yy - tail, 1, 1)
    const k = 4 - Math.abs(i - 8)
    if (era===1 && i<14) rect(g, lights[side], x + i * dir, yy + 6, 1, 3)
    if (era>=2 && k>=0) rect(g, '#ffe369', x + i * dir, yy + 6 - k, 1, 2 * k + 1)
    if (era===3) {
      rect(g,'#ffd95b',x+i*dir,yy-tail,1,1)
      rect(g,'#e8a643',x+i*dir,yy+10+tail,1,2)
      if(k===4) rect(g,'#fff9c9',x+i*dir,yy+2,1,9)
    }
  }
}

export function pavilion(g: Brush, s: Side) {
  const c = colors[s],
    d = darks[s],
    h = lights[s]
  oval(g, '#37513456', -5, 0, 51, 23)
  oval(g, '#886b3d', 0, 1, 43, 19)
  oval(g, '#dbaa64', 0, 0, 42, 18)
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32,
      x = 40 * Math.cos(a),
      y = 17 * Math.sin(a)
    if (y > 1 && Math.abs(x) < 15) continue
    rect(g, '#53372a', x - 3, y - 10, 7, 14)
    rect(g, '#9b592f', x - 2, y - 10, 5, 13)
    rect(g, '#e6b965', x - 2, y - 10, 4, 3)
  }
  rect(g, ink, -26, -26, 52, 35)
  rect(g, d, -24, -24, 48, 31)
  for (let i = -22; i <= 22; i += 8) rect(g, c, i, -19, 5, 26)
  rect(g, '#ffcd63', -23, -2, 46, 2)
  for (let i = 0; i <= 30; i++) {
    const w = Math.ceil(i * 1.09)
    rect(g, ink, -w - 1, -51 + i, w * 2 + 3, 1)
    rect(g, d, -w, -51 + i, w * 2 + 1, 1)
    rect(g, c, -w * 0.6, -51 + i, w * 1.6, 1)
    rect(g, h, 0, -51 + i, w * 0.37, 1)
    rect(g, '#fdf2b6', w * 0.53, -51 + i, w * 0.18, 1)
    rect(g, '#f9cb77', -w * 0.79, -51 + i, w * 0.2, 1)
  }
  rect(g, '#fac257', -33, -21, 66, 3)
  for (let y = 0; y < 25; y++) {
    const w = Math.ceil(y * 0.45)
    rect(g, '#f6cd7d', -w - 2, y - 15, w * 2 + 5, 1)
    rect(g, '#322535', -w, y - 15, w * 2 + 1, 1)
  }
  for (const x of [-26, 26]) {
    rect(g, '#63351d', x - 2, -18, 4, 29)
    rect(g, '#e69741', x - 1, -17, 2, 26)
    rect(g, '#ffda7b', x - 3, -13, 6, 3)
  }
}

function groundDetails(g: FillBrush, duel: boolean, colors: string[]) {
  const r = random(duel ? 837 : atlas.seed ^ 0xbee701)
  const k = LAND_SCALE
  const pad=apron(duel)
  const left = (x: number) => Math.round((x + pad.x) / k)
  const top = (y: number) => Math.round((y * TILT + pad.y) / k)
  const b = bounds(duel)
  const x0 = left(b.x),
    x1 = left(b.right),
    y0 = top(b.y),
    y1 = top(b.bottom)
  const mx = left(MID.x),
    my = top(MID.y)
  const w = x1 - x0,
    h = y1 - y0
  const edge = 32
  rect(g, colors[2], x0 - edge, y0 - edge, w + 2 * edge, h + 2 * edge)
  const local=(x:number,y:number)=>palette(x*k-pad.x,(y*k-pad.y)/TILT)
  if(!duel){
    // Lay broad, irregular color fields underneath the smaller turf marks.
    for(let y=y0-12;y<y1+18;y+=12)for(let x=x0-12;x<x1+18;x+=14){
      const patch=local(x,y).colors
      rect(g,patch[2],x-7,y-6,14,12)
    }
  }
  for (let i = 0; i < (w * h) / 675; i++) {
    const x = x0 + r() * w,
      y = y0 + r() * h,
      radius = r() * 22 + 8
    const table = duel ? colors : local(x,y).colors
    const c = table[Math.floor(r() * table.length)]
    oval(g, c, x, y, radius, radius * 0.54)
    oval(g, c, x + radius * 0.7, y + 3, radius * 0.7, radius * 0.3)
  }
  const path = (x: number) => my + 13 * Math.sin(x / 59) + 10 * Math.cos(x / 44)
  if (duel) for (let x = x0; x < x1; x += 2) {
    const y = path(x)
    const size = duel ? 15 : 32 + 5 * Math.sin(x / 89)
    for (let i = 0; i < 3; i++) {
      const yy = y + (r() - 0.5) * size * 2.2
      oval(g, '#b3ce64', x, yy, 10, 4)
    }
  }
  for (let i = 0; i < (w * h) / 43; i++) {
    const x = x0 - 18 + r() * (w + 36),
      y = y0 - 18 + r() * (h + 36)
    const area = duel ? undefined : local(x,y)
    const c = (area?.colors??colors)[r()<.42 ? 0 : 4]
    rect(g, c, x, y, 2 + r() * 4, 1)
    if (r() < 0.25) {
      rect(g, area?.shade??colors[0], x + 1, y - 1, 1, 2)
      rect(g, area?.colors[1]??colors[1], x + 3, y - 2, 1, 3)
      rect(g, area?.flower??'#fffbc0', x + 3, y - 3, 1, 2)
    }
  }
  if (duel) for (let i = 0; i < w * 3; i++) {
    const x = x0 + 10 + r() * (w - 20)
    const y = path(x) + (r() + r() - 1) * (duel ? 26 : 48)
    oval(g, r() < 0.5 ? '#ddc271' : '#e6cc82', x, y, 2 + r() * 9, 1 + r() * 3)
    if (i % 4 === 0) rect(g, '#c6a963', x, y, 3, 1)
  }
  for (let i = 0; i < (w * h) / 2100; i++) {
    const x = x0 + r() * w,
      y = y0 + r() * h
    if (duel && Math.abs(y - path(x)) < 47) continue
    if (r() < 0.18) {
      rock(g, x, y, r)
      continue
    }
    const area=duel?undefined:local(x,y)
    for (let j = 0; j < 5; j++) {
      const xx = x + r() * 15,
        yy = y + r() * 10
      rect(g, area?.shade??'#4a903c', xx, yy, 2, 3)
      rect(g, j % 2 ? area?.flower??'#ffe167' : '#fff6c8', xx - 1, yy - 1, 3, 2)
    }
  }
  if (duel) {
    // Scuffed chalk in the dueling ring is a distance cue, not collision.
    for (let i = 0; i < 2200; i++) {
      const a = r() * Math.PI * 2,
        rad = (i % 2 === 0 ? 127 : 136) + (r() - 0.5) * 3
      rect(g, '#fff5c496', mx + Math.cos(a) * rad, my + Math.sin(a) * rad * TILT, 2, 1)
    }
  } else {
    landscape(g, left, top, r)
    for (const c of CAMPS) {
      const x=left(c.x), y=top(c.y)
      oval(g,'#d5b46b',x,y,62,47)
      for(let i=0;i<210;i++) {
        const a=r()*Math.PI*2,d=Math.sqrt(r())
        rect(g,i%3 ? '#e1bf79' : '#be9955',x+Math.cos(a)*62*d,y+Math.sin(a)*47*d,2+r()*7,1+r())
      }
    }
  }
  return { r, x0, x1, y0, y1, w, h, mx }
}

// The overview samples the same painted ground that backs the battlefield.
// Sharing the texture source avoids a second large terrain at map open.
let basinSurface: HTMLCanvasElement | undefined
let paintedSeed = -1, paintedRoads=false
export function terrain(duel: boolean) {
  if (!duel && paintedSeed === atlas.key && paintedRoads===hasLandscape() && basinSurface) return basinSurface
  const colors = duel ? green : ground[atlas.biome]
  const pad = apron(duel)
  const width = (FIELD.width + 2 * pad.x) / LAND_SCALE,
    height = (FIELD.height * TILT + 2 * pad.y) / LAND_SCALE
  const g = canvas(width, height)
  // A duel paints only a tiny central ring. Skip the full map buffer.
  if (duel) rect(g, colors[0], 0, 0, width + 2, height + 2)
  const { r, x0, x1, y0, y1, w, h, mx } = duel
    ? groundDetails(g, duel, colors)
    : paintGround(g, colors[0], brush => groundDetails(brush, duel, colors))
  // The treeline and fence sit outside the playable area. Nothing can hide a
  // fighter or silently catch a dash in the middle of the field.
  // A full field can have 6,000 boundary trees. Stamp seeded silhouettes
  // instead of repainting hundreds of tiny leaf pixels for every tree.
  const border = Array.from({length:16}, () => {
    const tile = canvas(54,56)
    tree(tile,28,45,r)
    if (!duel && atlas.biome !== 'vale') {
      tile.globalCompositeOperation = 'source-atop'
      rect(tile, atlas.biome==='taiga'?'#89b5ce77':'#bd5b2377', 0,0,54,56)
    }
    return tile.canvas
  })
  for (let y = 0; y < height + 30; y += 19) {
    for (let x = -5; x < width + 10; x += 21) {
      if (x > x0 - 29 && x < x1 + 29 && y > y0 - 17 && y < y1 + 57) continue
      g.drawImage(border[Math.floor(r()*16)], Math.round(x + r() * 12) - 28, Math.round(y + r() * 10) - 45)
    }
  }
  if(!duel){
    // Let the fighting ground stand out against the denser outer woodland.
    const shade=(x:number,y:number,u:number,v:number)=>{
      const edge=g.createLinearGradient(x,y,u,v)
      edge.addColorStop(0,'#091a23aa')
      edge.addColorStop(1,'#13232a00')
      g.fillStyle=edge
      g.fillRect(0,0,width,height)
    }
    shade(0,0,x0,0)
    shade(width,0,x1,0)
    shade(0,0,0,y0)
    shade(0,height,0,y1)
  }
  for (const y of [y0 - 5, y1 + 13]) {
    rect(g, '#71432a', x0, y - 6, w, 3)
    rect(g, '#d29952', x0, y - 7, w, 2)
    for (let x = x0; x < x1; x += 17) {
      rect(g, '#604431', x - 1, y - 10, 4, 12)
      rect(g, '#eab467', x, y - 10, 2, 8)
      if (r() < 0.25) rock(g, x + 6, y + 3, r)
    }
  }
  for (const side of SIDES) {
    const x = side ? x1 + 8 : x0 - 10
    rect(g, '#5b3b30', x - 1, y0 - 9, 4, h + 18)
    for (let y = y0; y < y1; y += 17) {
      rect(g, '#81512c', x - 2, y - 13, 6, 14)
      rect(g, '#e7ad61', x - 2, y - 13, 6, 4)
      if (r() < 0.45) rock(g, x + (side ? 12 : -10), y, r)
    }
    // Only the duel has fixed halves. Campaign boundary flags are live
    // district sprites so a capture never leaves a baked-in blue flag.
    if (duel) for (let j = 1; j < 6; j++) {
      const xx = Math.round(x0 + j * (w / 6))
      flag(g, xx, side ? y1 + 26 : y0 - 6, xx < mx ? 0 : 1, j, 26)
    }
  }
  if (!duel) {
    basinSurface = g.canvas
    paintedSeed = atlas.key
    paintedRoads=hasLandscape()
  }
  return g.canvas
}
