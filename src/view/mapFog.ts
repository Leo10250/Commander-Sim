import { IGNITE, watchfires } from '../game/beacons'
import { CELL, COLS, ROWS, sight, visibility } from '../game/vision'
import { BANK } from '../game/atlas'
import { landmarks } from '../game/landscape'
import { wayside } from '../game/crossing'
import { MID, FIELD, dist2, type Frame, type Side, type Vec } from '../game/model'

// Decorative marks deliberately have no relationship to the world seed.
// Nothing in unopened land should give a player the position of a camp.
function parchment(g: CanvasRenderingContext2D, w: number, h: number, mini: boolean) {
  const water = g.createRadialGradient(w * .5, h * .4, 1, w * .5, h * .45, w * .6)
  water.addColorStop(0, '#193b50')
  water.addColorStop(.52, '#142c41')
  water.addColorStop(1, '#0b192b')
  g.fillStyle = water
  g.fillRect(0, 0, w, h)
  const dx = w / 12, dy = h / 7
  g.fillStyle = '#87b8ce19'
  for (let i = 1; i < 12; i++) g.fillRect(Math.floor(dx * i), 0, 1, h)
  for (let j = 1; j < 7; j++) g.fillRect(0, Math.floor(dy * j), w, 1)
  if (mini) return
  for (let i = 1; i < 12; i++)
    for (let j = 1; j < 7; j++) {
      const x = Math.floor(dx * i), y = Math.floor(dy * j)
      g.fillStyle = '#a6d2dd4a'
      g.fillRect(x - 3, y, 7, 1)
      g.fillRect(x, y - 3, 1, 7)
    }
  // A small compass rose on the upper corner of the unopened chart.
  const r = Math.min(40, w / 17, h / 9)
  if (r < 20) return
  g.save()
  g.translate(w - r - 23, r + 32)
  g.strokeStyle = '#6996ae77'
  g.lineWidth = 1
  for (const radius of [r * .68, r * .78]) {
    g.beginPath()
    g.arc(0, 0, radius, 0, 2 * Math.PI)
    g.stroke()
  }
  g.font = 'bold 12px Barlow, sans-serif'
  g.textAlign = 'center'
  g.fillStyle = '#dfc78f'
  g.fillText('N', 0, -r - 10)
  for (let i = 0; i < 8; i++) {
    const l = i % 2 ? r * .55 : r
    for (const a of [1, -1]) {
      g.fillStyle = a === -1 ? '#355b74' : i ? '#678fa5' : '#dfc78f'
      g.beginPath()
      g.moveTo(0, -l)
      g.lineTo(a * r * .13, -r * .13)
      g.lineTo(0, 0)
      g.fill()
    }
    g.rotate(Math.PI / 4)
  }
  g.restore()
}

// Draw below the exploration mask, using the same rocks and bridge gaps
// as the battlefield. Keep small maps clear of individual trees.
function roadMarks(g:CanvasRenderingContext2D,f:Frame,w:number,h:number){
  const j=f.basin?.journey
  if(!j?.road)return
  const sx=w/FIELD.width,sy=h/FIELD.height,cx=Math.round(MID.x*sx)
  g.save()
  if(w>380){
    for(const p of landmarks()){
      const x=Math.round(p.x*sx),y=Math.round(p.y*sy)
      if(p.kind==='tree'){
        g.fillStyle='#184232b0'
        g.fillRect(x-1,y-2,3,3)
      }else{
        const r=Math.max(2,Math.round(p.r*sx))
        g.fillStyle='#35344c'
        g.beginPath()
        g.moveTo(x-r,y+1)
        g.lineTo(x,y-r*1.7)
        g.lineTo(x+r,y+1)
        g.fill()
        g.fillStyle='#e0d6bc'
        g.fillRect(x-1,y-r,2,2)
      }
    }
    if(j.road.log!==undefined){
      g.fillStyle='#ffe39c'
      g.fillRect(cx-(BANK+32)*sx,Math.round(j.road.log*sy),2*(BANK+32)*sx,2)
    }
    for(const stop of j.road.stops){
      const shop=wayside(stop.y)
      g.fillStyle='#441a2a'
      g.fillRect(shop.x*sx-4,shop.y*sy-4,9,8)
      g.fillStyle=stop.meal?'#ffda72':'#ae9790'
      g.fillRect(shop.x*sx-3,shop.y*sy-3,7,4)
    }
  }
  const n=w>380?4:2
  const ice=j.wealth?.frost.ice
  if(ice){
    const y=Math.round(ice.y*sy),r=Math.ceil((BANK+32)*sx)
    g.fillStyle='#2385bc'
    g.fillRect(cx-r,y-n,r*2,n*2)
    g.fillStyle=ice.until-f.tick<240?'#ffb772':'#c1faff'
    g.fillRect(cx-r,y-n+1,r*2,n*2-2)
  }
  for(const b of j.walking?.breaches??[]){
    const y=Math.round(b.y*sy)
    g.fillStyle='#311c34'
    g.fillRect(cx-n-1,y-n-1,2*n+3,2*n+3)
    g.fillStyle='#ff704c'
    for(let x=-n;x<=n;x++){
      g.fillRect(cx+x,y+x,2,2)
      g.fillRect(cx+x,y-x,2,2)
    }
  }
  g.restore()
}

// Clip one continuous opaque backdrop, leaving the live terrain intact.
// Round row edges identically in both layers to avoid seams on a HiDPI map.
export function mapFog(g: CanvasRenderingContext2D, f: Frame, s: Side, w: number, h: number, mini = false) {
  roadMarks(g,f,w,h)
  const mask = sight(f, s)
  const dx = CELL * w / FIELD.width, dy = CELL * h / FIELD.height
  const hidden = new Path2D(), memory = new Path2D(), rim = new Path2D()
  let covered = 0
  for (let row = 0; row < ROWS; row++) {
    const y = Math.round(row * dy), nextY = Math.round((row + 1) * dy)
    let col = 0
    while (col < COLS) {
      const start = col, state = mask[row * COLS + col]
      while (++col < COLS && mask[row * COLS + col] === state) {}
      const x = Math.round(start * dx), end = Math.round(col * dx)
      if (state === 0) {
        hidden.rect(x, y, end - x, nextY - y)
        covered += col - start
        if (start) rim.rect(x, y, 1, nextY - y)
        if (col < COLS) rim.rect(end - 1, y, 1, nextY - y)
        for (let i = start; i < col; i++) {
          const index = row * COLS + i
          if (mask[index - COLS]) rim.rect(Math.round(i * dx), y, Math.ceil(dx), 1)
          if (mask[index + COLS]) rim.rect(Math.round(i * dx), nextY - 1, Math.ceil(dx), 1)
        }
      } else if (state === 1) memory.rect(x, y, end - x, nextY - y)
    }
  }
  g.save()
  g.fillStyle = '#101e38a6'
  g.fill(memory)
  g.save()
  g.clip(hidden)
  parchment(g, w, h, mini)
  g.restore()
  g.fillStyle = '#86d7d199'
  g.fill(rim)
  g.restore()
  return Math.round(100 * (ROWS * COLS - covered) / (ROWS * COLS))
}

export const chartFire = (f: Frame, s: Side, at: Vec) =>
  f.basin?.frontier ? -1 : watchfires().findIndex(point => dist2(point, at) <= IGNITE ** 2 && visibility(f, s, point))
export const lit = (f: Frame, s: Side, i: number) => !!((f.basin!.teams[s].fires ?? 0) & (1 << i))

// Matching pixel flame on both map scales. A brass spark marks an unlit pyre.
export function fireMarks(g: CanvasRenderingContext2D, f: Frame, s: Side, w: number, h: number, mini = false) {
  if(f.basin?.frontier)return
  for (const [i, point] of watchfires().entries()) {
    if (!visibility(f, s, point)) continue
    const on = lit(f, s, i)
    g.save()
    g.translate(Math.round(point.x * w / FIELD.width), Math.round(point.y * h / FIELD.height))
    if (!mini) g.scale(2, 2)
    g.fillStyle = '#0a1929'
    g.fillRect(-5, -2, 10, 7)
    g.fillRect(-4, -5, 8, 3)
    g.fillRect(-2, -7, 4, 2)
    g.fillStyle = on ? '#ffcf67' : '#849dae'
    g.fillRect(-4, 3, 8, 1)
    g.fillRect(-3, 1, 6, 1)
    g.fillStyle = on ? '#64ffd5' : '#b7c6cd'
    g.fillRect(-3, -2, 6, 3)
    g.fillRect(-2, -3, 3, 2)
    if (on) {
      g.fillRect(-1, -6, 2, 5)
      g.fillRect(1, -4, 2, 4)
      g.fillStyle = '#fff3a4'
      g.fillRect(-1, -2, 2, 3)
    } else {
      g.fillStyle = '#ffd363'
      g.fillRect(-1, -6, 2, 2)
    }
    g.restore()
  }
}
